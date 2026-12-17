// Launch without creating a WebGL context; recovery and download work independently of Three.js.
import { hasDeepLink } from './deep-link.js';
const KEY='opensign3d-text-draft-v1', BACKUP=KEY+'-recovery';
const $=id=>document.getElementById(id);
function stored(){try{return localStorage.getItem(KEY)||localStorage.getItem(BACKUP);}catch{return null;}}
const draft=stored();
$('resumeDraft').disabled=!draft;
$('downloadDraft').disabled=!draft;
$('downloadDraft').hidden=!draft;
$('downloadDraft').addEventListener('click',()=>{
 const raw=stored();if(!raw)return;
 const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='opensign3d-recovery.os3d';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
function noWebGL(){
 try{const c=document.createElement('canvas');const gl=c.getContext('webgl2')||c.getContext('webgl');if(gl){gl.getExtension('WEBGL_lose_context')?.loseContext();return false;}return true;}
 catch{return true;}
}
let starting=false;
async function start(resume){
 if(starting)return;
 if(!resume&&draft){
  try{localStorage.setItem(BACKUP,draft);}
  catch{$('launchMessage').textContent='Could not back up the saved design. Download it first, then resume instead of overwriting it.';return;}
 }
 if(resume&&draft){try{if(!localStorage.getItem(KEY))localStorage.setItem(KEY,draft);}catch{}}
 starting=true;window.__os3dResumeDraft=resume;
 $('startFresh').disabled=true;$('resumeDraft').disabled=true;
 document.body.classList.add('studio-started');$('safeLaunch').hidden=true;
 try{await import('./app.js');}
 catch(err){console.error(err);document.body.classList.remove('studio-started');$('safeLaunch').hidden=false;$('helpOverlay').hidden=true;
  // Only after a failure, check whether the browser has 3D graphics at all, so the message says what to do.
  $('launchMessage').textContent=noWebGL()
   ?'This browser has 3D graphics (WebGL) switched off, so the editor cannot start. Turn on hardware acceleration in the browser settings, or open this page in Chrome, Edge, Firefox or Safari. Your saved design can still be downloaded.'
   :'The editor could not initialize. Close this page; the saved-design download is still available. Do not repeatedly retry if the computer is unstable.';}
}
$('startFresh').addEventListener('click',()=>start(false));
$('resumeDraft').addEventListener('click',()=>start(true));
// A link with words or a sample skips the start screen. The simple layout handles its own start.
if(hasDeepLink()&&!document.body.classList.contains('simple-ui'))start(false);
