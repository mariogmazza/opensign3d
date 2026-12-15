// Font metadata and local private font storage. Never upload user font bytes.
export const MAX_FONT_BYTES=5*1024*1024, MAX_LOCAL_BYTES=30*1024*1024, MAX_LOCAL_FONTS=32;
export const LOCAL_ADDITIONS=[["poppins","Poppins-Bold.ttf","Poppins Bold"],["bebasneue","BebasNeue-Regular.ttf","Bebas Neue"],["pacifico","Pacifico-Regular.ttf","Pacifico"],["audiowide","Audiowide-Regular.ttf","Audiowide"],["abrilfatface","AbrilFatface-Regular.ttf","Abril Fatface"],["blackopsone","BlackOpsOne-Regular.ttf","Black Ops One"],["barlow","Barlow-Black.ttf","Barlow Black"],["greatvibes","GreatVibes-Regular.ttf","Great Vibes"],["dmserifdisplay","DMSerifDisplay-Regular.ttf","DM Serif Display"]];
export const OFFLINE_CATALOG=new Map(LOCAL_ADDITIONS.map(([family,file])=>['gf:ofl/'+family+'/'+file,file]));
export const BUNDLED=[
 ['default','Helvetiker Bold'],['lib:Anton-Regular.ttf','Anton'],['lib:ArchivoBlack-Regular.ttf','Archivo Black'],['lib:Bungee-Regular.ttf','Bungee'],['lib:AlfaSlabOne-Regular.ttf','Alfa Slab One'],['lib:LilitaOne-Regular.ttf','Lilita One'],['lib:LuckiestGuy-Regular.ttf','Luckiest Guy'],['lib:PassionOne-Black.ttf','Passion One Black'],['lib:Righteous-Regular.ttf','Righteous']
].map(([id,name])=>({id,name,category:'Bundled · offline'})).concat(LOCAL_ADDITIONS.map(([family,file,name])=>({id:'lib:'+file,name,category:'Bundled · offline',localLicense:'fonts/licenses/'+family+'-OFL.txt',license:'OFL-1.1'})));
export const validFontID=id=>typeof id==='string'&&(BUNDLED.some(f=>f.id===id)||/^custom:[a-f0-9]{64}$/.test(id)||/^gf:(ofl|apache|ufl)\/[a-z0-9]+\/(?:static\/)?[A-Za-z0-9_.,\[\]-]+\.ttf$/.test(id));
export const normalize=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'');
export function fontMatches(entry,query){return query.trim().split(/\s+/).every(q=>normalize(entry.name+' '+(entry.family||'')+' '+(entry.category||'')).includes(normalize(q)));}
let catalogPromise;
export function getCatalog(){
 if(!catalogPromise)catalogPromise=fetch('fonts/catalog.json').then(r=>{if(!r.ok)throw Error('Font catalog unavailable.');return r.json();}).then(c=>{
  if(!/^[a-f0-9]{40}$/.test(c.revision)||!Array.isArray(c.entries))throw Error('Invalid catalog.');
  const entries=c.entries.filter(f=>validFontID(f.id)&&f.id==='gf:'+f.path&&f.bytes<=MAX_FONT_BYTES&&f.bytes>0&&typeof f.licensePath==='string'&&/^(ofl|apache|ufl)\/[a-z0-9]+\/[A-Za-z0-9_.-]+$/.test(f.licensePath));
  return {revision:c.revision,entries,byID:new Map(entries.map(f=>[f.id,f]))};
 }).catch(e=>{catalogPromise=null;throw e;});
 return catalogPromise;
}
export function upstreamURL(revision,path){
 return 'https://raw.githubusercontent.com/google/fonts/'+revision+'/'+path.split('/').map(encodeURIComponent).join('/');
}
export async function fetchFont(url,expected){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const res=await fetch(url,{signal:controller.signal});if(!res.ok)throw Error('Font download failed (HTTP '+res.status+').');
  const size=Number(res.headers.get('content-length'));if(size>MAX_FONT_BYTES)throw Error('Font exceeds 5 MB.');
  const data=await res.arrayBuffer();if(!data.byteLength||data.byteLength>MAX_FONT_BYTES||(expected&&data.byteLength!==expected))throw Error('Unexpected font file size.');
  return data;
 }finally{clearTimeout(timer);}
}
let dbPromise;
function db(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('opensign3d-private-fonts',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('fonts',{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Font storage blocked.'));
 }).catch(e=>{dbPromise=null;throw e;});
 return dbPromise;
}
async function transaction(mode,fn){
 const database=await db();return new Promise((resolve,reject)=>{
  const tx=database.transaction('fonts',mode),req=fn(tx.objectStore('fonts'));
  tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error||req.error);tx.onabort=()=>reject(tx.error||Error('Font storage transaction aborted.'));
 });
}
export async function listCustom(){const rows=await transaction('readonly',s=>s.getAll());return rows.map(({id,name,bytes})=>({id,name,bytes,category:'My fonts · local'}));}
export const getCustom=id=>transaction('readonly',s=>s.get(id));
export async function storeCustom(name,buffer){
 if(!buffer.byteLength||buffer.byteLength>MAX_FONT_BYTES)throw Error('Choose a font up to 5 MB.');
 const sig=new Uint8Array(buffer,0,Math.min(4,buffer.byteLength)),tag=String.fromCharCode(...sig);
 if(tag!=='OTTO'&&tag!=='wOFF'&&tag!=='true'&&!(sig[0]===0&&sig[1]===1&&sig[2]===0&&sig[3]===0))throw Error('Use a TTF, OTF or WOFF font (not WOFF2 or a font collection).');
 if(!globalThis.crypto?.subtle)throw Error('Custom fonts require HTTPS or localhost.');
 const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const id='custom:'+hash,existing=await getCustom(id);if(existing)return existing;
 const all=await listCustom();if(all.length>=MAX_LOCAL_FONTS||all.reduce((n,f)=>n+f.bytes,0)+buffer.byteLength>MAX_LOCAL_BYTES)throw Error('My fonts storage limit reached. Remove unused fonts first.');
 const row={id,name:String(name).slice(0,120),bytes:buffer.byteLength,buffer};
 await transaction('readwrite',s=>s.put(row));return row;
}
export const deleteCustom=id=>transaction('readwrite',s=>s.delete(id));
