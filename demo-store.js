import {tables} from './common.js';
import {readTable} from './supabaseClient.js';

const DB='andes-travel-publico-v1';
const KEY='andes-travel-publico-v1-change';
const SESSION='andes-travel-publico-v1-login';
const singles=new Set(['configuracion','portada','presentacion','sobre_nosotros']);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const blank=()=>({cache:{},patches:{},syncedAt:0});
const copy=v=>structuredClone(v);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let dbPromise,refreshPromise;
import {mediaUrls as urls} from './media-refs.js';
function db(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB,1);
    req.onupgradeneeded=()=>{req.result.createObjectStore('state');req.result.createObjectStore('media');};
    req.onsuccess=()=>{const d=req.result;d.onversionchange=()=>{d.close();dbPromise=null;};resolve(d)};
    req.onerror=()=>{dbPromise=null;reject(req.error||Error('No se pudo abrir el almacenamiento local.'))};
    req.onblocked=()=>{dbPromise=null;reject(Error('Cierra las otras pestañas de AndesTravel y recarga.'))};
  });
  return dbPromise;
}
function reqResult(r){return new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function completed(tx){return new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=tx.onerror=()=>rej(tx.error||Error('No se pudieron guardar los cambios locales.'))})}
async function state(){
  const d=await db();return (await reqResult(d.transaction('state').objectStore('state').get('main')))||blank();
}
// Lectura-modificación-escritura atómica, incluso con varias pestañas abiertas.
async function change(fn,clearFiles=false){
  const d=await db(),tx=d.transaction(clearFiles?['state','media']:['state'],'readwrite');
  const done=completed(tx),s=tx.objectStore('state');
  let output, failure;
  const req=s.get('main');
  req.onsuccess=()=>{try{const value=req.result||blank();output=fn(value);s.put(value,'main');if(clearFiles)tx.objectStore('media').clear()}catch(e){failure=e;tx.abort()}};
  try{await done}catch(e){throw failure||e}
  return output;
}
function notify(){try{localStorage.setItem(KEY,crypto.randomUUID())}catch{}}
export function onDemoChange(fn){window.addEventListener('storage',e=>{if(e.key===KEY)fn()})}
export function hasDemoSession(){try{return sessionStorage.getItem(SESSION)==='yes'}catch{return false}}
export function openDemoSession(){sessionStorage.setItem(SESSION,'yes')}
export function closeDemoSession(){sessionStorage.removeItem(SESSION)}

async function refresh(){
  if(!refreshPromise)refreshPromise=(async()=>{
    const outcomes=await Promise.allSettled(tables.map(readTable));
    const failed=outcomes.flatMap((r,i)=>r.status==='rejected'?[tables[i]]:[]);
    if(failed.length){
      // Nunca reemplazar una instantánea consistente por datos parciales.
      return {warning:'No se pudo sincronizar: '+failed.join(', ')+'. Se conserva la última copia disponible.'};
    }
    await change(s=>{s.cache=Object.fromEntries(tables.map((t,i)=>[t,outcomes[i].value]));s.syncedAt=Date.now()});
    return {warning:''};
  })().finally(()=>refreshPromise=null);
  return refreshPromise;
}
async function loadMedia(){
  const d=await db(),s=d.transaction('media').objectStore('media');
  const [keys,blobs]=await Promise.all([reqResult(s.getAllKeys()),reqResult(s.getAll())]);
  const current=new Set(keys);
  for(const [k,v] of urls)if(!current.has(k)){URL.revokeObjectURL(v);urls.delete(k)}
  keys.forEach((k,i)=>{if(!urls.has(k))urls.set(k,URL.createObjectURL(blobs[i]))});
}
export function mergeDemo(s){
  const result={};
  for(const t of tables){
    const map=new Map((s.cache[t]||[]).map(r=>[String(r.id),copy(r)]));
    for(const [id,p] of Object.entries(s.patches[t]||{})){
      if(p.kind==='delete')map.delete(id);
      else if(p.kind==='new')map.set(id,copy(p.fields));
      else if(p.kind==='edit'&&map.has(id))map.set(id,{...map.get(id),...copy(p.fields)});
    }
    result[t]=[...map.values()];
  }
  // Reproduce ON DELETE SET NULL para eliminaciones locales, no para registros
  // ocultos por el administrador principal (que pueden volver a publicarse).
  const deleted=(t,id)=>s.patches[t]?.[String(id)]?.kind==='delete';
  for(const r of [...result.destinos,...result.paquetes_turisticos]){
    if(r.categoria_id&&deleted('categorias',r.categoria_id))r.categoria_id=null;
    if(r.destino_id&&deleted('destinos',r.destino_id))r.destino_id=null;
  }
  return result;
}
export async function loadDemo({sync=true}={}){
  const {warning}=sync?await refresh():{warning:''};
  const s=await state();
  if(!s.syncedAt)throw Error('No hay una copia inicial de AndesTravel. Conéctate a internet y recarga.');
  await loadMedia();
  return {data:mergeDemo(s),warning,syncedAt:s.syncedAt};
}
function defaults(t){
  const now=new Date().toISOString();
  if(t==='categorias'||t==='carrusel_portada')return {activo:true,orden:0,creado_en:now};
  if(t==='destinos')return {activo:true,destacado:false,orden:0,fotos:[],actividades:[],creado_en:now,actualizado_en:now};
  if(t==='paquetes_turisticos')return {activo:true,destacado:false,orden:0,fotos:[],itinerario:[],incluye:[],no_incluye:[],recomendaciones:[],creado_en:now,actualizado_en:now};
  if(t==='configuracion')return {nombre_empresa:'AndesTravel',tema:'pino',actualizado_en:now};
  if(t==='sobre_nosotros')return {titulo:'Sobre nosotros',fotos:[],activo:true,actualizado_en:now};
  if(t==='presentacion')return {titulo:'Tu próxima aventura comienza aquí',descripcion:'',activo:true,actualizado_en:now};
  return {titulo:'Descubre Ecuador',color_fondo:'#164734',actualizado_en:now};
}
function validate(t,row,data){
  if(['categorias','destinos','paquetes_turisticos'].includes(t)&&!String(row.nombre||'').trim())throw Error('El nombre es obligatorio.');
  if(t==='categorias'&&data.categorias.some(r=>r.id!==row.id&&r.nombre===row.nombre))throw Error('Ya existe una categoría con ese nombre.');
  if(t==='carrusel_portada'&&!row.imagen_url)throw Error('Selecciona una imagen para el carrusel.');
  if(['portada','presentacion','sobre_nosotros'].includes(t)&&!String(row.titulo||'').trim())throw Error('El título es obligatorio.');
  if(own(row,'precio')&&row.precio!==null&&(!Number.isFinite(row.precio)||row.precio<0))throw Error('El precio debe ser mayor o igual a cero.');
  if(own(row,'orden')&&!Number.isInteger(row.orden))throw Error('El orden debe ser un número entero.');
}
export async function saveDemo(t,id,fields){
  if(!tables.includes(t))throw Error('Tabla no permitida');
  await change(s=>{
    if(!s.syncedAt)throw Error('Sincroniza los datos antes de editar.');
    const data=mergeDemo(s),key=singles.has(t)?1:(id||crypto.randomUUID());
    const old=data[t].find(r=>r.id===key);
    if(id&&!old&&!singles.has(t))throw Error('El registro ya no está disponible.');
    const row={...(old||defaults(t)),...copy(fields),id:key};
    validate(t,row,data);
    const p=s.patches[t]??={};
    const base=(s.cache[t]||[]).find(r=>r.id===key);
    const previous=p[String(key)];
    if(!base||previous?.kind==='new')p[String(key)]={kind:'new',fields:row};
    else{
      const diff={...(previous?.kind==='edit'?previous.fields:{})};
      for(const [k,v] of Object.entries(fields))if(k!=='id'){if(equal(v,base[k]))delete diff[k];else diff[k]=copy(v)}
      if(Object.keys(diff).length)p[String(key)]={kind:'edit',fields:diff};else delete p[String(key)];
    }
  });notify();
}
export async function deleteDemo(t,id){
  if(!tables.includes(t)||singles.has(t))throw Error('No se puede eliminar este registro.');
  await change(s=>{
    const p=s.patches[t]??={};
    if(p[String(id)]?.kind==='new'){
      // Dejar tombstone para aplicar SET NULL a las referencias locales.
      p[String(id)]={kind:'delete'};
    }else p[String(id)]={kind:'delete'};
  });notify();
}
const accepted={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm'};
export async function storeMedia(file,{background=false,bucket}={}){
  if(!file||file.size===0||file.size>5*1024*1024)throw Error('Selecciona un archivo de hasta 5 MiB.');
  const ext=accepted[file.type];
  if(!ext||(ext==='gif'&&bucket==='turismo-destinos')||(['mp4','webm'].includes(ext)&&!background))throw Error('Formato no permitido para este campo.');
  const ref='demo-media:'+crypto.randomUUID()+'.'+ext;
  const d=await db(),tx=d.transaction('media','readwrite'),done=completed(tx);
  tx.objectStore('media').put(file,ref);await done;
  urls.set(ref,URL.createObjectURL(file));return ref;
}
export async function resetDemo(){
  await change(s=>{s.patches={}},true);
  for(const v of urls.values())URL.revokeObjectURL(v);
  urls.clear();notify();
}
