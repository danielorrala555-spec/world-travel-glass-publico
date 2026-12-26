import {localMediaUrl,isLocalMedia} from './media-refs.js';
export const tables=['categorias','destinos','paquetes_turisticos','portada','configuracion','sobre_nosotros','carrusel_portada','presentacion'];
export const $=id=>document.getElementById(id);
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function url(v){try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)?esc(u.href):''}catch{return ''}}
export const rawMediaUrl=v=>{if(isLocalMedia(v))return localMediaUrl(v);try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
export const mediaUrl=v=>esc(rawMediaUrl(v));
export const photo=(v,t)=>mediaUrl(v)?`<img src="${mediaUrl(v)}" alt="${esc(t)}">`:`<div class="placeholder">${esc(t)}</div>`;

export function isVideo(v){if(isLocalMedia(v))return /\.(mp4|webm)$/.test(v);try{return /\.(mp4|webm)$/i.test(new URL(v).pathname)}catch{return false}}
