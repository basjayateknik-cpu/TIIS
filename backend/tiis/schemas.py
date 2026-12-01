"""TIIS engineering input models. All engineering inputs carry explicit units."""
from typing import Literal
from pydantic import BaseModel, Field, model_validator


class CurvePoint(BaseModel):
    flow_m3h: float = Field(ge=0)
    head_m: float = Field(ge=0)
    efficiency_pct: float = Field(gt=0, le=100)


class ChillerCurvePoint(BaseModel):
    load_pct: float = Field(gt=0, le=120)
    kw: float | None = Field(default=None, ge=0)
    kw_per_tr: float | None = Field(default=None, gt=0)

    @model_validator(mode='after')
    def check_power_metric(self):
        if self.kw is None and self.kw_per_tr is None:
            raise ValueError('Chiller curve point requires kw or kw_per_tr')
        return self


class Chiller(BaseModel):
    id: str
    name: str
    capacity_tr: float = Field(gt=0, le=20000)
    nominal_kw_per_tr: float = Field(gt=0.1, le=3)
    min_plr: float = Field(default=0.20, ge=0, le=1)
    max_plr: float = Field(default=1.0, gt=0, le=1.2)
    max_load_limit_pct: float = Field(default=100, gt=0, le=120)
    status: Literal['auto', 'force_on', 'force_off'] = 'auto'
    evap_min_flow_m3h: float = Field(default=90, ge=0)
    evap_max_flow_m3h: float = Field(default=380, gt=0)
    cond_flow_m3h: float = Field(default=350, gt=0)
    rated_chws_c: float = 6.5
    rated_cwe_c: float = 30.0
    min_chws_c: float = 4.5
    max_chws_c: float = 11.0
    part_load_curve: list[ChillerCurvePoint] = Field(default_factory=list)

    @model_validator(mode='after')
    def validate_limits(self):
        if self.min_plr > min(self.max_plr, self.max_load_limit_pct / 100):
            raise ValueError(f'{self.id}: minimum PLR exceeds maximum PLR/load limit')
        if self.evap_min_flow_m3h > self.evap_max_flow_m3h:
            raise ValueError(f'{self.id}: min flow exceeds max flow')
        return self


class Pump(BaseModel):
    id: str
    service: Literal['chw', 'cw']
    starter: Literal['VSD', 'DOL', 'STAR_DELTA', 'SOFT_STARTER'] = 'VSD'
    rated_flow_m3h: float = Field(gt=0)
    rated_head_m: float = Field(gt=0)
    rated_motor_kw: float = Field(gt=0)
    pump_efficiency: float = Field(default=0.76, gt=0, le=1)
    motor_efficiency: float = Field(default=0.93, gt=0, le=1)
    vsd_efficiency: float = Field(default=0.97, gt=0, le=1)
    min_hz: float = Field(default=30, ge=1, le=60)
    max_hz: float = Field(default=50, ge=1, le=60)
    curve: list[CurvePoint] = Field(default_factory=list)


class CoolingTower(BaseModel):
    id: str
    fan_starter: Literal['VSD', 'DOL', 'STAR_DELTA', 'SOFT_STARTER'] = 'VSD'
    rated_rejection_kw: float = Field(gt=0)
    fan_kw: float = Field(gt=0)
    min_fan_speed_pct: float = Field(default=45, ge=10, le=100)


class HydronicBranch(BaseModel):
    id: str
    length_m: float = Field(ge=0, le=100000)
    diameter_mm: float = Field(gt=0)
    roughness_mm: float = Field(default=0.045, ge=0)
    minor_k: float = Field(default=5.0, ge=0)
    equipment_dp_kpa: float = Field(default=25, ge=0)
    load_share_pct: float = Field(default=100, ge=0, le=100)
    valve_kvs: float | None = Field(default=None, gt=0)


class Plant(BaseModel):
    id: str = 'office-tower-a'
    name: str = 'Office Tower A'
    chillers: list[Chiller] = Field(min_length=1)
    pumps: list[Pump] = Field(min_length=1)
    towers: list[CoolingTower] = Field(min_length=1)
    branches: list[HydronicBranch] = Field(min_length=1)
    design_load_tr: float = Field(gt=0)
    design_delta_t_c: float = Field(default=5.5, gt=0)
    wet_bulb_c: float = Field(default=26.0, ge=5, le=40)
    tariff_idr_kwh: float = Field(default=1550, ge=0)
    tariff_wbp_idr_kwh: float | None = Field(default=None, ge=0)
    tariff_lwbp_idr_kwh: float | None = Field(default=None, ge=0)
    max_terminal_chws_c: float = Field(default=8.0, ge=3, le=15)
    cw_design_head_m: float | None = Field(default=None, gt=0)


class Scenario(BaseModel):
    name: str = 'S1 – Baseline'
    cooling_load_tr: float = Field(default=900, ge=0)
    chws_setpoint_c: float = Field(default=6.5, ge=3, le=15)
    chws_min_c: float = Field(default=6, ge=3, le=15)
    chws_max_c: float = Field(default=9, ge=3, le=15)
    min_dp_kpa: float = Field(default=75, gt=0)
    chw_pump_mode: Literal['auto', 'fixed'] = 'auto'
    cw_pump_mode: Literal['auto', 'fixed'] = 'auto'
    tower_mode: Literal['auto', 'fixed'] = 'auto'
    tower_fixed_fan_pct: float = Field(default=100, ge=0, le=100)
    force_chillers: dict[str, Literal['auto', 'on', 'off']] = Field(default_factory=dict)
    max_plr_pct: dict[str, float] = Field(default_factory=dict)
    profile_tr: list[float] = Field(default_factory=list)
    interval_hours: float = Field(default=1.0, gt=0, le=24)
    start_hour: int = Field(default=0, ge=0, le=23)
    optimize: bool = False

    @model_validator(mode='after')
    def validate_temp(self):
        if self.chws_min_c > self.chws_max_c:
            raise ValueError('Minimum CHWS setpoint cannot exceed maximum')
        if len(self.profile_tr) > 672:
            raise ValueError('Maximum 672 time steps per request')
        if any(x < 0 for x in self.profile_tr):
            raise ValueError('Cooling load profile must be nonnegative')
        return self


class SimulationInput(BaseModel):
    plant: Plant
    scenario: Scenario
