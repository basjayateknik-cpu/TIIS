import type {EquipmentCatalogItem,EquipmentStatus} from './types';

function getRoot():string{
 const configured=process.env.NEXT_PUBLIC_TIIS_API_URL??'';
 if(typeof window!=='undefined'&&window.location.protocol==='https:'&&configured.startsWith('http://')){
  return '';
 }
 return configured;
}
export async function api<T>(route:string, body?:unknown, method?:string):Promise<T>{
 const res=await fetch(`${getRoot()}${route}`,{
  method:method||(body===undefined?'GET':'POST'),
  headers: body===undefined?undefined:{'Content-Type':'application/json'},
  body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'
 });
 if(!res.ok){const err=await res.text();throw new Error(`API ${res.status}: ${err.slice(0,300)}`)}
 return res.json() as Promise<T>;
}
export async function downloadReport(result:unknown,ext:'pdf'|'csv',baseline?:unknown){
 const body=ext==='pdf'&&baseline?{result,baseline}:result;
 const response=await fetch(`${getRoot()}/api/reports/${ext}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw Error(await response.text());
 const blob=await response.blob();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`TIIS_Simulation_Report.${ext}`;a.click();URL.revokeObjectURL(url);
}
export async function uploadPumpCurve(file:File){
 const f=new FormData();f.append('file',file);
 const res=await fetch(`${getRoot()}/api/equipment/pump-curve-csv`,{method:'POST',body:f});
 if(!res.ok)throw new Error(await res.text());return res.json() as Promise<{points:{flow_m3h:number;head_m:number;efficiency_pct:number}[]}>;
}
export async function uploadChillerCurve(file:File){
 const f=new FormData();f.append('file',file);
 const res=await fetch(`${getRoot()}/api/equipment/chiller-curve-csv`,{method:'POST',body:f});
 if(!res.ok)throw new Error(await res.text());return res.json() as Promise<{points:{load_pct:number;kw?:number|null;kw_per_tr?:number|null}[]}>;
}
export function fetchEquipmentCatalog(){
 return api<EquipmentCatalogItem[]>('/api/equipment/catalog');
}
export function createEquipmentModel(item:EquipmentCatalogItem){
 return api<EquipmentCatalogItem>('/api/equipment/catalog',item,'POST');
}
export function updateEquipmentModel(item:EquipmentCatalogItem){
 return api<EquipmentCatalogItem>(`/api/equipment/catalog/${encodeURIComponent(item.id)}`,item,'PUT');
}
export function deleteEquipmentModel(id:string){
 return api<{deleted:string}>(`/api/equipment/catalog/${encodeURIComponent(id)}`,undefined,'DELETE');
}
export function duplicateEquipmentModel(id:string){
 return api<EquipmentCatalogItem>(`/api/equipment/catalog/${encodeURIComponent(id)}/duplicate`,{},'POST');
}
export function updateEquipmentStatus(id:string,status:EquipmentStatus,note=''){
 return api<EquipmentCatalogItem>(`/api/equipment/catalog/${encodeURIComponent(id)}/status`,{status,note},'POST');
}
