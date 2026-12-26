// El proyecto público no utiliza un cliente con permisos de escritura.
// Únicas solicitudes a Supabase: GET de tablas permitidas y POST de inicio de sesión.
import {tables} from './common.js';
const BASE='https://clcanzjoizstngpxyzwi.supabase.co';
const KEY='sb_publishable_IPEumrZLWeEg4pztgIoF5g_ZaI41Km-';
const DEMO_EMAIL='micuentadepruebas555@gmail.com';
const DEMO_UID='90448851-ae51-45d1-b6bd-25da713f9b62';
const headers={apikey:KEY,Accept:'application/json'};

export async function readTable(table){
  if(!tables.includes(table))throw Error('Tabla no permitida');
  const rows=[];
  for(let offset=0;;offset+=1000){
    const endpoint=new URL(BASE+'/rest/v1/'+table);
    endpoint.searchParams.set('select','*');
    endpoint.searchParams.set('order','id.asc');
    endpoint.searchParams.set('limit','1000');
    endpoint.searchParams.set('offset',String(offset));
    const response=await fetch(endpoint,{method:'GET',headers,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('No se pudo consultar '+table+' ('+response.status+')');
    const page=await response.json();
    if(!Array.isArray(page))throw Error('Respuesta inválida de '+table);
    rows.push(...page);
    if(page.length<1000)break;
  }
  return rows;
}

export async function verifyDemoLogin(email,password){
  if(String(email).trim().toLowerCase()!==DEMO_EMAIL)throw Error('Utiliza la cuenta de demostración '+DEMO_EMAIL+'.');
  const response=await fetch(BASE+'/auth/v1/token?grant_type=password',{
    method:'POST',headers:{...headers,'Content-Type':'application/json'},
    credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),
    body:JSON.stringify({email:DEMO_EMAIL,password})
  });
  if(!response.ok)throw Error('No se pudo ingresar. Comprueba la contraseña de demostración.');
  const result=await response.json();
  if(result.user?.id!==DEMO_UID||result.user?.email?.toLowerCase()!==DEMO_EMAIL)
    throw Error('Esta cuenta no corresponde a la demostración autorizada.');
  // No se guarda ni utiliza el token devuelto. Todas las lecturas usan la clave pública.
  return true;
}
