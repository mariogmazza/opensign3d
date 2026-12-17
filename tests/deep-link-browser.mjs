// Links from the landing page: #text=… opens the editor with those words,
// #project=… opens an editable sample. Both skip the welcome screen.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const server=spawn('python3',['-m','http.server','8769','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
const base='http://127.0.0.1:8769/';
const b64=s=>Buffer.from(s,'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const sample={format:'opensign3d',version:1,text:'WORKSHOP',font:'lib:BlackOpsOne-Regular.ttf',target:'laser',height:90,depth:6,wall:2.4,baseT:3,faceT:2,tolerance:.3,spacing:6,ledIntensity:.7,targetWidth:null,colors:{shell:'#30383e',base:'#30383e',face:'#f2a93b'},ledColor:'#ffdfad',sheet:{w:600,h:400,gap:6},letterEdits:[]};
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch({headless:true,executablePath:process.env.QA_CHROMIUM||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[];
 const open=async(hash,ui='')=>{const ctx=await browser.newContext({viewport:{width:1280,height:900}});const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base+ui+hash);await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled,null,{timeout:60000});return page;};
 const draft=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')));
 // Words, simple layout.
 let page=await open('#text='+encodeURIComponent("Joe's Bakery"));
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')||'{}').text==="Joe's Bakery");
 assert.equal(await page.locator('#textInput').inputValue(),"Joe's Bakery");
 assert.ok(await page.locator('#safeLaunch').isHidden(),'welcome screen is skipped');
 assert.equal(new URL(page.url()).hash,'','link is cleared from the address bar');
 await page.context().close();
 // Sample project, simple layout.
 page=await open('#project='+b64(JSON.stringify(sample)));
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')||'{}').text==='WORKSHOP');
 const d=await draft(page);assert.equal(d.target,'laser');assert.equal(d.font,'lib:BlackOpsOne-Regular.ttf');assert.equal(d.height,90);
 await page.context().close();
 // Classic layout also honours the link.
 page=await open('#text=HELLO','?ui=classic');
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')||'{}').text==='HELLO');
 assert.ok(await page.locator('#safeLaunch').isHidden());
 await page.context().close();
 // A broken sample link still opens a working editor.
 page=await open('#project='+b64('{"format":"other"}'));
 assert.equal(await page.locator('#saveProject').isDisabled(),false);
 await page.context().close();
 // No link: the welcome screen still shows.
 const ctx=await browser.newContext();page=await ctx.newPage();await page.goto(base);
 await page.locator('.s-welcome').waitFor();assert.ok(await page.locator('#safeLaunch').isVisible());
 await ctx.close();
 assert.deepEqual(errors,[]);
 console.log('Deep-link browser test passed.');
}finally{await browser?.close();server.kill();}
