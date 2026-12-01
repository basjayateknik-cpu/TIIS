"""Local SQLite fallback; PostgreSQL via TIIS_DATABASE_URL for Docker usage.
No tenant isolation or user authorization: local development only.
"""
import os, json
from datetime import datetime, timezone
from pathlib import Path
from sqlalchemy import create_engine, MetaData, Table, Column, String, Integer, Text, select, insert, update, delete
from .demo import demo_plant
from .equipment_library import EquipmentCatalogItem, build_seed_equipment_catalog
from .schemas import Plant

DB_FILE=Path(os.getenv('TIIS_DATABASE_PATH',Path(__file__).parents[2]/'tiis_local.db'))
DB_FILE.parent.mkdir(parents=True, exist_ok=True)
URL=os.getenv('TIIS_DATABASE_URL',f'sqlite:///{DB_FILE}')
engine=create_engine(URL, pool_pre_ping=True)
metadata=MetaData()
projects=Table('projects',metadata,
    Column('id',String(200),primary_key=True),
    Column('name',String(250),nullable=False),
    Column('version',Integer,nullable=False),
    Column('payload',Text,nullable=False),
    Column('updated_utc',String(50),nullable=False))
equipment_catalog=Table('equipment_catalog',metadata,
    Column('id',String(200),primary_key=True),
    Column('category',String(40),nullable=False),
    Column('brand',String(120),nullable=False),
    Column('model',String(200),nullable=False),
    Column('status',String(30),nullable=False),
    Column('payload',Text,nullable=False),
    Column('updated_utc',String(50),nullable=False))


def utc_now():return datetime.now(timezone.utc).isoformat()


def init_db():
    metadata.create_all(engine)
    with engine.begin() as conn:
        old=conn.execute(select(projects.c.id).where(projects.c.id=='office-tower-a')).first()
        if old is None:
            p=demo_plant()
            conn.execute(insert(projects).values(id=p.id,name=p.name,version=1,payload=p.model_dump_json(),updated_utc=utc_now()))
        jac_file=Path(__file__).parents[2]/'samples'/'jac_annex_tower.json'
        if jac_file.exists():
            jac_old=conn.execute(select(projects.c.id).where(projects.c.id=='jac-annex-tower')).first()
            if jac_old is None:
                jac_raw=json.loads(jac_file.read_text(encoding='utf-8'))
                jac_plant=Plant(**jac_raw['plant'])
                conn.execute(insert(projects).values(id=jac_plant.id,name=jac_plant.name,version=1,payload=jac_plant.model_dump_json(),updated_utc=utc_now()))
        existing_eq=conn.execute(select(equipment_catalog.c.id)).first()
        if existing_eq is None:
            for item in build_seed_equipment_catalog():
                conn.execute(insert(equipment_catalog).values(
                    id=item.id,
                    category=item.category,
                    brand=item.brand,
                    model=item.model,
                    status=item.status,
                    payload=item.model_dump_json(),
                    updated_utc=item.updated_utc,
                ))


def list_projects():
    with engine.connect() as conn:
        rows=conn.execute(select(projects.c.id,projects.c.name,projects.c.version,projects.c.updated_utc).order_by(projects.c.updated_utc.desc()))
        return [dict(r._mapping) for r in rows]


def get_project(pid):
    with engine.connect() as conn:
        row=conn.execute(select(projects).where(projects.c.id==pid)).first()
        if not row:return None
        r=row._mapping
    return {'id':r['id'],'name':r['name'],'version':r['version'], 'plant':json.loads(r['payload']), 'updated_utc':r['updated_utc']}


def save_project(plant,expected_version=None):
    with engine.begin() as conn:
        row=conn.execute(select(projects.c.version).where(projects.c.id==plant.id)).first()
        ver=row[0] if row else 0
        if expected_version is not None and ver!=expected_version:return None
        if row:
            # Optimistic check prevents lost updates when a version is submitted.
            changed=conn.execute(update(projects).where(projects.c.id==plant.id).where(projects.c.version==ver)
                  .values(name=plant.name,version=ver+1,payload=plant.model_dump_json(),updated_utc=utc_now()))
            if changed.rowcount!=1:return None
        else:
            conn.execute(insert(projects).values(id=plant.id,name=plant.name,version=1,payload=plant.model_dump_json(),updated_utc=utc_now()))
    return {'id':plant.id,'version':ver+1}


def list_equipment_catalog():
    with engine.connect() as conn:
        rows=conn.execute(select(equipment_catalog.c.payload).order_by(equipment_catalog.c.category,equipment_catalog.c.brand,equipment_catalog.c.model))
        return [json.loads(r[0]) for r in rows]


def get_equipment_item(item_id: str):
    with engine.connect() as conn:
        row=conn.execute(select(equipment_catalog.c.payload).where(equipment_catalog.c.id==item_id)).first()
        return json.loads(row[0]) if row else None


def save_equipment_item(item: EquipmentCatalogItem):
    item.updated_utc=utc_now()
    payload=item.model_dump_json()
    with engine.begin() as conn:
        existing=conn.execute(select(equipment_catalog.c.id).where(equipment_catalog.c.id==item.id)).first()
        if existing:
            conn.execute(update(equipment_catalog).where(equipment_catalog.c.id==item.id).values(
                category=item.category,
                brand=item.brand,
                model=item.model,
                status=item.status,
                payload=payload,
                updated_utc=item.updated_utc,
            ))
        else:
            conn.execute(insert(equipment_catalog).values(
                id=item.id,
                category=item.category,
                brand=item.brand,
                model=item.model,
                status=item.status,
                payload=payload,
                updated_utc=item.updated_utc,
            ))
    return item.model_dump()


def delete_equipment_item(item_id: str) -> bool:
    with engine.begin() as conn:
        res=conn.execute(delete(equipment_catalog).where(equipment_catalog.c.id==item_id))
        return res.rowcount>0
