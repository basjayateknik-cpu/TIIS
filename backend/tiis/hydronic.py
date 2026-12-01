"""Darcy-Weisbach branch-based hydronics. Not a general network nodal solver."""
import math
from .schemas import Plant

RHO = 997.0           # kg/m3, approximate water at chiller conditions
MU = 0.001            # Pa.s, approximate dynamic viscosity
CP_KJ_KGK = 4.186     # kJ/(kg K)
G = 9.80665
TR_KW = 3.51685284


def required_flow_m3h(load_tr: float, delta_t_c: float) -> float:
    return load_tr * TR_KW * 3600 / (RHO * CP_KJ_KGK * delta_t_c)


def friction_factor(reynolds: float, roughness_m: float, d_m: float) -> float:
    if reynolds < 1e-10:
        return 0
    if reynolds < 2300:
        return 64 / reynolds
    # Swamee-Jain approximation, suitable for first-pass engineering estimate
    return 0.25 / math.log10(roughness_m / (3.7*d_m) + 5.74/(reynolds**0.9))**2


def branch_pressure_drop(flow_m3h: float, length_m: float, diameter_mm: float,
                         roughness_mm: float, minor_k: float, equipment_dp_kpa: float) -> dict:
    d = diameter_mm/1000
    q_m3s = flow_m3h/3600
    area = math.pi*d*d/4
    velocity = q_m3s/area
    reynolds = RHO * velocity * d/MU
    f = friction_factor(reynolds, roughness_mm/1000, d)
    pipe_dp_kpa = (f*length_m/d + minor_k) * RHO*velocity**2/2/1000
    # Equipment pressure-drop input is a design-point simplification in MVP.
    return dict(flow_m3h=round(flow_m3h, 2), velocity_ms=round(velocity, 3),
                reynolds=round(reynolds), pipe_dp_kpa=round(pipe_dp_kpa, 3),
                equipment_dp_kpa=round(equipment_dp_kpa, 3),
                total_dp_kpa=round(pipe_dp_kpa+equipment_dp_kpa, 3),
                friction_factor=round(f, 5))


def compute_hydronics(plant: Plant, load_tr: float, dp_min_kpa: float) -> dict:
    flow = required_flow_m3h(load_tr, plant.design_delta_t_c)
    total_shares = sum(b.load_share_pct for b in plant.branches)
    if total_shares <= 0:
        return {'feasible':False, 'reason':'Branch load shares sum to zero','branches':[]}
    results = []
    for b in plant.branches:
        q = flow * b.load_share_pct/total_shares
        result = branch_pressure_drop(q,b.length_m,b.diameter_mm,b.roughness_mm,b.minor_k,b.equipment_dp_kpa)
        result['id']=b.id
        # Two-way valve approximation at nominal ΔP. Exact network balancing is not modeled.
        if b.valve_kvs is not None:
            valve_dp_bar = max(0.001,dp_min_kpa / 100)
            req_kvs=q/math.sqrt(valve_dp_bar)
            relative_kv=min(1,req_kvs/b.valve_kvs)
            result['valve_opening_pct']=round(100 * math.log(1+49*relative_kv)/math.log(50),1)
            result['valve_capacity_sufficient']=req_kvs <= b.valve_kvs
        else:
            result['valve_opening_pct']=None
            result['valve_capacity_sufficient']=True
        results.append(result)
    critical=max(results,key=lambda x:x['total_dp_kpa'])
    required_dp=max(critical['total_dp_kpa'],dp_min_kpa)
    return {'feasible':True, 'flow_m3h':round(flow,2), 'critical_branch':critical['id'],
            'required_dp_kpa':round(required_dp,2),'required_head_m':round(required_dp*1000/(RHO*G),2),
            'branches':results,
            'warnings':[f'{x["id"]}: valve nominal Kvs insufficient' for x in results if not x['valve_capacity_sufficient']]}
