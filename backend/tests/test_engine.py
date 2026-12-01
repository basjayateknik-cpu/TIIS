import copy
from tiis.demo import demo_plant,demo_scenario
from tiis.engine import simulate, chiller_kw
from tiis.hydronic import branch_pressure_drop,required_flow_m3h
from tiis.schemas import CurvePoint, ChillerCurvePoint


def run(load=900,opt=False):
    p=demo_plant();s=demo_scenario();s.cooling_load_tr=load;s.optimize=opt
    return simulate(p,s)


def test_demo_point_feasible_and_conserves_energy():
    r=run();p=r['points'][0]
    assert r['feasible']
    assert abs(sum(x['load_tr'] for x in p['chillers'])-900)<0.1
    assert abs(sum(p['breakdown_kw'].values())-p['total_kw'])<0.05
    assert p['kw_per_tr']>0


def test_optimizer_reduces_total_kw_on_same_inputs():
    base=run(900,False)
    optimized=run(900,True)
    assert base['feasible'] and optimized['feasible']
    assert optimized['energy_kwh']<=base['energy_kwh'] + .01


def test_chiller_force_off_and_load_limit_infeasible():
    p=demo_plant();s=demo_scenario()
    s.force_chillers={'CH-03':'off'}
    s.max_plr_pct={'CH-01':75,'CH-02':100}
    r=simulate(p,s)
    assert not r['feasible']
    assert r['violations']


def test_chw_setpoint_terminal_limit():
    p=demo_plant();s=demo_scenario()
    s.optimize=True;s.chws_min_c=6.0;s.chws_max_c=10
    r=simulate(p,s)
    assert r['feasible']
    assert r['points'][0]['chws_setpoint_c']<=p.max_terminal_chws_c


def test_non_vsd_never_receives_modulated_frequency():
    r=run(900,True)
    assert r['feasible']
    for p in r['points'][0]['cw_pumps']:
        assert p['frequency_hz']==50


def test_time_series_energy_integrates():
    p=demo_plant();s=demo_scenario();s.profile_tr=[300,600,900];s.interval_hours=.5
    r=simulate(p,s)
    assert len(r['points'])==3 and r['feasible']
    assert abs(r['energy_kwh']-.5*sum(x['total_kw'] for x in r['points']))<0.03


def test_hydronic_flow_and_dp():
    a=branch_pressure_drop(200,100,200,.045,5,25)
    b=branch_pressure_drop(300,100,200,.045,5,25)
    assert b['total_dp_kpa']>a['total_dp_kpa']
    assert required_flow_m3h(900,5.5)>400


def test_high_load_infeasibility_reports_reason():
    p=demo_plant();s=demo_scenario();s.cooling_load_tr=3000
    r=simulate(p,s)
    assert not r['feasible']
    assert 'exceeds' in r['violations'][0]['reason']


def test_forced_off_reduces_available_capacity():
    p=demo_plant();s=demo_scenario();s.force_chillers={'CH-01':'off','CH-02':'off'}
    s.cooling_load_tr=900
    r=simulate(p,s)
    assert not r['feasible']


def test_non_vsd_cooling_tower_fan_never_modulates():
    for starter in ('DOL', 'SOFT_STARTER'):
        p=demo_plant()
        for t in p.towers:
            t.fan_starter=starter
        s=demo_scenario();s.cooling_load_tr=600;s.optimize=True
        r=simulate(p,s)
        assert r['feasible']
        assert r['points'][0]['towers']
        for t in r['points'][0]['towers']:
            assert t['fan_speed_pct']==100


def test_no_curve_data_declares_estimated_model():
    p=demo_plant();s=demo_scenario()
    r=simulate(p,s)
    assert r['feasible']
    assert 'NOT VALIDATED' in r['model_quality']
    warnings=r['points'][0]['warnings']
    assert any('synthetic chiller/tower' in w.lower() for w in warnings)
    assert any('no pump curve data' in w.lower() and 'estimated' in w.lower() for w in warnings)

    # When a pump has explicit curve points, no missing-curve warning is emitted for it
    p2=demo_plant()
    sample_curve=[CurvePoint(flow_m3h=0,head_m=30,efficiency_pct=50),
                  CurvePoint(flow_m3h=325,head_m=25,efficiency_pct=78),
                  CurvePoint(flow_m3h=450,head_m=18,efficiency_pct=68)]
    for pump in p2.pumps:
        pump.curve=sample_curve
    r2=simulate(p2,s)
    assert r2['feasible']
    assert not any('no pump curve data' in w.lower() for w in r2['points'][0]['warnings'])


def test_zero_load_returns_zero_energy_and_no_false_cop():
    p=demo_plant();s=demo_scenario();s.cooling_load_tr=0
    r=simulate(p,s)
    assert r['feasible']
    assert r['energy_kwh']==0
    assert r['cost_idr']==0
    assert r['weighted_kw_per_tr'] is None
    pt=r['points'][0]
    assert pt['total_kw']==0
    assert pt['kw_per_tr'] is None
    assert pt['cop'] is None


def test_cw_pump_supports_custom_head_and_vsd_mode():
    # Custom lower rated head should not fail against a hardcoded 18 m head
    p=demo_plant()
    for pump in p.pumps:
        if pump.service=='cw':
            pump.rated_head_m=15.0
            pump.starter='VSD'
    s=demo_scenario();s.cooling_load_tr=900;s.optimize=True;s.cw_pump_mode='auto'
    r=simulate(p,s)
    assert r['feasible']
    assert any(u['frequency_hz']<50.0 for u in r['points'][0]['cw_pumps'])

    # Explicit cw_design_head_m and fixed cw_pump_mode forces 50 Hz
    p.cw_design_head_m=14.0
    s.cw_pump_mode='fixed'
    r_fixed=simulate(p,s)
    assert r_fixed['feasible']
    assert all(u['frequency_hz']==50.0 for u in r_fixed['points'][0]['cw_pumps'])


def test_chiller_part_load_curve_replaces_synthetic_polynomial():
    p=demo_plant()
    ch=p.chillers[0]
    poly_kw=chiller_kw(ch,350,ch.rated_chws_c,ch.rated_cwe_c)
    # Non-monotonic YK-style part-load curve (best efficiency at 70% load)
    curve=[
        ChillerCurvePoint(load_pct=30,kw=120.0),
        ChillerCurvePoint(load_pct=50,kw=170.0),
        ChillerCurvePoint(load_pct=70,kw=210.0),
        ChillerCurvePoint(load_pct=100,kw=310.0),
    ]
    for c in p.chillers:
        c.part_load_curve=curve
    # At exact 70% of 500 TR = 350 TR at rated temps, must return 210.0 kW (not synthetic polynomial)
    curve_kw=chiller_kw(p.chillers[0],350,ch.rated_chws_c,ch.rated_cwe_c)
    assert abs(curve_kw-210.0)<1e-6
    assert abs(curve_kw-poly_kw)>10.0

    s=demo_scenario();s.cooling_load_tr=700;s.optimize=False
    r=simulate(p,s)
    assert r['feasible']
    assert 'CALIBRATED CHILLER CURVES' in r['model_quality']
    assert all(u['curve_source']=='manufacturer_curve' for u in r['points'][0]['chillers'])


def test_wbp_lwbp_tariff_24h_profile_cost():
    p=demo_plant()
    p.tariff_wbp_idr_kwh=1615.77
    p.tariff_lwbp_idr_kwh=1077.18
    s=demo_scenario()
    s.profile_tr=[600]*24
    s.interval_hours=1.0
    s.start_hour=0
    r=simulate(p,s)
    assert r['feasible']
    assert r['tariff_mode']=='tou'
    # Hours 17, 18, 19, 20, 21 are WBP (5 hours); remaining 19 hours are LWBP
    step_kw=r['points'][0]['total_kw']
    assert abs(r['wbp_kwh']-5*step_kw)<0.1
    assert abs(r['lwbp_kwh']-19*step_kw)<0.1
    expected_cost=round(5*step_kw*1615.77+19*step_kw*1077.18)
    assert abs(r['cost_idr']-expected_cost)<=2
