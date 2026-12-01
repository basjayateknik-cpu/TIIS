"""Engineering equipment catalog schemas and synthetic reference seed library.

Note: Reference curves and nominal catalog ratings are synthetic engineering defaults
for simulation workflow demonstration; verify with manufacturer selection software
before final design or procurement.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal
from pydantic import BaseModel, Field

EquipmentCategory = Literal['chillers', 'pumps', 'towers', 'hydronic', 'ahu']
EquipmentStatus = Literal['Approved', 'Draft', 'Inactive']


class EquipmentDocument(BaseModel):
    name: str
    doc_type: str = 'PDF'
    size: str = '1.05 MB'
    uploaded_at: str = '2026-01-15'


class EquipmentLifecycleEntry(BaseModel):
    timestamp: str
    actor: str = 'Lead HVAC Engineer'
    action: str
    note: str = ''


class OperatingLimitItem(BaseModel):
    label: str
    range: str


class EquipmentCatalogItem(BaseModel):
    id: str
    category: EquipmentCategory
    brand: str
    model: str
    series: str = ''
    version: str = 'Rev. A'
    equipment_type: str
    sub_type: str
    status: EquipmentStatus = 'Approved'
    capacity_value: float = Field(gt=0)
    capacity_unit: str = 'RT'
    secondary_capacity: str = ''
    efficiency_value: float = Field(gt=0)
    efficiency_iplv: float | None = None
    efficiency_label: str = 'COP'
    refrigerant: str | None = None
    specs: dict[str, Any] = Field(default_factory=dict)
    operating_limits: list[OperatingLimitItem] = Field(default_factory=list)
    curves: dict[str, list[dict[str, float]]] = Field(default_factory=dict)
    part_load_curve: list[dict[str, float | None]] = Field(default_factory=list)
    pump_curve: list[dict[str, float]] = Field(default_factory=list)
    documents: list[EquipmentDocument] = Field(default_factory=list)
    lifecycle: list[EquipmentLifecycleEntry] = Field(default_factory=list)
    updated_utc: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    is_reference_synthetic: bool = True


def _chiller_curves(cap_rt: float, cop_fl: float, is_air_cooled: bool = False) -> tuple[dict[str, list[dict[str, float]]], list[dict[str, float | None]]]:
    """Generate realistic synthetic chiller curves for capacity, COP, power, and EIR."""
    cap_kw = cap_rt * 3.51685
    fl_power_kw = round(cap_kw / max(0.5, cop_fl), 1)
    cap_vs_chw = [
        {'x': round(t, 1), 'y': round(cap_rt * (0.88 + (t - 4.0) * 0.032), 0)}
        for t in (4.0, 5.0, 6.0, 6.7, 7.5, 8.5, 9.5, 10.5)
    ]
    plr_pts = [0.20, 0.30, 0.40, 0.50, 0.60, 0.75, 0.85, 1.00]
    if is_air_cooled:
        cop_mults = [0.76, 0.88, 0.98, 1.05, 1.09, 1.08, 1.04, 1.00]
    else:
        cop_mults = [0.68, 0.82, 0.94, 1.03, 1.09, 1.11, 1.07, 1.00]

    cop_vs_plr = []
    power_vs_plr = []
    eir_vs_plr = []
    part_load_curve = []
    for plr, mult in zip(plr_pts, cop_mults):
        cop_val = round(cop_fl * mult, 2)
        load_kw = cap_kw * plr
        pwr_kw = round(load_kw / max(0.5, cop_val), 1)
        eir_val = round(1.0 / max(0.5, cop_val), 3)
        kw_per_tr = round(3.51685 / max(0.5, cop_val), 3)
        cop_vs_plr.append({'x': plr, 'y': cop_val})
        power_vs_plr.append({'x': plr, 'y': pwr_kw})
        eir_vs_plr.append({'x': plr, 'y': eir_val})
        part_load_curve.append({'load_pct': round(plr * 100, 1), 'kw': pwr_kw, 'kw_per_tr': kw_per_tr})

    return {
        'capacity_vs_chws': cap_vs_chw,
        'cop_vs_plr': cop_vs_plr,
        'power_vs_plr': power_vs_plr,
        'eir_vs_plr': eir_vs_plr,
    }, part_load_curve


def _make_chiller(
    *,
    brand: str,
    model: str,
    series: str,
    version: str,
    sub_type: str,
    compressor_type: str,
    cap_rt: float,
    cop_fl: float,
    cop_iplv: float,
    refrigerant: str,
    status: EquipmentStatus = 'Approved',
    compressors_count: int = 1,
    voltage: str = '3Φ, 380–415 V, 50 Hz',
) -> EquipmentCatalogItem:
    is_air = 'Air' in sub_type
    cap_kw = round(cap_rt * 3.51685)
    kw_per_tr = round(3.51685 / cop_fl, 3)
    kw_per_tr_iplv = round(3.51685 / cop_iplv, 3)
    chw_flow_m3h = round(cap_rt * 0.40, 0)
    chw_flow_gpm = round(chw_flow_m3h * 4.40287, 0)
    chw_dp_kpa = round(28 + (cap_rt / 1800) * 18, 1)
    chw_dp_ft = round(chw_dp_kpa * 0.33455, 1)
    cw_flow_m3h = 0 if is_air else round(cap_rt * 0.50, 0)
    cw_flow_gpm = 0 if is_air else round(cw_flow_m3h * 4.40287, 0)
    cw_dp_kpa = 0 if is_air else round(26 + (cap_rt / 1800) * 14, 1)
    cw_dp_ft = 0 if is_air else round(cw_dp_kpa * 0.33455, 1)
    power_input_kw = round(cap_kw / cop_fl, 1)
    curves, plc = _chiller_curves(cap_rt, cop_fl, is_air_cooled=is_air)

    slug = f'ch-{brand}-{model}'.lower().replace(' ', '-').replace('/', '-')
    limits = [
        OperatingLimitItem(label='Chilled Water Leaving Temp.', range='4.0 – 12.0 °C'),
        OperatingLimitItem(label='Chilled Water Entering Temp.', range='6.0 – 17.0 °C'),
    ]
    if is_air:
        limits.append(OperatingLimitItem(label='Ambient Air Entering Temp.', range='5.0 – 46.0 °C'))
    else:
        limits.extend([
            OperatingLimitItem(label='Condenser Water Entering Temp.', range='18.0 – 32.0 °C'),
            OperatingLimitItem(label='Condenser Water Leaving Temp.', range='24.0 – 37.0 °C'),
        ])
    limits.append(OperatingLimitItem(label='Ambient (Storage/Operation)', range='-20 – 50 °C'))

    return EquipmentCatalogItem(
        id=slug,
        category='chillers',
        brand=brand,
        model=model,
        series=series,
        version=version,
        equipment_type=f'{compressor_type.split(" ")[0]} Chiller ({sub_type})',
        sub_type=sub_type,
        status=status,
        capacity_value=cap_rt,
        capacity_unit='RT',
        secondary_capacity=f'{cap_kw:,} kW',
        efficiency_value=cop_fl,
        efficiency_iplv=cop_iplv,
        efficiency_label='COP',
        refrigerant=refrigerant,
        specs={
            'capacity_rt': cap_rt,
            'capacity_kw': cap_kw,
            'cop_full_load': cop_fl,
            'cop_iplv': cop_iplv,
            'kw_per_tr': kw_per_tr,
            'kw_per_tr_iplv': kw_per_tr_iplv,
            'chw_flow_gpm': chw_flow_gpm,
            'chw_flow_m3h': chw_flow_m3h,
            'chw_dp_ft': chw_dp_ft,
            'chw_dp_kpa': chw_dp_kpa,
            'cw_flow_gpm': cw_flow_gpm,
            'cw_flow_m3h': cw_flow_m3h,
            'cw_dp_ft': cw_dp_ft,
            'cw_dp_kpa': cw_dp_kpa,
            'refrigerant': refrigerant,
            'compressor_type': compressor_type,
            'compressors_count': compressors_count,
            'power_input_kw': power_input_kw,
            'voltage_freq': voltage,
            'min_plr': 0.20,
            'max_plr': 1.00,
            'evap_min_flow_m3h': round(chw_flow_m3h * 0.45, 0),
            'evap_max_flow_m3h': round(chw_flow_m3h * 1.35, 0),
            'cond_flow_m3h': cw_flow_m3h if cw_flow_m3h > 0 else round(chw_flow_m3h * 1.25, 0),
            'rated_chws_c': 6.7,
            'rated_cwe_c': 29.4 if not is_air else 35.0,
            'min_chws_c': 4.0,
            'max_chws_c': 12.0,
        },
        operating_limits=limits,
        curves=curves,
        part_load_curve=plc,
        documents=[
            EquipmentDocument(name=f'{model}_CapacityCurve.pdf', doc_type='PDF', size='1.24 MB', uploaded_at='2026-01-12'),
            EquipmentDocument(name=f'{model}_COPCurve.pdf', doc_type='PDF', size='1.08 MB', uploaded_at='2026-01-12'),
            EquipmentDocument(name=f'{model}_PowerCurve.pdf', doc_type='PDF', size='1.07 MB', uploaded_at='2026-01-12'),
            EquipmentDocument(name=f'{model}_EIRCurve.pdf', doc_type='PDF', size='0.96 MB', uploaded_at='2026-01-12'),
        ],
        lifecycle=[
            EquipmentLifecycleEntry(timestamp='2026-01-10T09:15:00Z', actor='HVAC Engineering Team', action='Created', note='Added reference technical data & synthetic curves.'),
            EquipmentLifecycleEntry(timestamp='2026-01-14T14:30:00Z', actor='Senior Plant Specialist', action=status, note=f'Model status set to {status} for library usage.'),
        ],
    )


def _make_pump(
    *,
    brand: str,
    model: str,
    series: str,
    sub_type: str,
    service: Literal['chw', 'cw'],
    starter: Literal['VSD', 'DOL', 'STAR_DELTA', 'SOFT_STARTER'],
    flow_m3h: float,
    head_m: float,
    motor_kw: float,
    pump_eff: float,
    status: EquipmentStatus = 'Approved',
) -> EquipmentCatalogItem:
    slug = f'pmp-{brand}-{model}'.lower().replace(' ', '-').replace('/', '-')
    flows = [round(flow_m3h * f, 1) for f in (0.0, 0.3, 0.5, 0.75, 1.0, 1.15, 1.3)]
    hq = []
    eff = []
    pwr = []
    npshr = []
    pump_curve = []
    for f_ratio, q in zip((0.0, 0.3, 0.5, 0.75, 1.0, 1.15, 1.3), flows):
        h = round(head_m * (1.22 - 0.22 * (f_ratio ** 1.85)), 2)
        e = round(max(22.0, pump_eff * 100 * (1 - 0.85 * ((f_ratio - 0.98) ** 2))), 1)
        p_kw = round((998 * 9.81 * (q / 3600) * h) / (1000 * max(0.2, e / 100) * 0.93), 2) if q > 0 else round(motor_kw * 0.28, 2)
        npsh = round(1.6 + 2.8 * (f_ratio ** 1.7), 2)
        hq.append({'x': q, 'y': h})
        eff.append({'x': q, 'y': e})
        pwr.append({'x': q, 'y': p_kw})
        npshr.append({'x': q, 'y': npsh})
        pump_curve.append({'flow_m3h': q, 'head_m': h, 'efficiency_pct': e})

    return EquipmentCatalogItem(
        id=slug,
        category='pumps',
        brand=brand,
        model=model,
        series=series,
        version='Rev. A',
        equipment_type=f'Centrifugal Pump ({sub_type})',
        sub_type=sub_type,
        status=status,
        capacity_value=flow_m3h,
        capacity_unit='m³/h',
        secondary_capacity=f'{head_m} m Head · {motor_kw} kW',
        efficiency_value=round(pump_eff * 100, 1),
        efficiency_iplv=97.0 if starter == 'VSD' else None,
        efficiency_label='Pump Eff. (%)',
        refrigerant=starter,
        specs={
            'service': service,
            'starter': starter,
            'rated_flow_m3h': flow_m3h,
            'rated_head_m': head_m,
            'rated_motor_kw': motor_kw,
            'pump_efficiency': pump_eff,
            'motor_efficiency': 0.94,
            'vsd_efficiency': 0.97 if starter == 'VSD' else 1.0,
            'min_hz': 30 if starter == 'VSD' else 50,
            'max_hz': 50,
            'impeller_speed_rpm': 1480,
            'flange_dn': f'DN{round(100 + flow_m3h / 4)}',
            'voltage_freq': '3Φ, 380–415 V, 50 Hz',
        },
        operating_limits=[
            OperatingLimitItem(label='Fluid Temperature Range', range='2.0 – 90.0 °C'),
            OperatingLimitItem(label='Max Working Pressure', range='16 bar (PN16)'),
            OperatingLimitItem(label='VSD Frequency Range', range='30 – 50 Hz' if starter == 'VSD' else '50 Hz Fixed'),
            OperatingLimitItem(label='Minimum Continuous Flow', range=f'{round(flow_m3h * 0.25)} m³/h'),
        ],
        curves={
            'head_vs_flow': hq,
            'eff_vs_flow': eff,
            'power_vs_flow': pwr,
            'npshr_vs_flow': npshr,
        },
        pump_curve=pump_curve,
        documents=[
            EquipmentDocument(name=f'{model}_HQ_Curve.pdf', doc_type='PDF', size='0.88 MB', uploaded_at='2026-01-12'),
            EquipmentDocument(name=f'{model}_MotorDatasheet.pdf', doc_type='PDF', size='0.64 MB', uploaded_at='2026-01-12'),
        ],
        lifecycle=[
            EquipmentLifecycleEntry(timestamp='2026-01-11T10:00:00Z', actor='Hydronic Engineer', action='Created', note='Added pump H-Q curve and motor ratings.'),
            EquipmentLifecycleEntry(timestamp='2026-01-15T11:20:00Z', actor='Lead HVAC Engineer', action=status, note=f'Status: {status}.'),
        ],
    )


def _make_tower(
    *,
    brand: str,
    model: str,
    series: str,
    sub_type: str,
    fan_starter: Literal['VSD', 'DOL', 'STAR_DELTA', 'SOFT_STARTER'],
    rejection_kw: float,
    fan_kw: float,
    min_speed_pct: float = 45,
    status: EquipmentStatus = 'Approved',
) -> EquipmentCatalogItem:
    slug = f'ct-{brand}-{model}'.lower().replace(' ', '-').replace('/', '-')
    wb_pts = [20, 22, 24, 25.8, 27, 28, 30]
    spd_pts = [40, 50, 60, 70, 80, 90, 100]
    rej_vs_wb = [{'x': wb, 'y': round(rejection_kw * (1.28 - (wb - 20) * 0.048), 0)} for wb in wb_pts]
    pwr_vs_spd = [{'x': s, 'y': round(fan_kw * ((s / 100) ** 3), 2)} for s in spd_pts]
    app_vs_spd = [{'x': s, 'y': round(2.8 + (100 - s) * 0.065, 2)} for s in spd_pts]
    cap_vs_flow = [{'x': round(f * 100, 0), 'y': round(rejection_kw * (0.35 + 0.65 * f), 0)} for f in (0.4, 0.6, 0.8, 1.0, 1.15)]

    return EquipmentCatalogItem(
        id=slug,
        category='towers',
        brand=brand,
        model=model,
        series=series,
        version='Rev. A',
        equipment_type=f'Cooling Tower ({sub_type})',
        sub_type=sub_type,
        status=status,
        capacity_value=rejection_kw,
        capacity_unit='kW',
        secondary_capacity=f'{round(rejection_kw / 4.396)} Nominal RT · {fan_kw} kW Fan',
        efficiency_value=round(rejection_kw / fan_kw, 1),
        efficiency_iplv=None,
        efficiency_label='kW Rej / kW Fan',
        refrigerant=fan_starter,
        specs={
            'rated_rejection_kw': rejection_kw,
            'fan_kw': fan_kw,
            'fan_starter': fan_starter,
            'min_fan_speed_pct': min_speed_pct,
            'design_wet_bulb_c': 26.5,
            'design_cwr_c': 35.0,
            'design_cws_c': 29.5,
            'design_approach_c': 3.0,
            'design_cw_flow_m3h': round(rejection_kw / 6.38, 0),
            'basin_capacity_l': round(rejection_kw * 1.4, 0),
            'voltage_freq': '3Φ, 380–415 V, 50 Hz',
        },
        operating_limits=[
            OperatingLimitItem(label='Design Wet-Bulb Temp.', range='18.0 – 30.0 °C'),
            OperatingLimitItem(label='Entering Water Temp. (Max)', range='52.0 °C'),
            OperatingLimitItem(label='Fan Speed Modulation', range=f'{min_speed_pct} – 100 %' if fan_starter == 'VSD' else '100 % Fixed'),
            OperatingLimitItem(label='Minimum Cell Flow', range='50 % Design Flow'),
        ],
        curves={
            'rej_vs_wb': rej_vs_wb,
            'fan_pwr_vs_speed': pwr_vs_spd,
            'approach_vs_speed': app_vs_spd,
            'rej_vs_flow': cap_vs_flow,
        },
        documents=[
            EquipmentDocument(name=f'{model}_ThermalRating.pdf', doc_type='PDF', size='1.12 MB', uploaded_at='2026-01-13'),
            EquipmentDocument(name=f'{model}_SoundData.pdf', doc_type='PDF', size='0.54 MB', uploaded_at='2026-01-13'),
        ],
        lifecycle=[
            EquipmentLifecycleEntry(timestamp='2026-01-12T08:40:00Z', actor='Plant Engineer', action='Created', note='Thermal rejection curves imported.'),
            EquipmentLifecycleEntry(timestamp='2026-01-15T15:10:00Z', actor='Senior Plant Specialist', action=status, note=f'Tower status: {status}.'),
        ],
    )


def _make_hydronic(
    *,
    brand: str,
    model: str,
    series: str,
    sub_type: str,
    kvs: float,
    dp_kpa: float,
    diameter_mm: float,
    status: EquipmentStatus = 'Approved',
) -> EquipmentCatalogItem:
    slug = f'hyd-{brand}-{model}'.lower().replace(' ', '-').replace('/', '-')
    openings = [10, 25, 40, 55, 70, 85, 100]
    kv_curve = [{'x': o, 'y': round(kvs * ((o / 100) ** 1.6), 1)} for o in openings]
    dp_curve = [{'x': round(q * kvs * 0.25, 0), 'y': round(dp_kpa * (q ** 2), 1)} for q in (0.2, 0.4, 0.6, 0.8, 1.0, 1.2)]
    flow_curve = [{'x': o, 'y': round(kvs * 0.45 * (o / 100), 1)} for o in openings]
    auth_curve = [{'x': round(a / 10, 2), 'y': round(100 * (a / 10) ** 0.5, 1)} for a in (1, 2, 4, 6, 8, 10)]

    return EquipmentCatalogItem(
        id=slug,
        category='hydronic',
        brand=brand,
        model=model,
        series=series,
        version='Rev. A',
        equipment_type=f'Hydronic Component ({sub_type})',
        sub_type=sub_type,
        status=status,
        capacity_value=kvs,
        capacity_unit='Kvs',
        secondary_capacity=f'DN{int(diameter_mm)} · ΔP {dp_kpa} kPa',
        efficiency_value=dp_kpa,
        efficiency_iplv=None,
        efficiency_label='Design ΔP (kPa)',
        refrigerant=f'DN{int(diameter_mm)}',
        specs={
            'diameter_mm': diameter_mm,
            'valve_kvs': kvs,
            'equipment_dp_kpa': dp_kpa,
            'length_m': 200,
            'roughness_mm': 0.045,
            'minor_k': 14.0,
            'load_share_pct': 35.0,
            'pressure_rating': 'PN16 / ANSI 150',
            'actuator': 'Modulating 0–10 V DC / BACnet' if 'Valve' in sub_type else 'Passive Mechanical',
            'body_material': 'Ductile Iron / Stainless Trim',
        },
        operating_limits=[
            OperatingLimitItem(label='Operating Pressure Max', range='16.0 bar'),
            OperatingLimitItem(label='Fluid Temperature', range='-10 – 120 °C'),
            OperatingLimitItem(label='Close-off Differential', range='1,000 kPa'),
            OperatingLimitItem(label='Recommended Authority', range='0.30 – 0.60'),
        ],
        curves={
            'kv_vs_stroke': kv_curve,
            'dp_vs_flow': dp_curve,
            'flow_vs_stroke': flow_curve,
            'authority_curve': auth_curve,
        },
        documents=[
            EquipmentDocument(name=f'{model}_Submittal.pdf', doc_type='PDF', size='0.78 MB', uploaded_at='2026-01-14'),
        ],
        lifecycle=[
            EquipmentLifecycleEntry(timestamp='2026-01-14T11:00:00Z', actor='Hydronic Specialist', action=status, note=f'Component {status} for network branch assignment.'),
        ],
    )


def _make_ahu(
    *,
    brand: str,
    model: str,
    series: str,
    sub_type: str,
    cap_tr: float,
    airflow_cfm: float,
    fan_kw: float,
    status: EquipmentStatus = 'Approved',
) -> EquipmentCatalogItem:
    slug = f'ahu-{brand}-{model}'.lower().replace(' ', '-').replace('/', '-')
    chw_temps = [5.0, 6.0, 6.7, 7.5, 8.5, 9.5, 10.5]
    cap_vs_chws = [{'x': t, 'y': round(cap_tr * (1.14 - (t - 5.0) * 0.055), 1)} for t in chw_temps]
    flow_pts = [40, 55, 70, 85, 100, 110]
    fan_pwr = [{'x': f, 'y': round(fan_kw * ((f / 100) ** 2.8), 2)} for f in flow_pts]
    coil_dp = [{'x': f, 'y': round(38 * ((f / 100) ** 1.9), 1)} for f in flow_pts]
    lat_curve = [{'x': t, 'y': round(t + 6.2, 1)} for t in chw_temps]

    return EquipmentCatalogItem(
        id=slug,
        category='ahu',
        brand=brand,
        model=model,
        series=series,
        version='Rev. A',
        equipment_type=f'{sub_type} Terminal Unit',
        sub_type=sub_type,
        status=status,
        capacity_value=cap_tr,
        capacity_unit='TR',
        secondary_capacity=f'{int(airflow_cfm):,} CFM · {fan_kw} kW Fan',
        efficiency_value=round(cap_tr * 3.51685 / fan_kw, 1),
        efficiency_iplv=None,
        efficiency_label='Thermal/Fan Ratio',
        refrigerant='CHW Coil',
        specs={
            'cooling_capacity_tr': cap_tr,
            'cooling_capacity_kw': round(cap_tr * 3.51685, 1),
            'airflow_cfm': airflow_cfm,
            'airflow_cmh': round(airflow_cfm * 1.699, 0),
            'chw_flow_m3h': round(cap_tr * 0.40, 1),
            'coil_dp_kpa': 38.0,
            'fan_power_kw': fan_kw,
            'external_static_pa': 650,
            'entering_chws_c': 6.7,
            'leaving_chwr_c': 12.2,
            'max_terminal_chws_c': 9.0,
        },
        operating_limits=[
            OperatingLimitItem(label='Chilled Water Supply Temp.', range='4.5 – 10.0 °C'),
            OperatingLimitItem(label='Design Coil ΔT', range='5.0 – 6.5 °C'),
            OperatingLimitItem(label='Airflow Turndown', range='40 – 100 %'),
            OperatingLimitItem(label='Max Coil Working Pressure', range='16 bar'),
        ],
        curves={
            'cap_vs_chws': cap_vs_chws,
            'fan_pwr_vs_airflow': fan_pwr,
            'coil_dp_vs_flow': coil_dp,
            'lat_vs_chws': lat_curve,
        },
        documents=[
            EquipmentDocument(name=f'{model}_CoilSelection.pdf', doc_type='PDF', size='1.31 MB', uploaded_at='2026-01-14'),
        ],
        lifecycle=[
            EquipmentLifecycleEntry(timestamp='2026-01-14T16:00:00Z', actor='HVAC Design Engineer', action=status, note='Terminal coil & EC fan curves loaded.'),
        ],
    )


def build_seed_equipment_catalog() -> list[EquipmentCatalogItem]:
    """Return a comprehensive multi-brand engineering reference catalog."""
    items: list[EquipmentCatalogItem] = [
        # YORK Centrifugal Chillers (matches reference catalog structure)
        _make_chiller(brand='YORK', model='YVWA-1800', series='YVWA', version='Rev. B', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=1800, cop_fl=6.42, cop_iplv=6.86, refrigerant='R-134a', status='Approved'),
        _make_chiller(brand='YORK', model='YVWA-1500', series='YVWA', version='Rev. B', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=1500, cop_fl=6.41, cop_iplv=6.82, refrigerant='R-134a', status='Approved'),
        _make_chiller(brand='YORK', model='YVWA-1200', series='YVWA', version='Rev. B', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=1200, cop_fl=6.38, cop_iplv=6.78, refrigerant='R-134a', status='Approved'),
        _make_chiller(brand='YORK', model='YVWA-1000', series='YVWA', version='Rev. B', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=1000, cop_fl=6.31, cop_iplv=6.72, refrigerant='R-134a', status='Approved'),
        _make_chiller(brand='YORK', model='YVWA-800', series='YVWA', version='Rev. A', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=800, cop_fl=6.26, cop_iplv=6.66, refrigerant='R-134a', status='Approved'),
        _make_chiller(brand='YORK', model='YVWA-600', series='YVWA', version='Rev. A', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=600, cop_fl=6.22, cop_iplv=6.60, refrigerant='R-134a', status='Approved'),
        _make_chiller(brand='YORK', model='YVWA-500', series='YVWA', version='Rev. A', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=500, cop_fl=6.18, cop_iplv=6.55, refrigerant='R-134a', status='Approved'),
        _make_chiller(brand='YORK', model='YVWA-400', series='YVWA', version='Rev. A', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=400, cop_fl=6.12, cop_iplv=6.49, refrigerant='R-134a', status='Approved'),
        # Trane Chillers
        _make_chiller(brand='Trane', model='CVHF-1500', series='CenTraVac', version='Rev. C', sub_type='Water-Cooled', compressor_type='Centrifugal (Multi-Stage)', cap_rt=1500, cop_fl=6.55, cop_iplv=7.10, refrigerant='R-1233zd(E)', status='Approved'),
        _make_chiller(brand='Trane', model='CVHF-1000', series='CenTraVac', version='Rev. B', sub_type='Water-Cooled', compressor_type='Centrifugal (Multi-Stage)', cap_rt=1000, cop_fl=6.48, cop_iplv=6.95, refrigerant='R-1233zd(E)', status='Approved'),
        _make_chiller(brand='Trane', model='ACRF-320', series='Sintesis', version='Rev. A', sub_type='Air-Cooled', compressor_type='Screw (Variable Speed)', cap_rt=320, cop_fl=3.25, cop_iplv=4.85, refrigerant='R-513A', status='Draft', compressors_count=2),
        # Carrier Chillers
        _make_chiller(brand='Carrier', model='19XR-1200', series='Evergreen', version='Rev. B', sub_type='Water-Cooled', compressor_type='Centrifugal (VFD)', cap_rt=1200, cop_fl=6.36, cop_iplv=6.88, refrigerant='R-134a', status='Approved'),
        _make_chiller(brand='Carrier', model='19XRV-800', series='Evergreen', version='Rev. A', sub_type='Water-Cooled', compressor_type='Centrifugal (VFD)', cap_rt=800, cop_fl=6.28, cop_iplv=6.92, refrigerant='R-513A', status='Approved'),
        _make_chiller(brand='Carrier', model='30XA-350', series='AquaForce', version='Rev. A', sub_type='Air-Cooled', compressor_type='Rotary Screw', cap_rt=350, cop_fl=3.18, cop_iplv=4.62, refrigerant='R-134a', status='Inactive', compressors_count=2),
        # Daikin & McQuay Chillers
        _make_chiller(brand='Daikin', model='WSC-600', series='Magnitude', version='Rev. B', sub_type='Water-Cooled', compressor_type='Magnetic Bearing Centrifugal', cap_rt=600, cop_fl=6.45, cop_iplv=7.40, refrigerant='R-134a', status='Approved', compressors_count=2),
        _make_chiller(brand='Daikin', model='EWAD-400TZ', series='TZ Inverter', version='Rev. A', sub_type='Air-Cooled', compressor_type='Inverter Screw', cap_rt=400, cop_fl=3.42, cop_iplv=5.15, refrigerant='R-32', status='Approved', compressors_count=2),
        _make_chiller(brand='McQuay', model='WSC-500', series='WSC', version='Rev. A', sub_type='Water-Cooled', compressor_type='Centrifugal (Single Stage)', cap_rt=500, cop_fl=5.95, cop_iplv=6.40, refrigerant='R-134a', status='Draft'),

        # Pumps & VSD
        _make_pump(brand='Grundfos', model='NK 150-315/305', series='NK', sub_type='CHW VSD', service='chw', starter='VSD', flow_m3h=325, head_m=25, motor_kw=38, pump_eff=0.81, status='Approved'),
        _make_pump(brand='Grundfos', model='NK 200-400/385', series='NK', sub_type='CHW VSD', service='chw', starter='VSD', flow_m3h=550, head_m=32, motor_kw=75, pump_eff=0.84, status='Approved'),
        _make_pump(brand='Grundfos', model='TP 150-360/4', series='TP Inline', sub_type='CHW VSD', service='chw', starter='VSD', flow_m3h=280, head_m=28, motor_kw=37, pump_eff=0.79, status='Approved'),
        _make_pump(brand='Ebara', model='FSA 200x150', series='FSA', sub_type='CW Constant', service='cw', starter='DOL', flow_m3h=360, head_m=21, motor_kw=32, pump_eff=0.78, status='Approved'),
        _make_pump(brand='Ebara', model='FSA 250x200', series='FSA', sub_type='CW VSD', service='cw', starter='VSD', flow_m3h=720, head_m=26, motor_kw=75, pump_eff=0.83, status='Approved'),
        _make_pump(brand='Wilo', model='CronoNorm-NL 150/315', series='NL', sub_type='CHW VSD', service='chw', starter='VSD', flow_m3h=400, head_m=30, motor_kw=45, pump_eff=0.82, status='Approved'),
        _make_pump(brand='KSB', model='Etanorm 150-315', series='Etanorm', sub_type='CW Constant', service='cw', starter='SOFT_STARTER', flow_m3h=380, head_m=24, motor_kw=37, pump_eff=0.80, status='Draft'),
        _make_pump(brand='Danfoss', model='VLT FC-102 45kW', series='HVAC Drive', sub_type='VSD Package', service='chw', starter='VSD', flow_m3h=420, head_m=28, motor_kw=45, pump_eff=0.82, status='Approved'),

        # Cooling Towers
        _make_tower(brand='BAC', model='VTI-720', series='VTI', sub_type='Crossflow', fan_starter='VSD', rejection_kw=3600, fan_kw=26, min_speed_pct=45, status='Approved'),
        _make_tower(brand='BAC', model='FXV-900', series='FXV', sub_type='Counterflow', fan_starter='VSD', rejection_kw=4500, fan_kw=37, min_speed_pct=40, status='Approved'),
        _make_tower(brand='Evapco', model='AT-216-412', series='AT Line', sub_type='Counterflow', fan_starter='VSD', rejection_kw=5200, fan_kw=45, min_speed_pct=40, status='Approved'),
        _make_tower(brand='Marley', model='NC8405', series='NC', sub_type='Crossflow', fan_starter='VSD', rejection_kw=3100, fan_kw=22, min_speed_pct=45, status='Approved'),
        _make_tower(brand='Liang Chi', model='LBC-600', series='LBC', sub_type='Counterflow', fan_starter='DOL', rejection_kw=2600, fan_kw=18.5, min_speed_pct=100, status='Inactive'),
        _make_tower(brand='BAC', model='S3E-1022', series='Series 3000', sub_type='Crossflow', fan_starter='VSD', rejection_kw=4100, fan_kw=30, min_speed_pct=45, status='Draft'),

        # Hydronic Components
        _make_hydronic(brand='Belimo', model='EPIV DN200', series='Energy Valve', sub_type='Control Valve', kvs=400, dp_kpa=35, diameter_mm=200, status='Approved'),
        _make_hydronic(brand='Danfoss', model='AB-QM DN150', series='AB-QM', sub_type='Control Valve', kvs=250, dp_kpa=38, diameter_mm=150, status='Approved'),
        _make_hydronic(brand='Victaulic', model='Series 761 DN200', series='Vic-300', sub_type='Isolation Valve', kvs=1200, dp_kpa=8, diameter_mm=200, status='Approved'),
        _make_hydronic(brand='Spirax Sarco', model='Fig 12 DN200', series='Y-Strainer', sub_type='Strainer', kvs=850, dp_kpa=12, diameter_mm=200, status='Approved'),
        _make_hydronic(brand='Alfa Laval', model='M15-BFM', series='Industrial Line', sub_type='Heat Exchanger', kvs=620, dp_kpa=42, diameter_mm=180, status='Approved'),
        _make_hydronic(brand='Armstrong', model='4300-AS DN250', series='Air Separator', sub_type='Air Separator', kvs=980, dp_kpa=10, diameter_mm=250, status='Draft'),

        # AHU / Coils
        _make_ahu(brand='Trane', model='CLCP-050', series='Climate Changer', sub_type='Modular AHU', cap_tr=140, airflow_cfm=42000, fan_kw=18.5, status='Approved'),
        _make_ahu(brand='Carrier', model='39HQ-22', series='Aero 39HQ', sub_type='Modular AHU', cap_tr=110, airflow_cfm=34000, fan_kw=15.0, status='Approved'),
        _make_ahu(brand='Daikin', model='MDM-080', series='Modular AHU', sub_type='EC Fan AHU', cap_tr=160, airflow_cfm=48000, fan_kw=19.2, status='Approved'),
        _make_ahu(brand='YORK', model='YAH-040', series='Solution', sub_type='Cooling Coil', cap_tr=95, airflow_cfm=28000, fan_kw=11.0, status='Approved'),
        _make_ahu(brand='Sinko', model='FCU-1200', series='Concealed', sub_type='Fan Coil Unit', cap_tr=8.5, airflow_cfm=2400, fan_kw=0.45, status='Approved'),
        _make_ahu(brand='Kruger', model='KAHU-065', series='Cleanroom', sub_type='Modular AHU', cap_tr=130, airflow_cfm=38000, fan_kw=16.5, status='Draft'),
    ]
    return items
