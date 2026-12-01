import io
from fastapi.testclient import TestClient
from tiis.api import app


def test_endpoint_pipeline():
  with TestClient(app) as client:
    d=client.get('/api/demo');assert d.status_code==200
    data=d.json();r=client.post('/api/simulate',json=data)
    assert r.status_code==200 and r.json()['feasible']
    an=client.post('/api/analyze',json=r.json());assert an.status_code==200
    assert an.json()['findings']
    pdf=client.post('/api/reports/pdf',json=r.json());assert pdf.status_code==200
    assert pdf.content.startswith(b'%PDF-')
    opt_data={'plant':data['plant'],'scenario':{**data['scenario'],'optimize':True}}
    opt_r=client.post('/api/optimize',json=opt_data)
    assert opt_r.status_code==200 and opt_r.json()['feasible']
    pdf_comp=client.post('/api/reports/pdf',json={'result':opt_r.json(),'baseline':r.json()})
    assert pdf_comp.status_code==200 and pdf_comp.content.startswith(b'%PDF-')
    csv=client.post('/api/reports/csv',json=r.json());assert csv.status_code==200
    assert b'load_tr' in csv.content


def test_curve_import():
  with TestClient(app) as client:
    rows=b'flow_m3h,head_m,efficiency_pct\n0,30,50\n200,25,75\n350,18,66\n'
    r=client.post('/api/equipment/pump-curve-csv',files={'file':('pump.csv',io.BytesIO(rows),'text/csv')})
    assert r.status_code==200 and len(r.json()['points'])==3
    bad=client.post('/api/equipment/pump-curve-csv',files={'file':('pump.exe',io.BytesIO(rows),'text/plain')})
    assert bad.status_code==400
    ch_rows=b'load_pct,kw\n30,120\n70,210\n100,310\n'
    cr=client.post('/api/equipment/chiller-curve-csv',files={'file':('chiller.csv',io.BytesIO(ch_rows),'text/csv')})
    assert cr.status_code==200 and len(cr.json()['points'])==3


def test_equipment_catalog_crud():
  with TestClient(app) as client:
    res = client.get('/api/equipment/catalog')
    assert res.status_code == 200
    items = res.json()
    assert len(items) >= 30
    first_id = items[0]['id']

    dup = client.post(f'/api/equipment/catalog/{first_id}/duplicate')
    assert dup.status_code == 200
    copy_item = dup.json()
    assert copy_item['status'] == 'Draft'

    st = client.post(f"/api/equipment/catalog/{copy_item['id']}/status", json={'status': 'Approved', 'note': 'Verified'})
    assert st.status_code == 200
    assert st.json()['status'] == 'Approved'

    deleted = client.delete(f"/api/equipment/catalog/{copy_item['id']}")
    assert deleted.status_code == 200
