"""Deterministic, auditable MVP plant simulation/optimizer.

Scope: steady-state water-cooled plant, aggregate hydronic branches, empirical demo
curves, constrained load allocation and discrete equipment staging. NOT certified for
actual equipment control, design signoff or manufacturer performance guarantees.
"""
from itertools import combinations
from math import ceil, isfinite, sqrt
import numpy as np
from scipy.optimize import minimize
from .schemas import Plant, Scenario, Chiller, Pump, CoolingTower
from .hydronic import compute_hydronics, required_flow_m3h, RHO, G, TR_KW


def chiller_kw(ch: Chiller, load_tr: float, chws_c: float, cw_entering_c: float) -> float:
    if load_tr <= 0:
        return 0.0
    plr = load_tr / ch.capacity_tr
    temperature_modifier = max(0.75, 1 - 0.024 * (chws_c - ch.rated_chws_c)) * max(
        0.72, 1 + 0.025 * (cw_entering_c - ch.rated_cwe_c)
    )
    if ch.part_load_curve:
        pts = sorted(ch.part_load_curve, key=lambda x: x.load_pct)
        loads = [pt.load_pct for pt in pts]
        kws = [
            pt.kw if pt.kw is not None else float(pt.kw_per_tr) * ch.capacity_tr * (pt.load_pct / 100.0)
            for pt in pts
        ]
        plr_pct = plr * 100.0
        if plr_pct < loads[0]:
            base_kw = kws[0] * (plr_pct / loads[0])
        elif plr_pct > loads[-1]:
            base_kw = kws[-1] * (plr_pct / loads[-1])
        else:
            base_kw = float(np.interp(plr_pct, loads, kws))
        return base_kw * temperature_modifier
    # Synthetic placeholder part-load family. Must be replaced by manufacturer curves.
    plr_modifier = 0.78 + 0.22 * (plr ** 2)
    return ch.capacity_tr * plr * ch.nominal_kw_per_tr * plr_modifier * temperature_modifier


def _selected_states(plant: Plant, sc: Scenario):
    forced_on=[]; forced_off=[]; flexible=[]; errors=[]
    for c in plant.chillers:
        status=sc.force_chillers.get(c.id, 'on' if c.status=='force_on' else 'off' if c.status=='force_off' else 'auto')
        if status=='on': forced_on.append(c)
        elif status=='off': forced_off.append(c)
        else: flexible.append(c)
        if status not in ('auto','on','off'): errors.append(f'{c.id}: invalid status')
    return forced_on,flexible,errors


def _allocate(chillers: list[Chiller], load_tr: float, chws: float, cwe: float, scenario: Scenario):
    lower=[]; upper=[]
    for c in chillers:
        maxcap=c.capacity_tr*min(c.max_plr,c.max_load_limit_pct/100,scenario.max_plr_pct.get(c.id,100)/100)
        lower.append(c.capacity_tr*c.min_plr)
        upper.append(maxcap)
    if sum(upper)+1e-7 < load_tr or sum(lower)-1e-7 > load_tr:
        return None
    if not chillers: return None
    weights=np.array(upper, dtype=float)
    start=weights/weights.sum()*load_tr
    start=np.clip(start,lower,upper)
    residual=load_tr-sum(start)
    for _ in range(12):
        if abs(residual)<1e-7: break
        room=np.array(upper)-start if residual>0 else start-np.array(lower)
        space=sum(room)
        if space<1e-8: break
        start+=room/space*residual
        residual=load_tr-sum(start)
    def fun(x):
        return sum(chiller_kw(c,li,chws,cwe) for c,li in zip(chillers,x))
    res=minimize(fun,start,method='SLSQP',bounds=list(zip(lower,upper)),
                 constraints=[{'type':'eq','fun':lambda x:float(np.sum(x)-load_tr)}],
                 options={'ftol':1e-7,'maxiter':80})
    x=res.x if res.success else start
    if abs(sum(x)-load_tr)>0.05: return None
    return [(c,float(li)) for c,li in zip(chillers,x)]


def _pump_curve_head(p: Pump, flow_m3h: float, speed_ratio: float):
    if p.curve:
        sorted_curve=sorted(p.curve,key=lambda x:x.flow_m3h)
        flow_at_nominal=flow_m3h/max(speed_ratio,0.01)
        return float(np.interp(flow_at_nominal,[v.flow_m3h for v in sorted_curve],
                                 [v.head_m for v in sorted_curve]))*speed_ratio**2
    x=flow_m3h/(p.rated_flow_m3h*max(speed_ratio,0.01))
    return max(0,p.rated_head_m*(1.3-0.3*x*x))*speed_ratio**2


def _pump_eff(p:Pump, flow_m3h:float,speed_ratio:float):
    if p.curve:
        pts=sorted(p.curve,key=lambda x:x.flow_m3h)
        return max(.1,float(np.interp(flow_m3h/max(speed_ratio,0.01),
                [v.flow_m3h for v in pts],[v.efficiency_pct for v in pts]))/100)
    # Conservative partial-flow correction; estimates not certified manufacturer data.
    relative=flow_m3h/max(1,p.rated_flow_m3h*speed_ratio)
    return max(.28,p.pump_efficiency*(1-.20*(relative-1)**2))


def _pump_group(pumps:list[Pump], flow_m3h:float, required_head_m:float, mode:str='auto'):
    if flow_m3h<=0: return dict(power_kw=0,units=[],warnings=[])
    if not pumps: return None
    best=None
    # All combinations for small groups. 2^8 max; prevent unreasonable inputs.
    if len(pumps)>8: return None
    for n in range(1,len(pumps)+1):
      for selection in combinations(pumps,n):
        q=flow_m3h/n
        if q>min(p.rated_flow_m3h*1.12 for p in selection):continue
        units=[]; warnings=[]; total=0; feasible=True
        for p in selection:
            is_vsd=p.starter=='VSD' and mode=='auto'
            if is_vsd:
                lo=p.min_hz/50; hi=p.max_hz/50
                # numerical bisection for minimum speed meeting required H at target flow
                if _pump_curve_head(p,q,hi)+1e-9 < required_head_m: feasible=False; break
                for _ in range(24):
                    mid=(lo+hi)/2
                    if _pump_curve_head(p,q,mid)>=required_head_m: hi=mid
                    else: lo=mid
                sr=hi
            else:
                sr=1.0
                if _pump_curve_head(p,q,sr)+1e-9 < required_head_m: feasible=False; break
            available_head=_pump_curve_head(p,q,sr)
            eff=_pump_eff(p,q,sr)
            # fixed-speed surplus head dissipated by throttling or bypass
            actual_head=max(available_head,required_head_m)
            power_kw=RHO*G*(q/3600)*actual_head/(eff*p.motor_efficiency*(p.vsd_efficiency if is_vsd else 1))/1000
            if power_kw > p.rated_motor_kw*1.15: feasible=False; break
            if not p.curve:
                warnings.append(f'{p.id}: no pump curve data; using estimated parabolic H-Q model')
            if not is_vsd and available_head>required_head_m+2:
                warnings.append(f'{p.id}: fixed-speed excess head is throttled (estimated)')
            units.append({'id':p.id,'starter':p.starter,'flow_m3h':round(q,1),
                          'frequency_hz':round(50*sr,1),'head_m':round(actual_head,1),
                          'power_kw':round(power_kw,2)})
            total+=power_kw
        if feasible and (best is None or total<best['power_kw']):
            best={'power_kw':total,'units':units,'warnings':warnings}
    return best


def _towers(towers:list[CoolingTower],rejection_kw:float,wetbulb_c:float,mode:str,fan_fixed_pct:float,optimize:bool):
    if not towers: return []
    if optimize and mode=='auto':
        speeds=[.55,.7,.85,1.0]
    else: speeds=[fan_fixed_pct/100 if mode=='fixed' else .85]
    results=[]
    for n in range(1,len(towers)+1):
      for selection in combinations(towers,n):
        for speed in speeds:
          if speed<=0:continue
          if any(t.fan_starter!='VSD' and speed<.999 for t in selection):continue
          if any(t.fan_starter=='VSD' and speed*100<t.min_fan_speed_pct for t in selection):continue
          capacity=sum(t.rated_rejection_kw*(speed**.7) for t in selection)
          if capacity<rejection_kw:continue
          fraction=rejection_kw/max(capacity,1)
          cwe=wetbulb_c+2.5+3.7*fraction # heuristic manufacturer data needed
          if cwe>36:continue
          fans=sum(t.fan_kw*(speed**3 if t.fan_starter=='VSD' else 1) for t in selection)
          results.append({'power_kw':fans,'entering_cw_c':cwe,'units':[{'id':t.id,'fan_speed_pct':int(speed*100),'fan_power_kw':round(t.fan_kw*(speed**3 if t.fan_starter=='VSD' else 1),2)} for t in selection]})
    return results


def run_point(plant:Plant,sc:Scenario,load_tr:float|None=None,optimize:bool|None=None)->dict:
    load=sc.cooling_load_tr if load_tr is None else load_tr
    optimize=sc.optimize if optimize is None else optimize
    if load<=0:
        return {'feasible':True,'load_tr':0,'total_kw':0,'kw_per_tr':None,'cop':None,
                'chillers':[],'chw_pumps':[],'cw_pumps':[],'towers':[], 'chws_setpoint_c':sc.chws_setpoint_c,
                'cw_entering_c':None,'hydronic':compute_hydronics(plant,0,sc.min_dp_kpa),
                'breakdown_kw':{'chillers':0,'chw_pumps':0,'cw_pumps':0,'cooling_towers':0},
                'warnings':[],'evaluated':0}
    if load > plant.design_load_tr*1.2:
        return {'feasible':False,'load_tr':load,'reason':'Load exceeds 120% of nominal design load','evaluated':0}
    hyd=compute_hydronics(plant,load,sc.min_dp_kpa)
    if not hyd['feasible']:
        return {'feasible':False,'load_tr':load,'reason':hyd['reason'],'evaluated':0}
    forced_on, flexible, errors =_selected_states(plant,sc)
    if errors: return {'feasible':False,'load_tr':load,'reason':'; '.join(errors),'evaluated':0}
    if optimize:
        selections=[forced_on+list(extra) for k in range(len(flexible)+1) for extra in combinations(flexible,k)]
        temps=sorted(set([round(x,2) for x in np.linspace(sc.chws_min_c,sc.chws_max_c,5)]))
    else:
        selection=list(forced_on)
        if sum(c.capacity_tr*min(c.max_plr,c.max_load_limit_pct/100,sc.max_plr_pct.get(c.id,100)/100) for c in selection)<load:
            for c in flexible:
                selection.append(c)
                if sum(x.capacity_tr*min(x.max_plr,x.max_load_limit_pct/100,sc.max_plr_pct.get(x.id,100)/100) for x in selection)>=load: break
        selections=[selection]
        temps=[sc.chws_setpoint_c]
    min_temp=max(c.min_chws_c for c in plant.chillers)
    max_temp=min(plant.max_terminal_chws_c,*(c.max_chws_c for c in plant.chillers))
    temps=[t for t in temps if min_temp<=t<=max_temp]
    if not temps:
        return {'feasible':False,'load_tr':load,'reason':'CHWS setpoint is outside equipment limits','evaluated':0}
    chw= _pump_group([p for p in plant.pumps if p.service=='chw'],hyd['flow_m3h'],hyd['required_head_m'],sc.chw_pump_mode)
    if chw is None:
        return {'feasible':False,'load_tr':load,'reason':'CHW pump capacity/head insufficient for hydronic circuit','evaluated':0}
    cw_pumps=[p for p in plant.pumps if p.service=='cw']
    cw_head_m=(plant.cw_design_head_m if plant.cw_design_head_m is not None
               else min(18.0, min((p.rated_head_m for p in cw_pumps), default=18.0)*0.9))
    best=None; evaluated=0
    for group in selections:
      if not group:continue
      if sum(c.capacity_tr*min(c.max_plr,c.max_load_limit_pct/100,sc.max_plr_pct.get(c.id,100)/100) for c in group)<load-1e-5: continue
      if sum(c.capacity_tr*c.min_plr for c in group)>load+1e-5: continue
      cw_flow=sum(c.cond_flow_m3h for c in group)
      cw=_pump_group(cw_pumps,cw_flow,cw_head_m,sc.cw_pump_mode)
      if cw is None:continue
      for temp in temps:
        if temp>sc.chws_setpoint_c+1e-5 and not optimize:continue
        # Iterate condenser temp and chiller allocations for coupled heat rejection.
        for tower in _towers(plant.towers,load*TR_KW+load*.7,plant.wet_bulb_c,sc.tower_mode,sc.tower_fixed_fan_pct,optimize):
          cwe=tower['entering_cw_c']
          allocation=None
          for _ in range(3):
            allocation=_allocate(group,load,temp,cwe,sc)
            if allocation is None:break
            p_chiller=sum(chiller_kw(c,q,temp,cwe) for c,q in allocation)
            tower_options=_towers(plant.towers,load*TR_KW+p_chiller,plant.wet_bulb_c,
                                  sc.tower_mode,sc.tower_fixed_fan_pct,optimize)
            # Match same fan staging where possible. If not feasible skip candidate.
            match=next((t for t in tower_options if [(u['id'],u['fan_speed_pct']) for u in t['units']] == [(u['id'],u['fan_speed_pct']) for u in tower['units']]),None)
            if match is None: allocation=None;break
            cwe=match['entering_cw_c']; tower=match
          if allocation is None:continue
          evap_flows=[required_flow_m3h(q,plant.design_delta_t_c) for c,q in allocation]
          if any(q<c.evap_min_flow_m3h-1e-5 or q>c.evap_max_flow_m3h+1e-5 for (c,_),q in zip(allocation,evap_flows)):
              # In a real system bypass/min-flow arrangements must be explicitly modeled.
              continue
          p_chiller=sum(chiller_kw(c,q,temp,cwe) for c,q in allocation)
          total=p_chiller+chw['power_kw']+cw['power_kw']+tower['power_kw']
          evaluated+=1
          if best is None or total<best['total_kw']:
            best={'feasible':True,'load_tr':round(load,2),'total_kw':round(total,2),
                  'kw_per_tr':round(total/load,4),'cop':round(load*TR_KW/total,3),
                  'chws_setpoint_c':round(temp,2),'cw_entering_c':round(cwe,2),
                  'hydronic':hyd,'evaluated':evaluated,
                  'chillers':[{'id':c.id,'load_tr':round(q,2),'plr_pct':round(100*q/c.capacity_tr,1),
                               'power_kw':round(chiller_kw(c,q,temp,cwe),2),
                               'curve_source':'manufacturer_curve' if c.part_load_curve else 'estimated_polynomial'} for c,q in allocation],
                  'chw_pumps':chw['units'],'cw_pumps':cw['units'],'towers':tower['units'],
                  'breakdown_kw':{'chillers':round(p_chiller,2),'chw_pumps':round(chw['power_kw'],2),
                                  'cw_pumps':round(cw['power_kw'],2),'cooling_towers':round(tower['power_kw'],2)},
                  'warnings':hyd.get('warnings',[])+chw['warnings']+cw['warnings']+(
                      ['Tower curve is heuristic; chiller power uses manufacturer part-load curve.']
                      if all(c.part_load_curve for c,_ in allocation)
                      else ['Engineering estimate; synthetic chiller/tower curves must be replaced with manufacturer data.']
                  )}
    if best is None:
        return {'feasible':False,'load_tr':load,'evaluated':evaluated,
                'reason':'No feasible operating point: check chiller PLR/flow, pump limits, tower capacity and setpoints'}
    best['evaluated']=evaluated
    return best


def simulate(plant:Plant,scenario:Scenario)->dict:
    loads=scenario.profile_tr if scenario.profile_tr else [scenario.cooling_load_tr]
    if len(loads)>672: raise ValueError('Too many time steps')
    samples=[run_point(plant,scenario,load,scenario.optimize) for load in loads]
    feasible=all(x['feasible'] for x in samples)
    e_kwh=round(sum(x.get('total_kw',0)*scenario.interval_hours for x in samples if x['feasible']),2)
    delivered_trh=round(sum(x['load_tr']*scenario.interval_hours for x in samples if x['feasible']),2)
    has_tou=plant.tariff_wbp_idr_kwh is not None or plant.tariff_lwbp_idr_kwh is not None
    wbp_rate=plant.tariff_wbp_idr_kwh if plant.tariff_wbp_idr_kwh is not None else plant.tariff_idr_kwh
    lwbp_rate=plant.tariff_lwbp_idr_kwh if plant.tariff_lwbp_idr_kwh is not None else plant.tariff_idr_kwh
    wbp_kwh=0.0; lwbp_kwh=0.0; wbp_cost=0.0; lwbp_cost=0.0
    for idx,pt in enumerate(samples):
        if not pt['feasible']: continue
        step_kwh=pt.get('total_kw',0)*scenario.interval_hours
        if has_tou:
            hour=(scenario.start_hour+idx*scenario.interval_hours)%24
            if 17.0<=hour<22.0:
                wbp_kwh+=step_kwh; wbp_cost+=step_kwh*wbp_rate
            else:
                lwbp_kwh+=step_kwh; lwbp_cost+=step_kwh*lwbp_rate
        else:
            lwbp_kwh+=step_kwh; lwbp_cost+=step_kwh*plant.tariff_idr_kwh
    total_cost=round(wbp_cost+lwbp_cost)
    all_chillers_calibrated=all(bool(c.part_load_curve) for c in plant.chillers)
    model_quality=('CALIBRATED CHILLER CURVES (TOWER HEURISTIC)' if all_chillers_calibrated
                   else 'DEMONSTRATION / NOT VALIDATED AGAINST MANUFACTURER CURVES')
    result={'plant_name':plant.name,'scenario_name':scenario.name,'feasible':feasible,
            'points':samples,'interval_hours':scenario.interval_hours,
            'energy_kwh':e_kwh,'cooling_trh':delivered_trh,
            'weighted_kw_per_tr':round(e_kwh/delivered_trh,4) if delivered_trh else None,
            'cost_idr':total_cost,
            'tariff_mode':'tou' if has_tou else 'flat',
            'wbp_kwh':round(wbp_kwh,2),'lwbp_kwh':round(lwbp_kwh,2),
            'wbp_cost_idr':round(wbp_cost),'lwbp_cost_idr':round(lwbp_cost),
            'violations':[{'step':i+1,'load_tr':x['load_tr'],'reason':x.get('reason')} for i,x in enumerate(samples) if not x['feasible']],
            'model_quality':model_quality}
    return result
