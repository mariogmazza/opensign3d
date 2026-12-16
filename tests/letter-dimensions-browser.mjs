import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import JSZip from 'jszip';

const origin='http://127.0.0.1:8767';
const server=spawn('python3',['-m','http.server','8767','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
let browser;
const dims={depth:24,wall:3.2,baseT:4,faceT:2};
const draftKey='opensign3d-text-draft-v1';
function zBounds(xml) {
 const z=[...xml.matchAll(/<vertex x="[^"]+" y="[^"]+" z="([^"]+)"\/>/g)].map(m=>Number(m[1]));
 assert.ok(z.length>=4);
 return [Math.min(...z),Math.max(...z)].map(n=>Math.round(n*100)/100);
}
async function modelXml(bytes) {
 return (await JSZip.loadAsync(bytes)).file('3D/3dmodel.model').async('string');
}
try {
 for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,executablePath:process.env.QA_CHROMIUM||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:1000}});
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const draft=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftKey);
 const waitDepth=(key,value)=>page.waitForFunction(([key,value])=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1'))?.letterEdits?.[0]?.dimensions?.[key]===value,[key,value]);
 const field=async(id,value)=>{const input=page.locator('#'+id);await input.fill(String(value));await input.press('Tab');};
 const select=async(i)=>{await page.locator('#layersList .layer-head').nth(i).click();};
 const details=page.locator('.letter-dimensions');
 const expand=async()=>{if(await details.getAttribute('open')===null)await details.locator('summary').click();};
 await page.goto(origin+'/?ui=classic');
 await page.locator('#startFresh').click();await page.locator('#helpStart').click();await page.locator('#guideClose').click();
 await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
 await page.locator('#textInput').fill('TT');
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')).text==='TT');
 await field('heightNum',80);await field('depthNum',35);
 await select(0);await expand();
 for(const [key,value] of Object.entries(dims)){
  await page.locator('#letterDimInherit-'+key).uncheck();
  await field('letterDim-'+key,value);await waitDepth(key,value);
 }
 assert.deepEqual((await draft()).letterEdits[0].dimensions,dims);
 assert.equal((await draft()).letterEdits[1].dimensions,undefined);
 assert.match(await page.locator('#letterDimensionNote').textContent(),/Built: 24 mm shell \+ 4 mm back/);
 await select(1);
 assert.equal(await page.locator('#letterDimInherit-depth').isChecked(),true);
 await field('depthNum',42);
 await page.waitForFunction(()=>document.querySelector('#letterDim-depth').value==='42');
 await select(0);
 assert.equal(await page.locator('#letterDim-depth').inputValue(),'24');
 assert.match(await page.locator('#bomSize').textContent(),/× 45 mm/);
 await page.locator('#bedZ').evaluate(el=>{el.value=30;el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.match(await page.locator('#printCheck').textContent(),/individual parts exceed/);
 await page.locator('#bedZ').evaluate(el=>{el.value=180;el.dispatchEvent(new Event('input',{bubbles:true}));});
 await field('letterDim-depth',5);await waitDepth('depth',5);
 await field('letterDim-faceT',8);await waitDepth('faceT',8);
 assert.match(await page.locator('#letterDimensionNote').textContent(),/front cover 4 mm.*Diffuser thickness limited/);
 await field('letterDim-depth',24);await waitDepth('depth',24);
 await field('letterDim-faceT',2);await waitDepth('faceT',2);
 await page.locator('#letterDimReset').click();
 await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')).letterEdits?.[0]?.dimensions);
 await page.locator('#undoProject').click();await waitDepth('depth',24);
 await select(0);await expand();
 assert.equal(await page.locator('#letterDim-wall').inputValue(),'3.2');
 // Confirm laser retains the overrides in the project but the 3D controls are inactive.
 await page.locator('[data-target="laser"]').click();
 assert.equal(await page.locator('#selectionTools').isVisible(),false);
 assert.deepEqual((await draft()).letterEdits[0].dimensions,dims);
 await page.locator('[data-target="printer"]').click();
 await page.locator('#quickExport').click();
 const saved=page.waitForEvent('download');await page.locator('#saveProject').click();
 const savedBytes=await readFile(await (await saved).path());
 assert.deepEqual(JSON.parse(savedBytes).letterEdits[0].dimensions,dims);
 await page.locator('#exportFormat').selectOption('3mf');
 const exported=page.waitForEvent('download');await page.locator('#exportBtn').click();
 const xml=await modelXml(await readFile(await(await exported).path()));
 const expected={
  'Letter 1 Channel_Shell':[4,28],'Letter 1 Back_Base':[0,4],'Letter 1 Diffuser_Face':[26,28],
  'Letter 2 Channel_Shell':[3,45],'Letter 2 Back_Base':[0,3],'Letter 2 Diffuser_Face':[42,45]
 };
 const found={};
 for(const m of xml.matchAll(/<object id="[^"]+" name="([^"]+)"[^>]*>([\s\S]*?)<\/object>/g))found[m[1]]=zBounds(m[2]);
 assert.deepEqual(found,expected);
 await page.locator('#projectFile').setInputFiles({name:'dimensions.os3d',mimeType:'application/json',buffer:savedBytes});
 await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:60000});
 await context.setOffline(true);
 await page.reload();await page.locator('#resumeDraft').click();
 await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
 await select(0);await expand();
 assert.equal(await page.locator('#letterDim-depth').inputValue(),'24');
 assert.deepEqual((await draft()).letterEdits[0].dimensions,dims);
 // The guided shell has the same editable project and creates a real per-letter kit offline.
 await page.goto(origin+'/');
 await page.locator('[data-intent="resume"]').click();
 await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
 const step=name=>page.locator('.s-stepper [data-step="'+name+'"]').click();
 await step('size');
 await page.locator('#sPrinter').selectOption({label:'Bambu Lab A1 mini — 180 × 180 mm bed'});
 await step('make');await page.locator('#sSplitMode').selectOption('letters');await page.locator('#sPlanCuts').click();
 await page.waitForFunction(()=>document.querySelector('#sSplitDownload:not([hidden])')||document.querySelector('#sSplitStatus').textContent&&!document.querySelector('#sPlanCuts').disabled,null,{timeout:30000});
 assert.equal(await page.locator('#sSplitStatus').textContent(),'');
 assert.match(await page.locator('#sSplitResults').innerText(),/2 letters · 0 cuts/);
 const zipDownload=page.waitForEvent('download');await page.locator('#sSplitDownload').click();
 const zipBytes=await readFile(await(await zipDownload).path()),zip=await JSZip.loadAsync(zipBytes);
 const parts=Object.values(zip.files).filter(f=>f.name.endsWith('.3mf'));
 assert.equal(parts.length,6);
 const heights={'01':{shell:24,base:4,face:2},'02':{shell:42,base:3,face:3}};
 for(const part of parts){
  const match=part.name.match(/^(\d\d)-[^/]+\/\d\d-(shell|base|face)[^/]*\.3mf$/);
  assert.ok(match,part.name);
  assert.deepEqual(zBounds(await modelXml(await part.async('nodebuffer'))),[0,heights[match[1]][match[2]]],part.name);
 }
 if(process.env.QA_DIMENSIONS_FIXTURE)await writeFile(process.env.QA_DIMENSIONS_FIXTURE,zipBytes);
 assert.deepEqual(errors,[]);
 console.log('Letter dimensions: inheritance, geometry bounds, saved project, undo, laser, offline resume and all six print-kit files passed.');
} finally {await browser?.close();server.kill();}
