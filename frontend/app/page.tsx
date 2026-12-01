'use client';
import {useEffect,useMemo,useState} from 'react';
import Image from 'next/image';
import {
 Activity, AlertTriangle, ArrowRight, BarChart3, BookOpen, BrainCircuit, CheckCircle2,
 ChevronDown, ClipboardCheck, CloudDownload, Database, Download, Droplets, FileBarChart,
 FileText, FolderOpen, Gauge, GitBranch, Home, Info, Layers3, LayoutDashboard, LoaderCircle,
 Network, Play, Plus, RefreshCw, Save, Settings, ShieldCheck, SlidersHorizontal, Snowflake,
 Target, Thermometer, Trash2, Upload, Wrench, X, Zap
} from 'lucide-react';
import {Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {api,downloadReport} from './api';
import {EquipmentDatabase} from './components/EquipmentDatabase';
import {OperatingOverview} from './components/OperatingOverview';
import {PlantBuilder} from './components/PlantBuilder';
import type {Analysis,Branch,Chiller,Plant,Point,Pump,Result,Scenario,Tower} from './types';

type Page='Dashboard'|'Project List'|'Project Settings'|'Plant Schematic'|'Equipment Database'|'Hydronic Network'|'Control & Sequencing'|'Load Profile'|'Scenario & Optimization'|'Run Simulation'|'Simulation Results'|'Scenario Comparison'|'Reports'|'AI Analysis'|'Units & Standards'|'Data Import / Export'|'Settings';
const primaryNav:{label:string;page:Page;icon:React.ElementType;match:Page[]}[]=[
 {label:'Dashboard',page:'Dashboard',icon:Home,match:['Dashboard']},
 {label:'Plant Builder',page:'Plant Schematic',icon:Layers3,match:['Plant Schematic']},
 {label:'Equipment Database',page:'Equipment Database',icon:Database,match:['Equipment Database']},
 {label:'Hydronic Network',page:'Hydronic Network',icon:Network,match:['Hydronic Network']},
 {label:'Load Profile',page:'Load Profile',icon:BarChart3,match:['Load Profile']},
 {label:'Run Simulation',page:'Run Simulation',icon:Play,match:['Run Simulation','Simulation Results']},
 {label:'Optimization',page:'Scenario & Optimization',icon:Target,match:['Scenario & Optimization','Control & Sequencing','Scenario Comparison']},
 {label:'Reports',page:'Reports',icon:FileText,match:['Reports']},
 {label:'Settings',page:'Settings',icon:Settings,match:['Settings','Project List','Project Settings','AI Analysis','Units & Standards','Data Import / Export']},
];
const fmt=(n:number|undefined|null,digits=1)=>n===undefined||n===null?'—':n.toLocaleString('id-ID',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const clon=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
const preProfile=[340,310,290,285,280,300,350,420,590,710,820,980,1100,1160,1180,1160,1100,1020,920,800,710,580,470,390];
const COLORS=['#1267e9','#18af9d','#fd962e','#7861df'];
const tooltipStyle={borderRadius:10,border:'1px solid #dce5f0',boxShadow:'0 8px 24px rgba(16,35,63,0.12)',fontSize:12,background:'#fff'};
const navTabs=['Overview','Plant Performance','Scenario Comparison','Optimization Result','Operating Strategy','Reports'];

function HeaderTitle({title,subtitle,children}:{title:string;subtitle?:string;children?:React.ReactNode}){
 return <div className="heading"><div><h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div><div className="headingActions">{children}</div></div>;
}
function Panel({title,icon:Icon,children,action,className=''}:{title:string;icon?:React.ElementType;children:React.ReactNode;action?:React.ReactNode;className?:string}){
 return <section className={`panel ${className}`}><div className="panelHead">{Icon&&<Icon size={17} color="#1470e9"/>}<h3>{title}</h3><span className="push"/>{action}</div><div className="panelBody">{children}</div></section>;
}
function Field({label,children}:{label:string;children:React.ReactNode}){
 return <label className="field"><span>{label}</span>{children}</label>;
}
function NumberField({label,value,onChange,step=1,min,max}:{label:string;value:number;onChange:(v:number)=>void;step?:number;min?:number;max?:number}){
 return <Field label={label}><input type="number" value={value} step={step} min={min} max={max} onChange={e=>onChange(Number(e.target.value))}/></Field>;
}
function Status({good,text}:{good:boolean;text?:string}){return <span className={`status ${good?'good':'bad'}`}>{good?<CheckCircle2 size={13}/>:<AlertTriangle size={13}/>} {text||(good?'Valid':'Infeasible')}</span>}
function Metric({icon:Icon,label,value,unit,tone='blue',sub}:{icon:React.ElementType;label:string;value:string;unit?:string;tone?:string;sub?:string}){
 return <div className={`metric ${tone}`}><div className="metricIcon"><Icon size={24}/></div><div><small>{label}</small><strong>{value}{unit&&<span> {unit}</span>}</strong>{sub&&<em>{sub}</em>}</div></div>;
}

export default function TIISApp(){
 const [page,setPage]=useState<Page>('Dashboard');
 const [open,setOpen]=useState<Record<string,boolean>>({'Project':true,'Plant Model':true,'Simulation':true,'Results & Reports':true,'Tools':true,'Settings':false});
 const [plant,setPlant]=useState<Plant|null>(null);
 const [sc,setSc]=useState<Scenario|null>(null);
 const [result,setResult]=useState<Result|null>(null);
 const [baseline,setBaseline]=useState<Result|null>(null);
 const [baselineSc,setBaselineSc]=useState<Scenario|null>(null);
 const [analysis,setAnalysis]=useState<Analysis|null>(null);
 const [isBusy,setBusy]=useState(false);
 const [dirty,setDirty]=useState(false);
 const [message,setMessage]=useState('');
 const [tab,setTab]=useState('Overview');
 const [version,setVersion]=useState<number|undefined>(undefined);
 const [projectList,setProjectList]=useState<Array<{id:string;name:string;version:number;updated_utc:string}>>([]);
 const [snapshots,setSnapshots]=useState<Array<{label:string;scenario:Scenario}>>([]);
 const [showNewProject,setShowNewProject]=useState(false);
 const [newProjForm,setNewProjForm]=useState({name:'',template:'clone',design_load_tr:1500,wet_bulb_c:26.0,design_delta_t_c:5.5,tariff_idr_kwh:1550});
 const first=result?.points?.[0];
 useEffect(()=>{(async()=>{try{const demo=await api<{plant:Plant;scenario:Scenario}>('/api/demo');setPlant(demo.plant);setSc(demo.scenario);setBaselineSc(demo.scenario);api<Array<{id:string;name:string;version:number;updated_utc:string}>>('/api/projects').then(setProjectList).catch(()=>{});const old=localStorage.getItem('tiis_scenarios');if(old)setSnapshots(JSON.parse(old));const r=await api<Result>('/api/simulate',{plant:demo.plant,scenario:demo.scenario});setResult(r);setBaseline(r);setAnalysis(await api<Analysis>('/api/analyze',r));}catch(e){setMessage(`Backend belum terhubung: ${String(e)}. Pastikan backend FastAPI berjalan.`)}})()},[]);
 const patchSc=(p:Partial<Scenario>)=>{setDirty(true);setSc(s=>s?{...s,...p}:s)};
 const patchPlant=(p:Partial<Plant>)=>{setDirty(true);setPlant(v=>v?{...v,...p}:v)};
 const updateChiller=(idx:number, p:Partial<Chiller>)=>{setDirty(true);setPlant(v=>v?{...v,chillers:v.chillers.map((c,i)=>i===idx?{...c,...p}:c)}:v)};
 const updatePump=(idx:number,p:Partial<Pump>)=>{setDirty(true);setPlant(v=>v?{...v,pumps:v.pumps.map((x,i)=>i===idx?{...x,...p}:x)}:v)};
 const updateTower=(idx:number,p:Partial<Tower>)=>{setDirty(true);setPlant(v=>v?{...v,towers:v.towers.map((x,i)=>i===idx?{...x,...p}:x)}:v)};
 const updateBranch=(idx:number,p:Partial<Branch>)=>{setDirty(true);setPlant(v=>v?{...v,branches:v.branches.map((x,i)=>i===idx?{...x,...p}:x)}:v)};
 async function run(optimize?:boolean){if(!plant||!sc)return;setBusy(true);setMessage('');try{
    const request={...sc,optimize:optimize===undefined?sc.optimize:optimize};
    const r=await api<Result>(request.optimize?'/api/optimize':'/api/simulate',{plant,scenario:request});
    const baseSource=baselineSc||request;
    const bSc:Scenario={...baseSource,cooling_load_tr:request.cooling_load_tr,profile_tr:request.profile_tr,interval_hours:request.interval_hours};
    const baseResult=await api<Result>(bSc.optimize?'/api/optimize':'/api/simulate',{plant,scenario:bSc});
    setBaseline(baseResult);setResult(r);setAnalysis(await api<Analysis>('/api/analyze',r));setSc(request);setDirty(false);setPage('Dashboard');
    setMessage(r.feasible?'Simulasi selesai. Hasil menggunakan performance curve demonstrasi.':`Tidak layak: ${r.violations.map(x=>x.reason).join('; ')}`);
 }catch(e){setMessage(String(e))}finally{setBusy(false)}}
 async function recalcBaseline(nextBase:Scenario){if(!plant||!sc)return;setBusy(true);try{
    const aligned:Scenario={...nextBase,cooling_load_tr:sc.cooling_load_tr,profile_tr:sc.profile_tr,interval_hours:sc.interval_hours};
    setBaselineSc(nextBase);
    const baseResult=await api<Result>(aligned.optimize?'/api/optimize':'/api/simulate',{plant,scenario:aligned});
    setBaseline(baseResult);
    setMessage(`Baseline "${nextBase.name}" diperbarui & disimulasikan.`);
 }catch(e){setMessage(String(e))}finally{setBusy(false)}}
 async function save(){if(!plant)return;try{const r=await api<{version:number}>('/api/projects'+(version?'?expected_version='+version:''),plant,'PUT');setVersion(r.version);api<Array<{id:string;name:string;version:number;updated_utc:string}>>('/api/projects').then(setProjectList).catch(()=>{});setMessage(`Plant tersimpan sebagai versi ${r.version}.`)}catch(e){setMessage(String(e))}}
 async function loadProjectById(pid:string){setBusy(true);try{
    const res=await api<{id:string;version:number;plant:Plant}>(`/api/projects/${encodeURIComponent(pid)}`);
    const nextPlant=res.plant;
    const nextSc:Scenario={...(sc||baselineSc!),cooling_load_tr:Math.round(nextPlant.design_load_tr*0.7),chws_setpoint_c:Math.min(nextPlant.max_terminal_chws_c,nextPlant.chillers[0]?.rated_chws_c||6.5),chws_max_c:nextPlant.max_terminal_chws_c,force_chillers:{},max_plr_pct:{},profile_tr:[]};
    setPlant(nextPlant);setVersion(res.version);setSc(nextSc);setBaselineSc(nextSc);setDirty(false);
    const sim=await api<Result>('/api/simulate',{plant:nextPlant,scenario:nextSc});
    setResult(sim);setBaseline(sim);setAnalysis(await api<Analysis>('/api/analyze',sim));
    setPage('Dashboard');setMessage(`Proyek "${nextPlant.name}" dimuat (v${res.version}).`);
 }catch(e){setMessage(String(e))}finally{setBusy(false)}}
 async function createNewProject(e:React.FormEvent){
    e.preventDefault();
    if(!plant||!sc||!newProjForm.name.trim())return;
    setBusy(true);
    try{
      const slug=newProjForm.name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'project';
      const id=`${slug}-${Date.now()%10000}`;
      const base=clon(plant);
      const targetLoad=Math.max(100,Number(newProjForm.design_load_tr)||plant.design_load_tr);
      const count=newProjForm.template==='datacenter'?4:3;
      const capPerChiller=Math.round(targetLoad/count);
      const nextPlant:Plant={
        ...base,
        id,
        name:newProjForm.name.trim(),
        design_load_tr:targetLoad,
        wet_bulb_c:Number(newProjForm.wet_bulb_c)||26.0,
        design_delta_t_c:Number(newProjForm.design_delta_t_c)||5.5,
        tariff_idr_kwh:Number(newProjForm.tariff_idr_kwh)||1550,
        chillers:newProjForm.template==='clone'?base.chillers:Array.from({length:count},(_,i)=>({
          ...clon(base.chillers[0]),
          id:`CH-${String(i+1).padStart(2,'0')}`,
          name:`Water Cooled Chiller ${i+1}`,
          capacity_tr:capPerChiller,
        })),
      };
      const saved=await api<{id:string;version:number}>('/api/projects',nextPlant,'PUT');
      const list=await api<Array<{id:string;name:string;version:number;updated_utc:string}>>('/api/projects');
      setProjectList(list);
      const nextSc:Scenario={...sc,name:'S1 · Existing operation',cooling_load_tr:Math.round(targetLoad*0.7),profile_tr:[]};
      setPlant(nextPlant);setVersion(saved.version);setSc(nextSc);setBaselineSc(nextSc);setDirty(false);
      const sim=await api<Result>('/api/simulate',{plant:nextPlant,scenario:nextSc});
      setResult(sim);setBaseline(sim);setAnalysis(await api<Analysis>('/api/analyze',sim));
      setShowNewProject(false);
      setNewProjForm({name:'',template:'clone',design_load_tr:1500,wet_bulb_c:26.0,design_delta_t_c:5.5,tariff_idr_kwh:1550});
      setMessage(`Proyek baru "${nextPlant.name}" dibuat dan tersimpan ke database (v${saved.version}).`);
    }catch(err){setMessage(String(err))}finally{setBusy(false)}
 }
 function saveSnapshot(){if(!sc)return;const next=[...snapshots,{label:sc.name,scenario:clon(sc)}];setSnapshots(next);localStorage.setItem('tiis_scenarios',JSON.stringify(next));setMessage(`Scenario "${sc.name}" tersimpan pada browser.`)}
 function exportProject(){if(!plant||!sc)return;const blob=new Blob([JSON.stringify({plant,scenario:sc},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='TIIS_Project.json';a.click();URL.revokeObjectURL(url)}
 async function importProject(file:File){try{const obj=JSON.parse(await file.text());const nextPlant:Plant=obj.plant?.chillers?obj.plant:(obj.chillers?obj:null);if(!nextPlant)throw Error('Invalid TIIS project JSON');const nextSc:Scenario=obj.scenario||sc!;const saved=await api<{id:string;version:number}>('/api/projects',nextPlant,'PUT');const list=await api<Array<{id:string;name:string;version:number;updated_utc:string}>>('/api/projects');setProjectList(list);setPlant(nextPlant);setVersion(saved.version);setSc(nextSc);setBaselineSc(nextSc);setDirty(false);const sim=await api<Result>('/api/simulate',{plant:nextPlant,scenario:nextSc});setResult(sim);setBaseline(sim);setAnalysis(await api<Analysis>('/api/analyze',sim));setShowNewProject(false);setMessage(`Proyek "${nextPlant.name}" diimpor & tersimpan ke database (v${saved.version}).`)}catch(e){setMessage(String(e))}}
 const currentResult=!dirty&&first?.feasible?first:undefined;
 const breakdown=currentResult?.breakdown_kw||{chillers:0,chw_pumps:0,cw_pumps:0,cooling_towers:0};
 const pieData=[{name:'Chiller',value:breakdown.chillers},{name:'CHW Pump',value:breakdown.chw_pumps},{name:'CW Pump',value:breakdown.cw_pumps},{name:'Cooling Tower',value:breakdown.cooling_towers}];
  const chartPoints=useMemo(()=>{if(!plant||!sc)return[];if(result?.points?.length&&result.points.length>1)return result.points.map((p,i)=>({x:String(i+1),kw:p.total_kw||0,eff:p.kw_per_tr||0,baseEff:baseline?.points[i]?.kw_per_tr||0,load:p.load_tr}));const bEff=baseline?.points[0]?.kw_per_tr||0.74;const oEff=currentResult?.kw_per_tr||0.62;return [20,40,60,80,100].map(x=>({x:`${x}%`,kw:((currentResult?.total_kw||650)*(x/60)**.78),eff:Number((oEff*(1+(.60-x/100)**2*.45)).toFixed(3)),baseEff:Number((bEff*(1+(.60-x/100)**2*.5)).toFixed(3)),load:plant.design_load_tr*x/100}))},[plant,sc,result,baseline,currentResult]);
 const comparePoints=[{name:baselineSc?.name||'Baseline',power:baseline?.points[0]?.total_kw||0},{name:sc?.name||'Current',power:currentResult?.total_kw||0}];
 const showSidebar=(label:Page)=>setPage(label);
 if(!plant||!sc)return <div className="appLoading"><LoaderCircle className="spin" size={34}/><h2>TIIS Chiller Plant Simulation</h2><p>{message||'Loading equipment database...'}</p></div>;
 return <div className="appShell">
  <aside className="sidebar">
   <div className="sideTop">
    <div className="sideTopLogos">
     <img src="/jaya-teknik-white.png" alt="Jaya Teknik" className="jayaSideLogo"/>
     <img src="/tiis-logo-white-blue.png" alt="TIIS" className="tiisLogo"/>
    </div>
    <div className="tiisName">Tekind Intelligent<br/>Integrated System</div>
    <div className="tiisSub">Chiller Plant<br/>Simulation Software</div>
   </div>
   <nav className="sideNav">
    {primaryNav.map(item=>{const I=item.icon;const active=item.match.includes(page);return <button key={item.label} className={`navMain ${active?'selected':''}`} onClick={()=>showSidebar(item.page)}><I size={18}/>{item.label}</button>})}
   </nav>
   <div className="sideBottom" title="Approved Jaya Teknik branding and building illustration"><Image src="/sidebar-building.png" alt="Gedung biru dan Jaya Teknik putih" width={230} height={372} unoptimized/></div>
  </aside>
  <div className="workspace">
   <header className="topbar">
    <div className="topProject">
     <FolderOpen size={17}/>
     <span style={{flex:1}}>
      <small>Project</small>
      <select
       aria-label="Select Project"
       value={plant.id}
       onChange={e=>{
        const val=e.target.value;
        if(val==='__new__'){setNewProjForm(f=>({...f,design_load_tr:plant.design_load_tr,wet_bulb_c:plant.wet_bulb_c,design_delta_t_c:plant.design_delta_t_c,tariff_idr_kwh:plant.tariff_idr_kwh}));setShowNewProject(true);return;}
        if(val==='__manage__'){setPage('Project List');return;}
        loadProjectById(val);
       }}
       style={{border:0,padding:0,height:20,fontWeight:700,fontSize:12,background:'transparent',width:'100%'}}
      >
       {projectList.length?projectList.map(p=><option key={p.id} value={p.id}>{p.name}</option>):<option value={plant.id}>{plant.name}</option>}
       <option disabled value="__sep__">──────────────</option>
       <option value="__new__">+ Tambah Project Baru...</option>
       <option value="__manage__">Kelola / Daftar Project...</option>
      </select>
     </span>
     <button
      type="button"
      className="eqIconBtn"
      title="Tambah Project Baru"
      aria-label="Tambah Project Baru"
      onClick={()=>{setNewProjForm(f=>({...f,design_load_tr:plant.design_load_tr,wet_bulb_c:plant.wet_bulb_c,design_delta_t_c:plant.design_delta_t_c,tariff_idr_kwh:plant.tariff_idr_kwh}));setShowNewProject(true)}}
     >
      <Plus size={15}/>
     </button>
    </div>
    <div className="topProject"><Layers3 size={17}/><span><small>Scenario</small><strong>{sc.name}</strong></span></div>
    <div className="topLoad"><Snowflake size={18}/><span>Cooling Load</span><input aria-label="Cooling Load" type="range" min={100} max={plant.design_load_tr} value={sc.cooling_load_tr} onChange={e=>patchSc({cooling_load_tr:Number(e.target.value)})}/><b>{fmt(sc.cooling_load_tr,0)} TR ({fmt(sc.cooling_load_tr/plant.design_load_tr*100,0)}%)</b></div>
    <button className="outlineButton" onClick={()=>run(true)} disabled={isBusy}><Target size={15}/> Optimize</button>
    <button className="primaryButton" onClick={()=>run(false)} disabled={isBusy}>{isBusy?<LoaderCircle size={15} className="spin"/>:<Play size={15}/>} Run Simulation</button>
   </header>
   <main className="mainArea">
   {dirty&&<div className="notice error"><AlertTriangle size={15}/><span>Input plant/scenario telah berubah. Jalankan simulasi kembali; hasil lama tidak boleh digunakan sebagai hasil input baru.</span></div>}
   {message&&<div className={`notice ${message.includes('Tidak layak')?'error':''}`}><Info size={15}/><span>{message}</span><button onClick={()=>setMessage('')} aria-label="Close"><X size={15}/></button></div>}
   {page==='Dashboard'&&(()=>{
    const bKwh=baseline?.energy_kwh||0;const cKwh=result?.energy_kwh||0;const dKwh=bKwh-cKwh;const pctKwh=bKwh>0?(dKwh/bKwh)*100:0;
    const bCost=baseline?.cost_idr||0;const cCost=result?.cost_idr||0;const dCost=bCost-cCost;const pctCost=bCost>0?(dCost/bCost)*100:0;
    const hrs=Math.max(1e-6,(result?.points?.length||1)*(result?.interval_hours||1));
    const annScale=8760/hrs;
    const bEff=baseline?.points[0]?.kw_per_tr||0;const oEff=currentResult?.kw_per_tr||0;
    const effDeltaPct=bEff>0?((oEff-bEff)/bEff)*100:0;
    const loadPct=Math.min(100,Math.max(0,(sc.cooling_load_tr/plant.design_load_tr)*100));
    const basePt=baseline?.points[0];
    return <>
    <div className="dashHeading"><div><h1>TIIS Dashboard</h1><p>Chiller Plant Operating Analysis &amp; Simulation</p></div><Status good={!dirty&&!!result?.feasible} text={dirty?'Inputs changed · rerun':result?.feasible?'Simulation Ready':'Review Constraints'}/></div>
    <div className="tabsRow">{navTabs.map(t=><button key={t} className={tab===t?'tabActive':''} onClick={()=>{setTab(t);if(t==='Reports')setPage('Reports');if(t==='Scenario Comparison')setPage('Scenario Comparison');if(t==='Optimization Result')setPage('Simulation Results');if(t==='Operating Strategy')setPage('Control & Sequencing')}}>{t}</button>)}</div>
    <div className="metricGrid">
      <div className="metric blue"><div className="metricIcon"><Snowflake size={22}/></div><div style={{flex:1}}><small>Cooling Load</small><strong>{fmt(sc.cooling_load_tr,0)} <span>TR</span></strong><div className="kpiProgress"><div className="kpiProgressFill" style={{width:`${loadPct}%`}}/></div><em>{fmt(loadPct,0)}% of {fmt(plant.design_load_tr,0)} TR</em></div></div>
      <Metric icon={Zap} label="Total Plant Power" value={fmt(currentResult?.total_kw)} unit="kW" tone="orange" sub={`${fmt(currentResult?.kw_per_tr,3)} kW/TR · COP ${fmt(currentResult?.cop,2)}`}/>
      <div className="metric green"><div className="metricIcon"><Gauge size={22}/></div><div><small>Plant Efficiency</small><strong>{fmt(currentResult?.kw_per_tr,3)} <span>kW/TR</span></strong><span className="deltaPill">{effDeltaPct<=0?`▼ ${fmt(effDeltaPct,1)}%`:`▲ +${fmt(effDeltaPct,1)}%`} vs. Baseline ({fmt(bEff,2)})</span></div></div>
      <div className="metric blue"><div className="metricIcon"><Target size={22}/></div><div><small>Est. Energy Saving</small><strong>{fmt(dKwh*annScale,0)} <span>kWh/yr</span></strong><span className="deltaPill">▲ {fmt(pctKwh,1)}% vs. Baseline</span></div></div>
      <div className="metric orange"><div className="metricIcon"><BarChart3 size={22}/></div><div><small>Annual Cost Saving</small><strong>Rp {fmt(dCost*annScale,0)}</strong><span className="deltaPill">▲ {fmt(pctCost,1)}% vs. Baseline</span></div></div>
    </div>
    {tab==='Plant Performance'?(
     <div style={{display:'flex',flexDirection:'column',gap:14}}>
      <Panel title="Equipment Operating Points" icon={Database}><div className="tableScroller"><table className="dataTable"><thead><tr><th>Equipment</th><th>Type</th><th>Load (TR)</th><th>PLR (%) / Speed</th><th>Power (kW)</th></tr></thead><tbody>{currentResult?.chillers?.map(v=><tr key={v.id}><td><b>{v.id}</b></td><td>Chiller</td><td>{fmt(v.load_tr)}</td><td>{fmt(v.plr_pct)}%</td><td>{fmt(v.power_kw)}</td></tr>)}{[...(currentResult?.chw_pumps||[]),...(currentResult?.cw_pumps||[])].map(v=><tr key={v.id}><td><b>{v.id}</b></td><td>Pump · {v.starter}</td><td>—</td><td>{v.frequency_hz} Hz</td><td>{fmt(v.power_kw)}</td></tr>)}{currentResult?.towers?.map(v=><tr key={v.id}><td><b>{v.id}</b></td><td>Cooling Tower</td><td>—</td><td>{v.fan_speed_pct}% fan</td><td>{fmt(v.fan_power_kw)}</td></tr>)}</tbody></table></div></Panel>
      <div className="twoCols">
       <Panel title="Plant Efficiency Curve (kW/TR)" icon={BarChart3}><div className="chartBox"><ResponsiveContainer><LineChart data={chartPoints}><CartesianGrid strokeDasharray="3 3" stroke="#e6edf7"/><XAxis dataKey="x" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip contentStyle={tooltipStyle}/><Legend/><Line dataKey="baseEff" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={2} name="Baseline"/><Line dataKey="eff" stroke="#176ceb" strokeWidth={3} dot name="Proposed"/></LineChart></ResponsiveContainer></div></Panel>
       <Panel title="Total Plant Power Curve (kW)" icon={Zap}><div className="chartBox"><ResponsiveContainer><AreaChart data={chartPoints}><CartesianGrid strokeDasharray="3 3" stroke="#e6edf7"/><XAxis dataKey="x" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip contentStyle={tooltipStyle}/><Area type="monotone" dataKey="kw" stroke="#0d9488" fill="#d9f6f1" strokeWidth={3} name="Power (kW)"/></AreaChart></ResponsiveContainer></div></Panel>
      </div>
     </div>
    ):(
    <>
    <div className="dashGrid dashGridOverview">
      <OperatingOverview plant={plant} point={currentResult}/>
      <div className="rightStack">
        <Panel title="Setpoint Recommendation" icon={SlidersHorizontal}>
         <div className="tableScroller"><table className="dataTable" style={{minWidth:0}}>
          <thead><tr><th>Parameter</th><th>Current</th><th>Recommended</th><th>Δ (Benefit)</th></tr></thead>
          <tbody>
           <tr><td>CHW Supply Temp.</td><td>{fmt(basePt?.chws_setpoint_c,1)} °C</td><td><b>{fmt(currentResult?.chws_setpoint_c,1)} °C</b></td><td>{basePt?.chws_setpoint_c!=null&&currentResult?.chws_setpoint_c!=null?`${fmt(currentResult.chws_setpoint_c-basePt.chws_setpoint_c,1)} °C`:'—'}</td></tr>
           <tr><td>CHW ΔT Design</td><td>{fmt(plant.design_delta_t_c,1)} °C</td><td><b>{fmt(plant.design_delta_t_c,1)} °C</b></td><td>—</td></tr>
           <tr><td>CW Entering (CWE)</td><td>{fmt(basePt?.cw_entering_c,1)} °C</td><td><b>{fmt(currentResult?.cw_entering_c,1)} °C</b></td><td>{basePt?.cw_entering_c!=null&&currentResult?.cw_entering_c!=null?`${fmt(currentResult.cw_entering_c-basePt.cw_entering_c,1)} °C`:'—'}</td></tr>
           <tr><td>Chiller Staging</td><td>{basePt?.chillers?.length||0} of {plant.chillers.length}</td><td><b>{currentResult?.chillers?.length||0} of {plant.chillers.length}</b></td><td>{currentResult?.chillers?.map(x=>x.id).join(', ')||'—'}</td></tr>
           <tr><td>CHW Pump Control</td><td>{basePt?.chw_pumps?.[0]?.frequency_hz||0} Hz</td><td><b>{currentResult?.chw_pumps?.[0]?.frequency_hz||0} Hz</b></td><td>{(basePt?.breakdown_kw?.chw_pumps||0)-(currentResult?.breakdown_kw?.chw_pumps||0)>0.1?`▼ ${fmt((basePt?.breakdown_kw?.chw_pumps||0)-(currentResult?.breakdown_kw?.chw_pumps||0))} kW`:'—'}</td></tr>
           <tr><td>Cooling Tower Fan</td><td>{basePt?.towers?.[0]?.fan_speed_pct||0}%</td><td><b>{currentResult?.towers?.[0]?.fan_speed_pct||0}%</b></td><td>{(basePt?.breakdown_kw?.cooling_towers||0)-(currentResult?.breakdown_kw?.cooling_towers||0)>0.1?`▼ ${fmt((basePt?.breakdown_kw?.cooling_towers||0)-(currentResult?.breakdown_kw?.cooling_towers||0))} kW`:'—'}</td></tr>
          </tbody>
         </table></div>
        </Panel>
        <Panel title="AI Analysis (Simulation)" icon={BrainCircuit}>
         <p className="analysisSummary">{analysis?.summary||'Loading...'}</p>
         {analysis?.findings?.slice(0,2).map((v,i)=><p key={i} className="finding"><CheckCircle2 size={15}/>{v}</p>)}
         <button className="outlineButton full" onClick={()=>setPage('AI Analysis')}>Lihat Analisa Detail <ArrowRight size={15}/></button>
        </Panel>
      </div>
    </div>
    <div className="chartsGrid">
      <Panel title="Plant Efficiency vs. Load" icon={BarChart3}><div className="chartBox"><ResponsiveContainer><LineChart data={chartPoints}><CartesianGrid strokeDasharray="3 3" stroke="#e6edf7"/><XAxis dataKey="x" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} domain={['auto','auto']}/><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11}}/><Line dataKey="baseEff" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={2} dot={false} name="Baseline"/><Line dataKey="eff" stroke="#176ceb" strokeWidth={3} dot name="Proposed"/></LineChart></ResponsiveContainer></div></Panel>
      <Panel title="Plant Power Breakdown" icon={BarChart3}><div className="pieWrap"><div className="chartBox pieBox"><ResponsiveContainer><PieChart><Pie data={pieData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2}>{pieData.map((_,i)=><Cell key={i} fill={COLORS[i]}/>)}</Pie><Tooltip contentStyle={tooltipStyle}/></PieChart></ResponsiveContainer><div className="pieCenter"><strong>{fmt(currentResult?.total_kw,0)}</strong><small>kW Total</small></div></div><div className="pieLegend">{pieData.map((x,i)=>{const tot=currentResult?.total_kw||0;const pct=tot>0?Math.round((x.value/tot)*100):0;return <div key={i}><span style={{background:COLORS[i]}}/>{x.name}<b>{fmt(x.value)} kW ({pct}%)</b></div>})}</div></div></Panel>
      <Panel title="Annual Energy Comparison" icon={BarChart3}><div className="chartBox"><ResponsiveContainer><BarChart data={[{name:baselineSc?.name||'Baseline',kwh:Math.round(bKwh*annScale/1000)},{name:sc.name,kwh:Math.round(cKwh*annScale/1000)}]}><CartesianGrid strokeDasharray="3 3" stroke="#e6edf7"/><XAxis dataKey="name" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} unit=" MWh"/><Tooltip contentStyle={tooltipStyle}/><Bar dataKey="kwh" radius={[6,6,0,0]} name="Est. Annual (MWh/yr)"><Cell fill="#94a3b8"/><Cell fill="#1976ed"/></Bar></BarChart></ResponsiveContainer></div></Panel>
    </div>
    </>
    )}<div className="note"><Info size={15}/> {result?.model_quality || 'DEMONSTRATION MODEL'}. Hasil belum tersertifikasi sebagai prediksi energi atau rekomendasi kontrol untuk chiller plant nyata.</div>
   </>;
   })()}
   {page==='Project List'&&<>
     <HeaderTitle title="Project Management" subtitle="Buat, muat, dan simpan proyek TIIS"><button className="primaryButton" onClick={()=>{setNewProjForm(f=>({...f,design_load_tr:plant.design_load_tr,wet_bulb_c:plant.wet_bulb_c,design_delta_t_c:plant.design_delta_t_c,tariff_idr_kwh:plant.tariff_idr_kwh}));setShowNewProject(true)}}><Plus size={15}/> New Project</button></HeaderTitle>
     <Panel title="Active Project" icon={FolderOpen}><div className="projectCard"><div className="projectIcon"><Layers3 size={32}/></div><div><h3>{plant.name}</h3><p>Plant capacity: {fmt(plant.design_load_tr,0)} TR · Chillers: {plant.chillers.length} · Pumps: {plant.pumps.length} · Cooling towers: {plant.towers.length}</p><span className="muted">Project ID: {plant.id}</span></div><button className="outlineButton" onClick={()=>setPage('Project Settings')}>Edit Project</button></div></Panel>
     <div style={{height:14}}/>
     <Panel title="Saved Projects (Database)" icon={Database} action={<button className="subButton" onClick={()=>api<Array<{id:string;name:string;version:number;updated_utc:string}>>('/api/projects').then(setProjectList).catch(()=>{})}><RefreshCw size={13}/> Refresh</button>}>
      <div className="tableScroller"><table className="dataTable"><thead><tr><th>Project Name</th><th>Project ID</th><th>Version</th><th>Action</th></tr></thead><tbody>
       {projectList.map(pr=><tr key={pr.id}><td><b>{pr.name}</b></td><td className="mono">{pr.id}</td><td>v{pr.version}</td><td><button className={pr.id===plant.id?'subButton':'outlineButton'} onClick={()=>loadProjectById(pr.id)} disabled={isBusy}>{pr.id===plant.id?'Reload':'Load Project'}</button></td></tr>)}
      </tbody></table></div>
     </Panel>
   </>}
   {page==='Project Settings'&&<>
    <HeaderTitle title="Project Settings" subtitle="Identitas proyek, parameter desain, dan biaya energi"><button className="primaryButton" onClick={save}><Save size={15}/> Save Project</button></HeaderTitle>
    <div className="twoCols"><Panel title="General" icon={FolderOpen}><div className="formGrid"><Field label="Project Name"><input value={plant.name} onChange={e=>patchPlant({name:e.target.value})}/></Field><Field label="Project ID"><input value={plant.id} onChange={e=>patchPlant({id:e.target.value})}/></Field><NumberField label="Design Load (TR)" value={plant.design_load_tr} onChange={v=>patchPlant({design_load_tr:v})}/><NumberField label="CHW Design ΔT (°C)" value={plant.design_delta_t_c} step={.1} onChange={v=>patchPlant({design_delta_t_c:v})}/></div></Panel>
    <Panel title="Operating Assumptions" icon={SlidersHorizontal}><div className="formGrid"><NumberField label="Wet Bulb Temperature (°C)" value={plant.wet_bulb_c} step={.1} onChange={v=>patchPlant({wet_bulb_c:v})}/><NumberField label="Maximum Allowed CHWS (°C)" value={plant.max_terminal_chws_c} step={.1} onChange={v=>patchPlant({max_terminal_chws_c:v})}/><NumberField label="Flat Tariff (Rp/kWh)" value={plant.tariff_idr_kwh} onChange={v=>patchPlant({tariff_idr_kwh:v})}/><Field label="WBP Tariff (17:00–22:00, Rp/kWh)"><input type="number" placeholder="Optional" value={plant.tariff_wbp_idr_kwh??''} onChange={e=>patchPlant({tariff_wbp_idr_kwh:e.target.value===''?null:Number(e.target.value)})}/></Field><Field label="LWBP Tariff (22:00–17:00, Rp/kWh)"><input type="number" placeholder="Optional" value={plant.tariff_lwbp_idr_kwh??''} onChange={e=>patchPlant({tariff_lwbp_idr_kwh:e.target.value===''?null:Number(e.target.value)})}/></Field></div></Panel></div>
   </>}
   {page==='Plant Schematic'&&<PlantBuilder plant={plant} scenario={sc} point={currentResult} onPatchPlant={patchPlant} onUpdateChiller={updateChiller} onUpdatePump={updatePump} onUpdateTower={updateTower} onSavePlant={save}/>}
   {page==='Equipment Database'&&<EquipmentDatabase plant={plant} onPatchPlant={patchPlant} onUpdateChiller={updateChiller} onUpdatePump={updatePump} onUpdateTower={updateTower} onUpdateBranch={updateBranch} onSavePlant={save} onNotify={setMessage}/>}
   {page==='Hydronic Network'&&<>
     <HeaderTitle title="Hydronic Network" subtitle="Darcy-Weisbach branch calculations, flow, pressure loss, valve opening"><button className="primaryButton" onClick={()=>run(false)}><RefreshCw size={15}/> Calculate & Run</button></HeaderTitle>
     <div className="summaryRibbon"><div><Droplets/><b>{fmt(currentResult?.hydronic?.flow_m3h)} m³/h</b><small>CHW Flow</small></div><div><Gauge/><b>{fmt(currentResult?.hydronic?.required_dp_kpa)} kPa</b><small>Required Differential Pressure</small></div><div><Network/><b>{currentResult?.hydronic?.critical_branch||'—'}</b><small>Critical Circuit</small></div></div>
     <Panel title="Branch-by-Branch Calculation" icon={GitBranch}><div className="tableScroller"><table className="dataTable"><thead><tr>{['Branch','Flow m³/h','Velocity m/s','Pipe ΔP kPa','Equipment ΔP kPa','Total ΔP kPa','Valve %','Status'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{currentResult?.hydronic?.branches?.map(b=><tr key={b.id}><td><b>{b.id}</b></td><td>{fmt(b.flow_m3h)}</td><td>{fmt(b.velocity_ms,2)}</td><td>{fmt(b.pipe_dp_kpa)}</td><td>{fmt(b.equipment_dp_kpa)}</td><td>{fmt(b.total_dp_kpa)}</td><td>{fmt(b.valve_opening_pct)}</td><td><Status good={b.valve_capacity_sufficient}/></td></tr>)}</tbody></table></div></Panel>
     <Panel title="Hydronic Model Assumptions" icon={Info}><p className="muted">Modul ini menghitung cabang paralel secara terpisah dan menentukan nilai diferensial tekanan maksimum sebagai critical circuit. Model jaringan node-edge umum, authority valve aktual, dan balancing iteratif belum diterapkan. Untuk model yang akurat, masukkan pressure drop dan karakteristik peralatan sesuai dokumen pabrikan.</p><button className="outlineButton" onClick={()=>setPage('Equipment Database')}>Edit Pipe & Valve Data</button></Panel>
   </>}
   {page==='Control & Sequencing'&&<>
     <HeaderTitle title="Control & Sequencing" subtitle="Mode starter pompa, status chiller, staging dan batas operasi"><button className="primaryButton" onClick={save}><Save size={15}/> Save Equipment</button></HeaderTitle>
     <Panel title="Chiller Operating Permissions" icon={Snowflake}><div className="tableScroller"><table className="dataTable"><thead><tr><th>Chiller</th><th>Nominal (TR)</th><th>Operation</th><th>Max Loading (%)</th><th>Minimum PLR (%)</th></tr></thead><tbody>{plant.chillers.map(c=><tr key={c.id}><td><b>{c.id}</b></td><td>{c.capacity_tr}</td><td><select value={sc.force_chillers[c.id]||'auto'} onChange={e=>patchSc({force_chillers:{...sc.force_chillers,[c.id]:e.target.value as 'auto'|'on'|'off'}})}><option value="auto">Automatic</option><option value="on">Forced ON</option><option value="off">Forced OFF</option></select></td><td><input type="number" min="1" max="100" value={sc.max_plr_pct[c.id]??100} onChange={e=>patchSc({max_plr_pct:{...sc.max_plr_pct,[c.id]:Number(e.target.value)}})}/></td><td>{fmt(c.min_plr*100,0)}%</td></tr>)}</tbody></table></div></Panel>
     <div className="twoCols"><Panel title="Pump Control" icon={Gauge}><div className="keyTable">{plant.pumps.map(p=><div key={p.id}><span>{p.id}</span><strong>{p.starter}</strong></div>)}</div><Field label="CHW Pump Simulation Mode"><select value={sc.chw_pump_mode} onChange={e=>patchSc({chw_pump_mode:e.target.value as Scenario['chw_pump_mode']})}><option value="auto">VSD / automatic staging</option><option value="fixed">All pumps treated as fixed-speed</option></select></Field></Panel><Panel title="Cooling Tower Control" icon={Thermometer}><Field label="Fan Strategy"><select value={sc.tower_mode} onChange={e=>patchSc({tower_mode:e.target.value as Scenario['tower_mode']})}><option value="auto">Auto staging / VSD</option><option value="fixed">Fixed fan speed</option></select></Field><NumberField label="Fixed Fan Speed (%)" value={sc.tower_fixed_fan_pct} onChange={v=>patchSc({tower_fixed_fan_pct:v})}/><div className="note">Non-VSD fans only run at rated speed. The solver automatically respects starter type.</div></Panel></div>
   </>}
   {page==='Load Profile'&&<>
     <HeaderTitle title="Load Profile" subtitle="Atur cooling load pada satu operating point atau profil harian 24 jam"><button className="primaryButton" onClick={()=>run(false)}><Play size={15}/> Simulate Profile</button></HeaderTitle>
     <div className="summaryRibbon"><div><Snowflake/><b>{fmt(sc.cooling_load_tr,0)} TR</b><small>Point Load</small></div><div><BarChart3/><b>{sc.profile_tr.length||1}</b><small>Time steps</small></div><div><Activity/><b>{fmt(sc.profile_tr.length?Math.max(...sc.profile_tr):sc.cooling_load_tr,0)} TR</b><small>Peak Load</small></div><div><Thermometer/><b>{fmt(plant.wet_bulb_c,1)} °C</b><small>Wet Bulb</small></div></div>
     <Panel title="24-hour Cooling Load Curve" icon={BarChart3} action={<div className="flex"><button className="subButton" onClick={()=>patchSc({profile_tr:clon(preProfile),interval_hours:1})}>Demo 24h</button><button className="subButton" onClick={()=>patchSc({profile_tr:[]})}>Single Point</button></div>}><div className="chartLarge"><ResponsiveContainer><AreaChart data={(sc.profile_tr.length?sc.profile_tr:[sc.cooling_load_tr]).map((v,i)=>({time:`${String(i).padStart(2,'0')}:00`,load:v}))}><CartesianGrid strokeDasharray="3 3" stroke="#e6edf7"/><XAxis dataKey="time" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip contentStyle={tooltipStyle}/><Area type="monotone" dataKey="load" stroke="#1976ee" fill="#d9eaff" strokeWidth={3}/></AreaChart></ResponsiveContainer></div></Panel>
     <div style={{height:14}}/>
     <Panel title="Scenario Presets (Scaled to Plant Design Load)" icon={Layers3}>
      <div className="scenarioCards">
       {[
        ['Office Tower','Peak 60–85% · Office Hours',[0,0,0,0,0,0,0,.35,.55,.72,.8,.84,.85,.84,.82,.78,.72,.55,.3,.18,.12,0,0,0]],
        ['Hospital','24/7 High Base · 65–95%',[.65,.62,.6,.6,.62,.65,.72,.8,.86,.9,.92,.95,.94,.92,.9,.88,.85,.82,.78,.75,.72,.7,.68,.66]],
        ['Data Center','24/7 Flat · 80–95%',[.82,.82,.81,.81,.82,.83,.85,.88,.9,.92,.94,.95,.95,.94,.93,.92,.9,.88,.86,.85,.84,.83,.82,.82]],
        ['Shopping Mall','Retail Hours · 65–90%',[0,0,0,0,0,0,0,0,0,.55,.68,.78,.85,.88,.9,.9,.88,.85,.82,.78,.72,.6,.35,0]],
       ].map(([lbl,desc,ratios])=><button className="scenarioCard" key={lbl as string} onClick={()=>{const arr=(ratios as number[]).map(r=>Math.round(plant.design_load_tr*r));patchSc({profile_tr:arr,interval_hours:1});setMessage(`Preset "${lbl}" dimuat (24 jam).`)}}><b>{lbl as string}</b><small>{desc as string}</small></button>)}
      </div>
     </Panel>
     <div style={{height:14}}/>
     <Panel title="Load Profile Editor" icon={SlidersHorizontal}><div className="formGrid"><NumberField label="Single Operating Load (TR)" value={sc.cooling_load_tr} onChange={v=>patchSc({cooling_load_tr:v})}/><NumberField label="Interval (hours)" value={sc.interval_hours} step={.25} onChange={v=>patchSc({interval_hours:v})}/><Field label="Import Load Curve CSV"><input type="file" accept=".csv" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;const t=await f.text();const vals=t.split(/\r?\n/).map(s=>Number(s.trim().split(',').at(-1))).filter(x=>Number.isFinite(x)&&x>0);patchSc({profile_tr:vals});setMessage(`Loaded ${vals.length} load points. Confirm column units TR.`)}}/></Field></div>{sc.profile_tr.length>0&&<div className="loadCells">{sc.profile_tr.map((v,i)=><Field key={i} label={`Step ${i+1}`}><input type="number" value={v} onChange={e=>patchSc({profile_tr:sc.profile_tr.map((v,j)=>j===i?Number(e.target.value):v)})}/></Field>)}</div>}</Panel>
   </>}
   {page==='Scenario & Optimization'&&<>
     <div className="tabsRow">
      <button className="tabActive" onClick={()=>setPage('Scenario & Optimization')}>Scenario &amp; Optimization</button>
      <button onClick={()=>setPage('Control & Sequencing')}>Control &amp; Sequencing</button>
      <button onClick={()=>setPage('Scenario Comparison')}>Scenario Comparison</button>
     </div>
     <HeaderTitle title="Scenario & Optimization" subtitle="Susun strategi ON/OFF, load limiting, temperature reset, pump dan tower constraints"><button className="outlineButton" onClick={saveSnapshot}><Save size={15}/> Save Scenario</button><button className="primaryButton" onClick={()=>run(true)} disabled={isBusy}><Target size={15}/> Optimize Now</button></HeaderTitle>
     <div className="twoCols"><Panel title="Scenario Setup" icon={SlidersHorizontal}><div className="formGrid"><Field label="Scenario Name"><input value={sc.name} onChange={e=>patchSc({name:e.target.value})}/></Field><NumberField label="Cooling Load (TR)" value={sc.cooling_load_tr} onChange={v=>patchSc({cooling_load_tr:v})}/><NumberField label="CHWS Fixed (°C)" value={sc.chws_setpoint_c} step={.5} onChange={v=>patchSc({chws_setpoint_c:v})}/><NumberField label="CHWS Reset Minimum (°C)" value={sc.chws_min_c} step={.5} onChange={v=>patchSc({chws_min_c:v})}/><NumberField label="CHWS Reset Maximum (°C)" value={sc.chws_max_c} step={.5} onChange={v=>patchSc({chws_max_c:v})}/><NumberField label="Minimum DP (kPa)" value={sc.min_dp_kpa} onChange={v=>patchSc({min_dp_kpa:v})}/><label className="toggle"><input type="checkbox" checked={sc.optimize} onChange={e=>patchSc({optimize:e.target.checked})}/> Enable Mathematical Optimization</label></div></Panel>
     <Panel title="Equipment-specific Load Limiting" icon={Snowflake}><div className="keyTable">{plant.chillers.map(c=><div className="constraintRow" key={c.id}><b>{c.id}</b><select value={sc.force_chillers[c.id]||'auto'} onChange={e=>patchSc({force_chillers:{...sc.force_chillers,[c.id]:e.target.value as 'auto'|'on'|'off'}})}><option value="auto">AUTO</option><option value="on">ON</option><option value="off">OFF</option></select><input aria-label={`${c.id} max PLR percentage`} type="number" min="1" max="100" value={sc.max_plr_pct[c.id]??100} onChange={e=>patchSc({max_plr_pct:{...sc.max_plr_pct,[c.id]:Number(e.target.value)}})}/> <small>% max</small></div>)}</div><p className="muted">Contoh: CH-01 dibatasi 75%, CH-02 100%, CH-03 OFF. Jika kebutuhan tidak terpenuhi, TIIS menyatakan scenario infeasible.</p><button className="outlineButton" onClick={()=>setPage('Control & Sequencing')}>Advanced Control & Sequencing</button></Panel></div>
     <Panel title="Saved Scenarios" icon={Layers3}><div className="scenarioCards">{snapshots.length?snapshots.map((snap,i)=><button className="scenarioCard" key={i} onClick={()=>patchSc(clon(snap.scenario))}><Layers3 size={18}/><b>{snap.label}</b><small>Load {snap.scenario.cooling_load_tr} TR · CHWS {snap.scenario.chws_setpoint_c}°C</small></button>):<p className="muted">Belum ada snapshot. Simpan scenario untuk menggunakannya kembali.</p>}</div></Panel>
   </>}
   {page==='Run Simulation'&&<>
    <HeaderTitle title="Run Simulation" subtitle="Eksekusi perhitungan, tinjau status kelayakan dan hasil langsung"><button className="outlineButton" onClick={()=>run(false)} disabled={isBusy}><Play size={15}/> Manual Scenario</button><button className="primaryButton" onClick={()=>run(true)} disabled={isBusy}><Target size={15}/> Auto Optimize</button></HeaderTitle>
    <div className="summaryRibbon"><div><ClipboardCheck/><b>{result?.feasible?'Feasible':'Review'}</b><small>Simulation Status</small></div><div><Zap/><b>{fmt(currentResult?.total_kw)} kW</b><small>Total Power</small></div><div><Gauge/><b>{fmt(currentResult?.kw_per_tr,3)}</b><small>kW/TR</small></div><div><Network/><b>{currentResult?.evaluated||0}</b><small>Feasible candidates evaluated</small></div></div>
    <div className="twoCols"><Panel title="Current Simulation Model" icon={Layers3}><div className="keyTable"><div><span>Project</span><b>{plant.name}</b></div><div><span>Scenario</span><b>{sc.name}</b></div><div><span>Load</span><b>{fmt(sc.cooling_load_tr,0)} TR</b></div><div><span>Optimization</span><b>{sc.optimize?'ON':'OFF'}</b></div><div><span>Number of chillers</span><b>{plant.chillers.length}</b></div></div></Panel><Panel title="Simulation Validation" icon={ShieldCheck}><Status good={!!result?.feasible}/>{result?.violations.map((v,i)=><p key={i} className="finding warning"><AlertTriangle size={16}/>{v.reason}</p>)}{currentResult?.warnings?.map((w,i)=><p key={i} className="finding" style={{color:'#90641f'}}><Info size={14}/>{w}</p>)}</Panel></div>
   </>}
   {page==='Simulation Results'&&<>
    <HeaderTitle title="Simulation Results" subtitle="Output numerik per equipment dan per interval simulasi"><button className="primaryButton" onClick={()=>setPage('Reports')}><FileText size={15}/> Export Report</button></HeaderTitle>
    <div className="summaryRibbon"><div><Zap/><b>{fmt(currentResult?.total_kw)} kW</b><small>Power</small></div><div><Gauge/><b>{fmt(currentResult?.kw_per_tr,3)}</b><small>kW/TR</small></div><div><Snowflake/><b>{fmt(currentResult?.load_tr,0)} TR</b><small>Cooling Load</small></div><div><Droplets/><b>{fmt(currentResult?.hydronic?.flow_m3h)} m³/h</b><small>CHW Flow</small></div></div>
    <Panel title="Equipment Operating Points" icon={Database}><div className="tableScroller"><table className="dataTable"><thead><tr><th>Equipment</th><th>Type</th><th>Load (TR)</th><th>PLR (%) / Speed</th><th>Power (kW)</th></tr></thead><tbody>{currentResult?.chillers?.map(v=><tr key={v.id}><td>{v.id}</td><td>Chiller</td><td>{fmt(v.load_tr)}</td><td>{fmt(v.plr_pct)}%</td><td>{fmt(v.power_kw)}</td></tr>)}{[...(currentResult?.chw_pumps||[]),...(currentResult?.cw_pumps||[])].map(v=><tr key={v.id}><td>{v.id}</td><td>Pump · {v.starter}</td><td>—</td><td>{v.frequency_hz} Hz</td><td>{fmt(v.power_kw)}</td></tr>)}{currentResult?.towers?.map(v=><tr key={v.id}><td>{v.id}</td><td>Cooling Tower</td><td>—</td><td>{v.fan_speed_pct}% fan</td><td>{fmt(v.fan_power_kw)}</td></tr>)}</tbody></table></div></Panel>
    <Panel title="Time-Series Results" icon={BarChart3}><div className="chartLarge"><ResponsiveContainer><LineChart data={chartPoints}><CartesianGrid strokeDasharray="3 3" stroke="#e6edf7"/><XAxis dataKey="x"/><YAxis/><Tooltip contentStyle={tooltipStyle}/><Line dataKey="kw" stroke="#1c73e9" strokeWidth={3}/></LineChart></ResponsiveContainer></div><div className="tableScroller"><table className="dataTable"><thead><tr><th>Step</th><th>Load (TR)</th><th>Total (kW)</th><th>kW/TR</th><th>CHWS (°C)</th><th>Status</th></tr></thead><tbody>{result?.points.map((p,i)=><tr key={i}><td>{i+1}</td><td>{fmt(p.load_tr,0)}</td><td>{fmt(p.total_kw)}</td><td>{fmt(p.kw_per_tr,3)}</td><td>{fmt(p.chws_setpoint_c)}</td><td><Status good={p.feasible}/></td></tr>)}</tbody></table></div></Panel>
   </>}
   {page==='Scenario Comparison'&&(()=>{
     const bKwh=baseline?.energy_kwh||0;const cKwh=result?.energy_kwh||0;const dKwh=bKwh-cKwh;const pctKwh=bKwh>0?(dKwh/bKwh)*100:0;
     const bCost=baseline?.cost_idr||0;const cCost=result?.cost_idr||0;const dCost=bCost-cCost;const pctCost=bCost>0?(dCost/bCost)*100:0;
     const bEff=baseline?.weighted_kw_per_tr;const cEff=result?.weighted_kw_per_tr;const dEff=(bEff!=null&&cEff!=null)?(bEff-cEff):null;
     const hrs=Math.max(1e-6,(result?.points?.length||1)*(result?.interval_hours||1));
     const annScale=8760/hrs;
     return <>
     <HeaderTitle title="Scenario Comparison" subtitle="Bandingkan baseline eksisting klien (dapat dikustomisasi) dengan skenario optimasi pada rentang beban yang sama">
       <button className="outlineButton" onClick={()=>recalcBaseline(clon(sc))} disabled={isBusy}><Save size={15}/> Use Current as Baseline</button>
       <button className="primaryButton" onClick={()=>result&&downloadReport(result,'pdf',baseline)} disabled={!result}><Download size={15}/> Export Proposal PDF</button>
     </HeaderTitle>
     <div className="summaryRibbon">
       <div><Zap/><b>{fmt(dKwh)} kWh</b><small>Energy Saving ({fmt(pctKwh)}%)</small></div>
       <div><BarChart3/><b>Rp {fmt(dCost,0)}</b><small>Cost Saving / Period ({fmt(pctCost)}%)</small></div>
       <div><Gauge/><b>{dEff!=null?`${dEff>=0?'-':''}${fmt(Math.abs(dEff),4)}`:'—'} kW/TR</b><small>Efficiency Improvement</small></div>
       <div><Target/><b>Rp {fmt(dCost*annScale,0)}</b><small>Est. Annual Saving (8,760 h/yr)</small></div>
     </div>
     {baselineSc&&<Panel title="Custom Baseline Configuration (Existing Building Condition)" icon={SlidersHorizontal}>
       <div className="formGrid">
         <Field label="Baseline Name"><input value={baselineSc.name} onChange={e=>setBaselineSc({...baselineSc,name:e.target.value})}/></Field>
         <Field label="Load Baseline from Snapshot"><select value="" onChange={e=>{const idx=Number(e.target.value);if(!Number.isNaN(idx)&&snapshots[idx])recalcBaseline(clon(snapshots[idx].scenario))}}><option value="">— Select saved snapshot —</option>{snapshots.map((s,i)=><option key={i} value={i}>{s.label} (CHWS {s.scenario.chws_setpoint_c}°C)</option>)}</select></Field>
         <NumberField label="Baseline CHWS Setpoint (°C)" value={baselineSc.chws_setpoint_c} step={0.5} onChange={v=>setBaselineSc({...baselineSc,chws_setpoint_c:v})}/>
         <Field label="Baseline CHW Pump Mode"><select value={baselineSc.chw_pump_mode} onChange={e=>setBaselineSc({...baselineSc,chw_pump_mode:e.target.value as 'auto'|'fixed'})}><option value="auto">Auto / VSD</option><option value="fixed">Fixed Speed</option></select></Field>
         <Field label="Baseline CW Pump Mode"><select value={baselineSc.cw_pump_mode||'auto'} onChange={e=>setBaselineSc({...baselineSc,cw_pump_mode:e.target.value as 'auto'|'fixed'})}><option value="auto">Auto / VSD</option><option value="fixed">Fixed Speed</option></select></Field>
         <Field label="Baseline Tower Mode"><select value={baselineSc.tower_mode} onChange={e=>setBaselineSc({...baselineSc,tower_mode:e.target.value as 'auto'|'fixed'})}><option value="auto">Auto / VSD</option><option value="fixed">Fixed Fan Speed</option></select></Field>
       </div>
       <div className="flex"><button className="primaryButton" onClick={()=>recalcBaseline(baselineSc)} disabled={isBusy}><RefreshCw size={15}/> Apply &amp; Simulate Baseline</button></div>
     </Panel>}
     <div style={{height:14}}/>
     <div className="twoCols">
       <Panel title="Power Comparison (Step 1)" icon={BarChart3}><div className="chartLarge"><ResponsiveContainer><BarChart data={comparePoints}><CartesianGrid strokeDasharray="3 3" stroke="#e6edf7"/><XAxis dataKey="name"/><YAxis/><Tooltip contentStyle={tooltipStyle}/><Bar dataKey="power" radius={[6,6,0,0]} name="Power (kW)">{comparePoints.map((_,i)=><Cell key={i} fill={i===0?'#94a3b8':'#1872ea'}/>)}</Bar></BarChart></ResponsiveContainer></div></Panel>
       <Panel title="Commercial Energy & Cost Comparison" icon={Zap}>
         <div className="tableScroller"><table className="dataTable"><thead><tr><th>Metric</th><th>Baseline</th><th>Proposed</th><th>Saving</th></tr></thead><tbody>
           <tr><td><b>Energy (kWh)</b></td><td>{fmt(bKwh)}</td><td>{fmt(cKwh)}</td><td><b>{fmt(dKwh)} kWh ({fmt(pctKwh)}%)</b></td></tr>
           <tr><td><b>Cost (IDR)</b></td><td>Rp {fmt(bCost,0)}</td><td>Rp {fmt(cCost,0)}</td><td><b>Rp {fmt(dCost,0)} ({fmt(pctCost)}%)</b></td></tr>
           {result?.tariff_mode==='tou'&&<>
            <tr><td><span>• WBP (17:00–22:00)</span></td><td>Rp {fmt(baseline?.wbp_cost_idr,0)}</td><td>Rp {fmt(result?.wbp_cost_idr,0)}</td><td>Rp {fmt((baseline?.wbp_cost_idr||0)-(result?.wbp_cost_idr||0),0)}</td></tr>
            <tr><td><span>• LWBP (22:00–17:00)</span></td><td>Rp {fmt(baseline?.lwbp_cost_idr,0)}</td><td>Rp {fmt(result?.lwbp_cost_idr,0)}</td><td>Rp {fmt((baseline?.lwbp_cost_idr||0)-(result?.lwbp_cost_idr||0),0)}</td></tr>
           </>}
           <tr><td><b>Avg kW/TR</b></td><td>{fmt(bEff,4)}</td><td>{fmt(cEff,4)}</td><td><b>{dEff!=null?fmt(dEff,4):'—'}</b></td></tr>
           <tr><td><b>Annualized (8,760 h)</b></td><td>Rp {fmt(bCost*annScale,0)}</td><td>Rp {fmt(cCost*annScale,0)}</td><td><b>Rp {fmt(dCost*annScale,0)}/yr</b></td></tr>
         </tbody></table></div>
         <div className="note">Perbandingan dievaluasi pada profil beban dan wet-bulb yang sama. Proyeksi tahunan merupakan ekstrapolasi linear dari periode simulasi.</div>
       </Panel>
     </div>
    </>;
   })()}
   {page==='Reports'&&<>
    <HeaderTitle title="Reports — Report Center" subtitle="Ekspor laporan eksekutif, analisis hidrolik, rekomendasi setpoint, dan data mentah"/>
    <div className="reportGrid3">{[
      ['Engineering Simulation Report','Detail hasil simulasi, kurva performa, dan operating points per unit.','PDF',FileBarChart],
      ['Setpoint Recommendation Report','Strategi setpoint CHWS, staging chiller, dan kontrol pompa/tower.','PDF',SlidersHorizontal],
      ['Hydronic Analysis Report','Perhitungan Darcy-Weisbach, critical circuit, dan estimasi valve opening.','CSV',Droplets],
      ['Energy Saving Report','Perbandingan Baseline vs Optimized (kWh, kW/TR, WBP/LWBP, IDR).','PDF',Zap],
      ['Executive Summary Report','Ringkasan manajemen 1 halaman dengan grafik dan kesimpulan ROI.','PDF',Target],
      ['Export Center (Raw Data)','Ekspor data time-series per jam dalam format CSV untuk analisis lanjutan.','CSV',Database],
    ].map(([name,desc,ext,Icon],i)=>{const I=Icon as React.ElementType;return <div className="reportCard" key={i}><div className="reportIcon"><I size={26}/></div><h3>{name as string}</h3><p>{desc as string}</p><div className="flex" style={{marginTop:'auto'}}><button className="primaryButton" onClick={async()=>{if(result)try{await downloadReport(result,'pdf',baseline)}catch(e){setMessage(String(e))}}}><Download size={14}/> PDF</button><button className="outlineButton" onClick={async()=>{if(result)try{await downloadReport(result,'csv')}catch(e){setMessage(String(e))}}}><Download size={14}/> CSV</button></div></div>})}</div>
    <Panel title="Report Quality & Traceability" icon={ShieldCheck}><div className="keyTable"><div><span>Model quality</span><b>{result?.model_quality||'DEMONSTRATION · UNVALIDATED'}</b></div><div><span>Scenario</span><b>{sc.name}</b></div><div><span>Baseline</span><b>{baselineSc?.name||'Existing'}</b></div></div></Panel>
   </>}
   {page==='AI Analysis'&&<>
    <HeaderTitle title="AI Analysis (Simulation Only)" subtitle="Interpretasi hasil numerik secara transparan dan read-only"/><Panel title="Technical Analysis" icon={BrainCircuit}><div className="analysisCard"><div className="analysisBadge"><BrainCircuit size={19}/> {analysis?.engine||"Simulation Interpretation"}</div><h2>{analysis?.summary||'No simulation available'}</h2><h3>Engineering Findings</h3>{analysis?.findings.map((v,i)=><p className="finding" key={i}><CheckCircle2 size={16}/>{v}</p>)}<h3>Recommendations</h3>{analysis?.recommendations.map((v,i)=><p className="finding" key={i}><ArrowRight size={16}/>{v}</p>)}<div className="note">AI eksternal hanya aktif jika endpoint dan API key dikonfigurasi oleh administrator. Dalam semua kondisi, AI tidak dapat mengubah setpoint atau hasil numerik dari solver.</div></div></Panel>
   </>}
   {page==='Units & Standards'&&<><HeaderTitle title="Units & Engineering Standards" subtitle="Referensi model perhitungan pada TIIS v0.1"/><Panel title="Calculation Basis" icon={BookOpen}><div className="keyTable"><div><span>Cooling capacity</span><b>1 TR = 3.51685284 kW</b></div><div><span>Hydraulic branch</span><b>Darcy–Weisbach + Swamee–Jain</b></div><div><span>Chiller part-load</span><b>Manufacturer Curve / Synthetic PLR</b></div><div><span>Pump speed</span><b>Approximate pump affinity curve</b></div><div><span>Plant optimization</span><b>Discrete enumeration + SciPy SLSQP</b></div><div><span>Fluid</span><b>Water, approximate constant density/viscosity</b></div></div><div className="note">ASHRAE/AHRI menjadi acuan tahap validasi dan spesifikasi data, bukan klaim bahwa seluruh persamaan telah disertifikasi terhadap standar.</div></Panel></>}
   {page==='Data Import / Export'&&<><HeaderTitle title="Data Import / Export" subtitle="Backup data proyek, kurva pompa dan berkas hasil simulasi"/><div className="twoCols"><Panel title="Project JSON" icon={Upload}><p>Impor/export seluruh equipment data dan scenario settings.</p><input aria-label="Import project JSON" type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)importProject(f)}}/><button className="outlineButton" onClick={exportProject}><CloudDownload size={15}/> Export Project JSON</button></Panel><Panel title="Results" icon={Download}><p>PDF berisi ringkasan, operating points, dan dasar interpretasi. CSV berisi data time-series.</p><div className="flex"><button className="outlineButton" onClick={()=>result&&downloadReport(result,'pdf',baseline)}><Download size={15}/> PDF</button><button className="outlineButton" onClick={()=>result&&downloadReport(result,'csv')}><Download size={15}/> CSV</button></div></Panel></div></>}
   {page==='Settings'&&<>
    <div className="tabsRow">
     <button className="tabActive" onClick={()=>setPage('Settings')}>Application Settings</button>
     <button onClick={()=>setPage('Project List')}>Project Management</button>
     <button onClick={()=>setPage('Project Settings')}>Project Settings</button>
     <button onClick={()=>setPage('AI Analysis')}>AI Analysis</button>
     <button onClick={()=>setPage('Units & Standards')}>Units &amp; Standards</button>
     <button onClick={()=>setPage('Data Import / Export')}>Data Import / Export</button>
    </div>
    <HeaderTitle title="Application Settings" subtitle="Informasi versi, konfigurasi API dan status keamanan"/><Panel title="TIIS Platform v0.1" icon={Settings}><div className="keyTable"><div><span>Frontend</span><b>Next.js + TypeScript</b></div><div><span>Backend</span><b>Python FastAPI + SciPy</b></div><div><span>API</span><b>{process.env.NEXT_PUBLIC_TIIS_API_URL || '/api (Next.js Proxy)'}</b></div><div><span>Security</span><b className="dangerText">Local demonstration only · no login</b></div><div><span>AI</span><b>Rule-based interpretation</b></div></div><div className="note"><ShieldCheck size={16}/> Jangan membuka layanan ini ke internet sebelum authentication/authorization, project isolation, TLS, security testing dan backup diterapkan.</div></Panel>
   </>}
   </main>
  </div>
  {showNewProject&&<div className="eqModalBackdrop" onClick={()=>setShowNewProject(false)}>
   <div className="eqModalCard" onClick={e=>e.stopPropagation()}>
    <div className="eqModalHead"><h3>Tambah Project Baru</h3><button className="eqIconBtn" onClick={()=>setShowNewProject(false)}><X size={16}/></button></div>
    <form onSubmit={createNewProject}>
     <div className="eqModalBody">
      <div className="formGrid">
       <Field label="Nama Project"><input required placeholder="Contoh: Office Tower B · Jakarta" value={newProjForm.name} onChange={e=>setNewProjForm({...newProjForm,name:e.target.value})}/></Field>
       <Field label="Template Konfigurasi">
        <select value={newProjForm.template} onChange={e=>{
         const t=e.target.value;
         const presetLoad=t==='office'?1500:t==='hospital'?1200:t==='datacenter'?2400:plant.design_load_tr;
         setNewProjForm({...newProjForm,template:t,design_load_tr:presetLoad});
        }}>
         <option value="clone">Clone Active Plant ({plant.name})</option>
         <option value="office">Office Tower Standard (3 Chillers)</option>
         <option value="hospital">Hospital 24/7 (3 Chillers)</option>
         <option value="datacenter">Data Center (4 Chillers)</option>
        </select>
       </Field>
       <NumberField label="Design Load (TR)" value={newProjForm.design_load_tr} onChange={v=>setNewProjForm({...newProjForm,design_load_tr:v})}/>
       <NumberField label="Wet Bulb (°C)" value={newProjForm.wet_bulb_c} step={0.1} onChange={v=>setNewProjForm({...newProjForm,wet_bulb_c:v})}/>
       <NumberField label="CHW Design ΔT (°C)" value={newProjForm.design_delta_t_c} step={0.1} onChange={v=>setNewProjForm({...newProjForm,design_delta_t_c:v})}/>
       <NumberField label="Tarif Listrik (Rp/kWh)" value={newProjForm.tariff_idr_kwh} onChange={v=>setNewProjForm({...newProjForm,tariff_idr_kwh:v})}/>
      </div>
      <div className="uploadBox" style={{marginTop:12}}>
       <div className="flex"><Upload size={16}/><strong>Atau Import File Project JSON dari Laptop</strong></div>
       <small>Pilih file <code>.json</code> (contoh: <code>jac_annex_tower.json</code>) untuk langsung masuk ke database.</small>
       <input aria-label="Import project JSON from modal" type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)importProject(f)}}/>
      </div>
     </div>
     <div className="eqModalFoot">
      <button type="button" className="outlineButton" onClick={()=>setShowNewProject(false)}>Batal</button>
      <button type="submit" className="primaryButton" disabled={isBusy}><Plus size={14}/> Buat &amp; Simpan Project</button>
     </div>
    </form>
   </div>
  </div>}
 </div>;
}
