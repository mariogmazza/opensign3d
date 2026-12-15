import {STEPS,assess} from './guide-checks.js';
// Optional in-context guide, independent of the rendering loop.
export function createGuide({snapshot,navigate}){
 const $=id=>document.getElementById(id),host=$('guideCard'),toggle=$('guideToggle');
 let active=false,step=0,confirmed=new Map(),lastKey='',checks=[];
 const signature=(s,i)=>JSON.stringify([s.keys?.slice(0,i+1),checks[i]]);
 function refresh(){
  if(!active)return;
  const s=snapshot();checks=assess(s);
  const current=checks[step];
  if(!s.pending)for(let i=0;i<STEPS.length;i++)if(confirmed.has(i)&&confirmed.get(i)!==signature(s,i))confirmed.delete(i);
  const key=JSON.stringify([step,checks,[...confirmed.keys()]]);
  if(key===lastKey)return;lastKey=key;
  $('guideTitle').textContent=STEPS[step].title;
  $('guideTip').textContent=STEPS[step].tip;
  $('guideStatus').textContent=({ready:'Ready to review: ',warning:'Check: ',error:'Needs attention: ',wait:''})[current.level]+current.message;$('guideStatus').dataset.level=current.level;
  $('guideAction').textContent=STEPS[step].action;
  $('guideProgress').textContent=(step+1)+' of '+STEPS.length+' · '+confirmed.size+' reviewed';
  $('guideBack').disabled=step===0;
  $('guideNext').disabled=['error','wait'].includes(current.level);
  $('guideNext').textContent=step===STEPS.length-1?(current.level==='warning'?'Acknowledge & finish':'Finish review'):current.level==='warning'?'Review & continue':'Next step';
  for(const button of host.querySelectorAll('[data-guide-step]')){
   const i=Number(button.dataset.guideStep),reviewed=confirmed.has(i),level=checks[i].level;
   button.dataset.level=reviewed?'reviewed':level;
   button.setAttribute('aria-label',STEPS[i].label+' — '+(reviewed?'reviewed':level==='error'?'needs attention':level==='warning'?'check warning':level==='wait'?'updating':'ready to review'));
   if(i===step)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');
   button.querySelector('.guide-step-icon').textContent=reviewed?'✓':level==='error'?'!':level==='warning'?'!':String(i+1);
  }
 }
 function go(i,open=true){step=Math.max(0,Math.min(STEPS.length-1,i));lastKey='';refresh();if(open)navigate(STEPS[step].id);}
 function setOpen(value){active=value;host.hidden=!value;toggle.setAttribute('aria-expanded',String(value));toggle.setAttribute('aria-pressed',String(value));lastKey='';refresh();}
 function start(){confirmed.clear();step=0;setOpen(true);}
 toggle.addEventListener('click',()=>setOpen(!active));
 $('guideClose').addEventListener('click',()=>{setOpen(false);toggle.focus();});
 $('guideRestart').addEventListener('click',()=>{start();$('guideAction').focus();});
 $('guideAction').addEventListener('click',()=>navigate(STEPS[step].id));
 $('guideBack').addEventListener('click',()=>go(step-1));
 $('guideNext').addEventListener('click',()=>{
  const s=snapshot();checks=assess(s);if(['error','wait'].includes(checks[step].level)){refresh();return;}
  confirmed.set(step,signature(s,step));lastKey='';
  if(step===STEPS.length-1){refresh();navigate('exportCard');$('guideStatus').textContent='Review complete for this step. Use the export button to download; verify the file externally.';return;}
  go(step+1);
 });
 for(const btn of host.querySelectorAll('[data-guide-step]'))btn.addEventListener('click',()=>go(Number(btn.dataset.guideStep)));
 return {refresh,start,open:()=>setOpen(true),showExport:()=>{setOpen(true);go(STEPS.length-1,false);},isOpen:()=>active};
}
