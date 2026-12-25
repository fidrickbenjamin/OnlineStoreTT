import {fail,integer} from './rules.js';
export const WELCOME_KEYS=['marketplace','food','convenience','hardware','services','ride','delivery'];
export function normalizeWelcomeCovers(rows){
 if(!Array.isArray(rows)||rows.length!==WELCOME_KEYS.length||new Set(rows.map(r=>r?.key)).size!==WELCOME_KEYS.length)fail('Provide each of the seven welcome destinations once.');
 return rows.map(r=>{
  if(!WELCOME_KEYS.includes(r?.key)||!['default','custom','icon'].includes(r.mode))fail('Choose a valid destination and cover style.');
  let url='';
  if(r.mode==='custom'){
   if(typeof r.url!=='string'||r.url.length>1200)fail('Use an image link below 1,200 characters.');
   try{const u=new URL(r.url);if(u.protocol!=='https:'||u.username||u.password||!u.hostname)throw Error();url=u.href;}catch{fail('Custom covers must use a public HTTPS image URL.');}
  }
  return {key:r.key,mode:r.mode,url,focusX:integer(r.focusX??50,0,100),focusY:integer(r.focusY??50,0,100)};
 });
}
export function welcomePresentation(settings){return WELCOME_KEYS.map(key=>{
 const saved=settings?.welcomeCovers?.find(r=>r.key===key);
 try{return normalizeWelcomeCovers(WELCOME_KEYS.map(k=>k===key?{...saved,key}:{key:k,mode:'default'})).find(r=>r.key===key);}catch{return {key,mode:'default',url:'',focusX:50,focusY:50};}
});}
