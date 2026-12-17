// TEMPORARY (letter pop-up PR review only): screenshots for the PR, printed
// into the job log as base64 so they can be read back. Removed before merge.
// usage: node shots.mjs <distDir> <before|after> <outDir>
import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const [dist,mode,out]=process.argv.slice(2);
const port=mode==='before'?8790:8791;
const origin='http://127.0.0.1:'+port;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',dist],{stdio:'ignore'});
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break;}catch{}await wait(100);}
async function pick(p,touch){
 const v=await p.locator('#viewport canvas').boundingBox();
 for(const fy of [.5,.45,.55,.4,.6])for(const fx of [.5,.42,.58,.34,.66,.27,.73,.2,.8]){
  const x=v.x+v.width*fx,y=v.y+v.height*fy;
  if(touch)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
  await wait(200);
  const picked=await p.evaluate(()=>!!document.querySelector('#letterMenu:not([hidden])')||!document.querySelector('#selectionTools')?.hidden);
  if(picked)return true;
 }
 return false;
}
const cases=[['desktop',1440,900,false,'light'],['desktop',1440,900,false,'dark'],['phone',390,844,true,'light'],['phone',390,844,true,'dark']];
for(const [name,width,height,touch,theme] of cases){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,colorScheme:theme,deviceScaleFactor:touch?2:1});
 const p=await ctx.newPage();p.setDefaultTimeout(20000);
 await p.goto(origin+'/');
 await p.locator('[data-intent=led]').click();
 await p.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
 await p.locator('#textInput').fill('OPEN');
 if(await p.locator('[data-start=skip]').isVisible())await p.locator('[data-start=skip]').click();
 await p.evaluate(t=>{const s=document.querySelector('#themeSelect');if(s&&[...s.options].some(o=>o.value===t)){s.value=t;s.dispatchEvent(new Event('change',{bubbles:true}));}},theme);
 if(touch)await p.evaluate(()=>window.__simpleShell?.setPanelHidden?.(true));
 await wait(600);
 const ok=await pick(p,touch);
 console.log(name,theme,mode,'picked',ok);
 await wait(400);
 const tag=`${mode}-${name}-${theme}`;
 await p.screenshot({path:`${out}/${tag}-1-letter.png`});
 if(mode==='after'&&ok)try{
  await p.locator('#letterMenu [data-lm="faces"]').click();
  await p.locator('#letterFaces').waitFor();
  await p.locator('[data-lf-group="face"][data-mode="glass"]').click();
  await p.locator('[data-lf-group="shell"][data-mode="glass"]').click();
  await wait(400);
  await p.screenshot({path:`${out}/${tag}-2-see-through.png`});
  await p.locator('[data-lf-group="face"][data-mode="hide"]').click();
  await p.locator('[data-lf-group="shell"][data-mode="show"]').click();
  await wait(400);
  await p.screenshot({path:`${out}/${tag}-3-front-hidden.png`});
  await p.locator('#letterFaces [data-lf-close]').click();
  await p.locator('#letterMenu [data-lm-tool="scale"]').click();
  await wait(600);
  await p.screenshot({path:`${out}/${tag}-4-resize-tool.png`});
 }catch(e){console.log('SHOTFAIL',tag,e.message.split('\n')[0]);process.exitCode=1;}
 await ctx.close();
}
await browser.close();server.kill();
for(const f of (await readdir(out)).sort()){
 const b64=(await readFile(`${out}/${f}`)).toString('base64');
 console.log(`=====SHOT ${f}=====`);
 for(let i=0;i<b64.length;i+=4000)console.log('SHOTDATA '+b64.slice(i,i+4000));
 console.log(`=====END ${f}=====`);
}
