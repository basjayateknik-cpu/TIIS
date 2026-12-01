"""Synthetic demo data, never manufacturer-certified selection data."""
from .schemas import Plant, Chiller, Pump, CoolingTower, HydronicBranch, Scenario


def demo_plant() -> Plant:
    return Plant(
        id='office-tower-a', name='Office Tower A · Demo', design_load_tr=1500,
        design_delta_t_c=5.5, wet_bulb_c=25.8, tariff_idr_kwh=1550,
        chillers=[
            Chiller(id=f'CH-{i:02}', name=f'Water Cooled Chiller {i}', capacity_tr=500,
                    nominal_kw_per_tr=0.61+(i-1)*0.025,
                    evap_min_flow_m3h=92, evap_max_flow_m3h=340,
                    cond_flow_m3h=360) for i in (1,2,3)
        ],
        pumps=[
            Pump(id=f'P-CHW-{i:02}', service='chw', starter='VSD' if i <= 2 else 'DOL',
                 rated_flow_m3h=325, rated_head_m=25, rated_motor_kw=38) for i in (1,2,3)
        ] + [
            Pump(id=f'P-CW-{i:02}', service='cw', starter='DOL',
                 rated_flow_m3h=360, rated_head_m=21, rated_motor_kw=32) for i in (1,2,3)
        ],
        towers=[
            CoolingTower(id=f'CT-{i:02}', fan_starter='VSD', rated_rejection_kw=3600, fan_kw=26)
            for i in (1,2)
        ],
        branches=[
            HydronicBranch(id='AHU-A', length_m=180, diameter_mm=200, minor_k=14,
                           equipment_dp_kpa=35, load_share_pct=45, valve_kvs=400),
            HydronicBranch(id='AHU-B', length_m=230, diameter_mm=180, minor_k=16,
                           equipment_dp_kpa=42, load_share_pct=35, valve_kvs=350),
            HydronicBranch(id='AHU-C', length_m=260, diameter_mm=150, minor_k=18,
                           equipment_dp_kpa=38, load_share_pct=20, valve_kvs=250),
        ],
    )


def demo_scenario() -> Scenario:
    return Scenario(name='S1 · Existing operation', cooling_load_tr=900,
                    chws_setpoint_c=6.5, optimize=False)
