"""TIIS REST API for local MVP. NOT publicly deployable without authentication."""
import csv, io, os
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, UploadFile, File, Query, Body
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel
from datetime import datetime, timezone
from .schemas import SimulationInput, Plant, Scenario, CurvePoint, ChillerCurvePoint
from .equipment_library import EquipmentCatalogItem, EquipmentLifecycleEntry, EquipmentStatus
from .demo import demo_plant, demo_scenario
from .engine import simulate
from .hydronic import compute_hydronics
from .analysis import describe
from .ai_service import analyze_simulation
from .report import pdf_report, csv_report
from . import storage

@asynccontextmanager
async def lifespan(app):
    storage.init_db()
    yield

app=FastAPI(title='TIIS Chiller Plant Simulation API',version='0.1.0',lifespan=lifespan)
origins=os.getenv('TIIS_ALLOWED_ORIGINS','http://localhost:3000,http://127.0.0.1:3000').split(',')
app.add_middleware(CORSMiddleware,allow_origins=origins,allow_methods=['GET','POST','PUT','DELETE'],allow_headers=['Content-Type','Authorization'])

@app.get('/api/health')
def health():return {'status':'ok','version':'0.1.0','engineering_status':'demonstration model'}

@app.get('/api/demo')
def demo():return {'plant':demo_plant().model_dump(),'scenario':demo_scenario().model_dump()}

@app.get('/api/capabilities')
def capabilities():
    return {'implemented':['Steady-state chiller staging','Per-chiller PLR caps','CHWS reset search',
        'VSD and fixed speed pumping estimates','Pump H-Q curve CSV import','Cooling tower VSD/fixed staging',
        'Darcy-Weisbach branch calculation','Scenario comparison','24h load profile','PDF/CSV exports',
        'Rule-based simulation interpretation'],
        'not_yet_validated':['Manufacturer performance maps','General nodal hydraulic network','3-way/PICV exact dynamic response',
            'Thermal transients','Live BAS/MQTT','Cloud multi-tenant security','Generative AI API'],
        'deploy':'Local/dev only; no authentication implemented'}

@app.get('/api/projects')
def projects():return storage.list_projects()

@app.get('/api/projects/{project_id}')
def project(project_id:str):
    p=storage.get_project(project_id)
    if not p:raise HTTPException(404,'Project not found')
    return p

@app.put('/api/projects')
def project_save(plant:Plant,expected_version:int|None=Query(None)):
    res=storage.save_project(plant,expected_version)
    if res is None:raise HTTPException(409,'Project version conflict. Reload latest version.')
    return res

@app.post('/api/hydronic/calculate')
def hydronic_calculate(data:SimulationInput):
    return compute_hydronics(data.plant,data.scenario.cooling_load_tr,data.scenario.min_dp_kpa)

@app.post('/api/simulate')
def simulation(data:SimulationInput):
    if len(data.plant.chillers)>12 or len(data.plant.pumps)>16 or len(data.plant.branches)>100:
        raise HTTPException(400,'Model exceeds MVP limit (12 chillers, 16 pumps, 100 branches)')
    if data.scenario.optimize and len(data.plant.chillers)>6:
        raise HTTPException(400,'Optimization MVP supports up to 6 chillers')
    return simulate(data.plant,data.scenario)

@app.post('/api/optimize')
def optimize(data:SimulationInput):
    data.scenario.optimize=True
    return simulation(data)

@app.post('/api/analyze')
async def analyze(result:dict=Body(...)):
    return await analyze_simulation(result)

@app.post('/api/reports/pdf')
def report_pdf(body:dict=Body(...)):
    result=body['result'] if 'result' in body and isinstance(body['result'],dict) else body
    baseline=body.get('baseline')
    payload=pdf_report(result,describe(result),baseline=baseline)
    return Response(payload,media_type='application/pdf',headers={'Content-Disposition':'attachment; filename="TIIS_Simulation_Report.pdf"'})

@app.post('/api/reports/csv')
def report_csv(result:dict=Body(...)):
    return Response(csv_report(result),media_type='text/csv',headers={'Content-Disposition':'attachment; filename="TIIS_Simulation_Results.csv"'})

@app.post('/api/equipment/pump-curve-csv')
async def pump_curve_csv(file:UploadFile=File(...)):
    if not (file.filename or '').lower().endswith('.csv'):
        raise HTTPException(400,'Only CSV is supported in the validated importer; PDF/JPG digitization is future work.')
    data=await file.read(1_000_001)
    if len(data)>1_000_000:raise HTTPException(413,'Maximum 1 MB')
    try:
        rows=list(csv.DictReader(io.StringIO(data.decode('utf-8-sig'))))
        if not 2<=len(rows)<=1000:raise ValueError('2-1000 points required')
        points=[CurvePoint(flow_m3h=float(r['flow_m3h']),head_m=float(r['head_m']),efficiency_pct=float(r['efficiency_pct'])).model_dump() for r in rows]
        if len({x['flow_m3h'] for x in points})<2:raise ValueError('Flow points must differ')
    except (ValueError,TypeError,KeyError,UnicodeError) as ex:
        raise HTTPException(422,f'Invalid CSV. Columns: flow_m3h,head_m,efficiency_pct. {ex}') from ex
    return {'filename':file.filename,'points':sorted(points,key=lambda x:x['flow_m3h'])}


@app.post('/api/equipment/chiller-curve-csv')
async def chiller_curve_csv(file:UploadFile=File(...)):
    if not (file.filename or '').lower().endswith('.csv'):
        raise HTTPException(400,'Only CSV is supported for chiller part-load curve import.')
    data=await file.read(1_000_001)
    if len(data)>1_000_000:raise HTTPException(413,'Maximum 1 MB')
    try:
        rows=list(csv.DictReader(io.StringIO(data.decode('utf-8-sig'))))
        if not 2<=len(rows)<=200:raise ValueError('2-200 points required')
        points=[]
        for r in rows:
            norm={k.strip().lower():(v.strip() if v is not None else '') for k,v in r.items() if k}
            lp=float(norm['load_pct'])
            if lp<=1.5: lp*=100.0
            kw=float(norm['kw']) if norm.get('kw') else None
            kw_tr=float(norm['kw_per_tr']) if norm.get('kw_per_tr') else None
            points.append(ChillerCurvePoint(load_pct=lp,kw=kw,kw_per_tr=kw_tr).model_dump())
        if len({x['load_pct'] for x in points})<2:raise ValueError('Load percentage points must differ')
    except (ValueError,TypeError,KeyError,UnicodeError) as ex:
        raise HTTPException(422,f'Invalid CSV. Columns: load_pct,kw or load_pct,kw_per_tr. {ex}') from ex
    return {'filename':file.filename,'points':sorted(points,key=lambda x:x['load_pct'])}


class EquipmentStatusPatch(BaseModel):
    status: EquipmentStatus
    note: str = ''


@app.get('/api/equipment/catalog')
def equipment_catalog_list():
    return storage.list_equipment_catalog()


@app.post('/api/equipment/catalog')
def equipment_catalog_create(item: EquipmentCatalogItem):
    if storage.get_equipment_item(item.id):
        raise HTTPException(409, f'Equipment ID "{item.id}" already exists')
    return storage.save_equipment_item(item)


@app.put('/api/equipment/catalog/{item_id}')
def equipment_catalog_update(item_id: str, item: EquipmentCatalogItem):
    if item.id != item_id:
        item.id = item_id
    return storage.save_equipment_item(item)


@app.delete('/api/equipment/catalog/{item_id}')
def equipment_catalog_delete(item_id: str):
    if not storage.delete_equipment_item(item_id):
        raise HTTPException(404, 'Equipment model not found')
    return {'deleted': item_id}


@app.post('/api/equipment/catalog/{item_id}/duplicate')
def equipment_catalog_duplicate(item_id: str):
    raw = storage.get_equipment_item(item_id)
    if not raw:
        raise HTTPException(404, 'Equipment model not found')
    item = EquipmentCatalogItem(**raw)
    suffix = int(datetime.now(timezone.utc).timestamp()) % 10000
    item.id = f'{item.id}-copy-{suffix}'
    item.model = f'{item.model} (Copy)'
    item.status = 'Draft'
    item.lifecycle.append(EquipmentLifecycleEntry(
        timestamp=datetime.now(timezone.utc).isoformat(),
        actor='Engineer',
        action='Duplicated',
        note=f'Cloned from {item_id}',
    ))
    return storage.save_equipment_item(item)


@app.post('/api/equipment/catalog/{item_id}/status')
def equipment_catalog_status(item_id: str, patch: EquipmentStatusPatch):
    raw = storage.get_equipment_item(item_id)
    if not raw:
        raise HTTPException(404, 'Equipment model not found')
    item = EquipmentCatalogItem(**raw)
    item.status = patch.status
    item.lifecycle.append(EquipmentLifecycleEntry(
        timestamp=datetime.now(timezone.utc).isoformat(),
        actor='Engineer',
        action=patch.status,
        note=patch.note or f'Status updated to {patch.status}',
    ))
    return storage.save_equipment_item(item)
