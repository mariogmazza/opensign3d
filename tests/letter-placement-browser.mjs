import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import JSZip from 'jszip';

const origin = 'http://127.0.0.1:8768';
const server = spawn('python3', ['-m','http.server','8768','--bind','127.0.0.1','--directory','dist'], {stdio:'ignore'});
const draftKey = 'opensign3d-text-draft-v1';
let browser;
try {
  for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser = await chromium.launch({headless:true,executablePath:process.env.QA_CHROMIUM||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:1000}});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const draft=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),draftKey);
  const waitPlacement=(key,value)=>page.waitForFunction(([k,v])=>(JSON.parse(localStorage.getItem('opensign3d-text-draft-v1'))?.letterEdits?.[0]?.[k]??0)===v,[key,value]);
  const editor=page.locator('#letterEditor [data-letter-placement]');
  const field=key=>editor.locator(`[data-letter-axis="${key}"]`);
  const set=async(key,value)=>{await field(key).fill(String(value));await field(key).press('Tab');await waitPlacement(key,value);};
  const selectFirst=async()=>{await page.locator('#layersList .layer-head').first().click();if(await editor.getAttribute('open')===null)await editor.locator('summary').click();};
  async function save(id){
    const p=page.waitForEvent('download');await page.locator(id).click();return readFile(await (await p).path());
  }
  async function model(){
    await page.locator('#quickExport').click();await page.locator('#exportFormat').selectOption('3mf');
    const bytes=await save('#exportBtn');
    return {bytes,xml:await (await JSZip.loadAsync(bytes)).file('3D/3dmodel.model').async('string')};
  }
  const ranges=xml=>Object.fromEntries([...xml.matchAll(/<object id="[^"]+" name="([^"]+)"[^>]*>([\s\S]*?)<\/object>/g)].map(([,name,body])=>{
    const z=[...body.matchAll(/<vertex x="[^"]+" y="[^"]+" z="([^"]+)"\/>/g)].map(m=>Number(m[1]));
    return z.length ? [name,[Math.min(...z),Math.max(...z)]] : null;
  }).filter(Boolean));
  await page.goto(origin+'/?ui=classic');await page.locator('#startFresh').click();
  await page.locator('#helpStart').click();await page.locator('#guideClose').click();
  await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
  await page.locator('#textInput').fill('TT');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')).text==='TT');
  const height=page.locator('#heightNum');await height.fill('80');await height.press('Tab');
  await selectFirst();
  await set('dz',12);
  let v=ranges((await model()).xml);
  assert.deepEqual(v['Letter 1 Back_Base'],[12,15]);
  assert.deepEqual(v['Letter 2 Back_Base'],[0,3]);
  await set('rotationX',20);await set('rotationY',-8);
  assert.match(await page.locator('#printCheck').textContent(),/Tilted letters need slicer review/);
  const grounded=editor.locator('[data-letter-placement-ground]');
  await grounded.click();
  await page.waitForFunction(()=>document.querySelector('#letterEditor [data-letter-placement-ground]').disabled);
  const {bytes,xml}=await model(); v=ranges(xml);
  assert.ok(Math.abs(v['Letter 1 Back_Base'][0])<.01);
  assert.ok(v['Letter 1 Back_Base'][1]>10);
  assert.deepEqual(v['Letter 2 Back_Base'],[0,3]);
  assert.equal((xml.match(/<component objectid=/g)||[]).length,6);
  assert.equal((xml.match(/<item objectid=/g)||[]).length,1);
  await page.locator('#groupPosed3mf').uncheck();
  const loose=(await model()).xml;
  assert.equal((loose.match(/<item objectid=/g)||[]).length,6);
  assert.deepEqual(ranges(loose),v);
  await page.locator('#groupPosed3mf').check();
  if(process.env.QA_XYZ_FIXTURE)await writeFile(process.env.QA_XYZ_FIXTURE,bytes);

  await page.locator('#exportFormat').selectOption('3mf-orca');
  assert.equal(await page.locator('#assemblyOption').isVisible(),false);
  const orca=await save('#exportBtn');
  const orcaZip=await JSZip.loadAsync(orca);
  const orcaXml=await orcaZip.file('3D/3dmodel.model').async('string');
  const groups=[...orcaXml.matchAll(/<m:colorgroup id="(\d+)"><m:color color="(#[0-9A-F]{8})"\/><\/m:colorgroup>/g)];
  assert.ok(groups.length>=2 && groups.length<6);
  assert.equal(new Set(groups.map(g=>g[2])).size,groups.length);
  assert.ok(groups.every(g=>Number(g[1])>7));
  const objectRefs=[...orcaXml.matchAll(/<object [^>]* pid="(\d+)" pindex="0">/g)];
  assert.equal(objectRefs.length,6);
  assert.ok(objectRefs.every(o=>groups.some(g=>g[1]===o[1])));
  assert.equal((orcaXml.match(/<item objectid=/g)||[]).length,6);
  assert.deepEqual(ranges(orcaXml),v);
  assert.deepEqual(Object.keys(orcaZip.files).filter(k=>k.startsWith('Metadata/')),[]);
  if(process.env.QA_ORCA_COLOR_FIXTURE)await writeFile(process.env.QA_ORCA_COLOR_FIXTURE,orca);
  await page.locator('#exportFormat').selectOption('3mf');


  const saved=await save('#saveProject');
  assert.equal(JSON.parse(saved).letterEdits[0].rotationX,20);
  assert.equal(JSON.parse(saved).letterEdits[0].rotationY,-8);
  await page.locator('[data-target="laser"]').click();
  assert.equal(await field('rotationX').isDisabled(),true);
  assert.equal((await draft()).letterEdits[0].rotationX,20);
  assert.equal(await page.locator('#exportFormat').inputValue(),'svg');
  const outline=await save('#exportBtn');
  assert.match(outline.toString(),/<svg/);
  await page.locator('[data-target="printer"]').click();
  assert.equal(await field('rotationX').isDisabled(),false);
  await editor.locator('[data-letter-placement-reset]').click();
  await waitPlacement('rotationX',0);
  await page.locator('#undoProject').click();
  await waitPlacement('rotationX',20);
  await page.locator('#projectFile').setInputFiles({name:'tilted.os3d',mimeType:'application/json',buffer:saved});
  await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled);

  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:60000});
  await context.setOffline(true);
  await page.goto(origin+'/');
  await page.locator('[data-intent="resume"]').click();
  await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
  assert.equal((await draft()).letterEdits[0].rotationX,20);
  await page.locator('.s-stepper [data-step="make"]').click();
  await page.locator('#sPlanCuts').click();
  await page.waitForFunction(()=>document.querySelector('#sSplitStatus').textContent.includes('needs flat letters'));
  assert.equal(await page.locator('#sSplitDownload').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('XYZ browser: per-letter raise and tilt, ground in 3MF, untouched second letter, planar laser, saved draft, undo and offline print-kit safety passed.');
} finally {await browser?.close();server.kill();}
