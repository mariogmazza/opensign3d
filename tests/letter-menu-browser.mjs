// Letter pop-up: quick bar beside the selected letter and per-face
// Show / See-through / Hide. Set QA_SCREENS=<folder> to also save screenshots.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import JSZip from 'jszip';

const origin='http://127.0.0.1:8774';
const server=spawn('python3',['-m','http.server','8774','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
const shots=process.env.QA_SCREENS||'';
if(shots)await mkdir(shots,{recursive:true});
const shot=async(page,name)=>{if(shots)await page.screenshot({path:`${shots}/${name}.png`});};
const box=async loc=>loc.boundingBox();
const apart=(a,b)=>a.x+a.width<=b.x+1||b.x+b.width<=a.x+1||a.y+a.height<=b.y+1||b.y+b.height<=a.y+1;
const inside=(a,b)=>a.x>=b.x-1&&a.y>=b.y-1&&a.x+a.width<=b.x+b.width+1&&a.y+a.height<=b.y+b.height+1;
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,executablePath:process.env.QA_CHROMIUM||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});

 /* ---------- Desktop, classic layout ---------- */
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:1000}});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(15000);
 await page.goto(origin+'/?ui=classic');
 await page.locator('#startFresh').click();await page.locator('#helpStart').click();await page.locator('#guideClose').click();
 await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
 const menu=page.locator('#letterMenu'),faces=page.locator('#letterFaces');
 assert.equal(await menu.isVisible(),false,'no bar before a letter is picked');
 await page.locator('#layersList .layer-head').first().click();
 await menu.waitFor();
 // Six actions, all at least 44 px, inside the 3D view.
 const btns=menu.locator('button:visible');
 assert.equal(await btns.count(),6);
 for(let i=0;i<6;i++){const b=await box(btns.nth(i));assert.ok(b.width>=44&&b.height>=44,'tap size '+i);}
 assert.ok(inside(await box(menu),await box(page.locator('#viewport'))),'bar stays in the 3D view');
 assert.match(await menu.getAttribute('aria-label'),/letter “O”/);
 await shot(page,'desktop-1-letter-picked');
 // Move / Resize / Rotate drive the existing tools.
 await menu.locator('[data-lm-tool="scale"]').click();
 assert.equal(await page.locator('[data-worktool="scale"]').getAttribute('aria-pressed'),'true');
 assert.equal(await menu.locator('[data-lm-tool="scale"]').getAttribute('aria-pressed'),'true');
 await menu.locator('[data-lm-tool="rotate"]').click();
 assert.equal(await page.locator('[data-worktool="rotate"]').getAttribute('aria-pressed'),'true');
 await menu.locator('[data-lm-tool="move"]').click();
 assert.equal(await page.locator('[data-worktool="move"]').getAttribute('aria-pressed'),'true');
 assert.equal(await menu.isVisible(),true,'bar stays after changing tools');
 // More folds and unfolds the full letter settings card.
 assert.equal(await page.locator('#selectionTools').isVisible(),true);
 await menu.locator('[data-lm="more"]').click();
 assert.equal(await page.locator('#selectionTools').isVisible(),false);
 assert.equal(await menu.locator('[data-lm="more"]').getAttribute('aria-expanded'),'false');
 await menu.locator('[data-lm="more"]').click();
 assert.equal(await page.locator('#selectionTools').isVisible(),true);
 // Faces panel: one row per part, plus the whole letter.
 await menu.locator('[data-lm="faces"]').click();
 await faces.waitFor();
 assert.deepEqual(await faces.locator('.lf-row[data-lf-part]').evaluateAll(r=>r.map(x=>x.dataset.lfPart)),['face','shell','base']);
 assert.equal(await faces.locator('.lf-reset').isDisabled(),true);
 for(const b of await faces.locator('.lf-modes button').all()){const r=await box(b);assert.ok(r.height>=44,'mode button tap size');}
 assert.ok(inside(await box(faces),await box(page.locator('#viewport'))),'panel stays in the 3D view');
 assert.ok(apart(await box(faces),await box(menu)),'panel leaves the bar clear');
 await faces.locator('[data-lf-group="face"][data-mode="glass"]').click();
 assert.equal(await faces.locator('[data-lf-group="face"][data-mode="glass"]').getAttribute('aria-checked'),'true');
 await faces.locator('[data-lf-group="shell"][data-mode="hide"]').click();
 assert.equal(await faces.locator('[data-lf-group="whole"][data-mode]').evaluateAll(b=>b.filter(x=>x.getAttribute('aria-checked')==='true').length),0,'whole letter reads as mixed');
 assert.equal(await faces.locator('.lf-reset').isDisabled(),false);
 // The layers list agrees: walls hidden, see-through cover still counted as shown.
 const eyes=page.locator('#layersList .layer-group').first().locator('.eye-btn');
 assert.deepEqual(await eyes.evaluateAll(b=>b.map(x=>x.getAttribute('aria-pressed'))),['false','true','true']);
 await shot(page,'desktop-2-faces-panel');
 // View only: the export still has every part, and the project file has no view modes.
 const draft=await page.evaluate(()=>localStorage.getItem('opensign3d-text-draft-v1'));
 assert.equal(draft.includes('glass'),false);
 await page.locator('#quickExport').click();await page.locator('#exportFormat').selectOption('3mf');
 const dl=page.waitForEvent('download');await page.locator('#exportBtn').click();
 const xml=await (await JSZip.loadAsync(await readFile(await (await dl).path()))).file('3D/3dmodel.model').async('string');
 for(const part of ['Channel_Shell','Back_Base','Diffuser_Face'])assert.match(xml,new RegExp(part),part+' still exported');
  if(!await menu.isVisible())await page.locator('#layersList .layer-head').first().click();
 await menu.waitFor();
 if(!await faces.isVisible())await menu.locator('[data-lm="faces"]').click();
 // Whole letter and reset.
 await faces.locator('[data-lf-group="whole"][data-mode="glass"]').click();
 assert.equal(await faces.locator('[data-lf-group]:not([data-lf-group="whole"])[data-mode="glass"][aria-checked="true"]').count(),3);
 await faces.locator('.lf-reset').click();
 assert.equal(await faces.locator('[data-mode="show"][aria-checked="true"]').count(),4);
 assert.equal(await faces.locator('.lf-reset').isDisabled(),true);
 // Keyboard: arrows move along the bar, Escape closes the panel then the bar.
 await faces.locator('[data-lf-group="face"][data-mode="show"]').focus();
 await page.keyboard.press('ArrowRight');
 assert.equal(await faces.locator('[data-lf-group="face"][data-mode="glass"]').getAttribute('aria-checked'),'true');
 await page.keyboard.press('Escape');
 assert.equal(await faces.isVisible(),false);
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.lm),'faces');
 await page.keyboard.press('ArrowRight');
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.lm),'copy');
 await page.keyboard.press('Escape');
 assert.equal(await menu.isVisible(),false,'Escape lets go of the letter');
 // Copy makes a separate 3D object.
 await page.locator('#layersList .layer-head').nth(1).click();
 await menu.locator('[data-lm="copy"]').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')).objects?.length>=1);
 assert.deepEqual(errors,[]);
 await context.close();

 /* ---------- Phone, Simple layout (touch) ---------- */
 for(const theme of ['light','dark']){
  const phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:theme});
  const p=await phone.newPage(),perr=[];p.on('pageerror',e=>perr.push(e.message));p.setDefaultTimeout(15000);
  await p.goto(origin+'/');
  // Light-up sign: hollow letters with a front cover, so every face row shows.
  await p.locator('[data-intent=led]').tap();
  await p.waitForFunction(()=>!document.querySelector('#saveProject').disabled);
  await p.locator('#textInput').fill('HI');
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1'))?.text==='HI');
  if(await p.locator('[data-start=skip]').isVisible())await p.locator('[data-start=skip]').tap();
  await p.evaluate(()=>window.__simpleShell?.setPanelHidden?.(true));
  await p.waitForTimeout(400);
  // Tap across the view until a letter is under the finger.
  const v=await box(p.locator('#viewport canvas'));
  const pm=p.locator('#letterMenu');
  for(const [fx,fy] of [[.5,.45],[.4,.45],[.6,.45],[.35,.5],[.65,.5],[.45,.4],[.55,.55],[.3,.45],[.7,.45]]){
   await p.touchscreen.tap(v.x+v.width*fx,v.y+v.height*fy);
   await p.waitForTimeout(250);
   if(await pm.isVisible())break;
  }
  assert.equal(await pm.isVisible(),true,'tapping a letter opens the bar ('+theme+')');
  const vb=await box(p.locator('#viewport'));
  assert.ok(inside(await box(pm),vb),'bar on screen ('+theme+')');
  const n=await pm.locator('button:visible').count();
  assert.equal(n,5,'Simple hides Copy');
  for(let i=0;i<n;i++){const b=await box(pm.locator('button:visible').nth(i));assert.ok(b.width>=44&&b.height>=44);}
  await shot(p,`phone-${theme}-1-letter-picked`);
  await pm.locator('[data-lm="faces"]').tap();
  const pf=p.locator('#letterFaces');await pf.waitFor();
  assert.ok(inside(await box(pf),vb),'faces panel on screen ('+theme+')');
  assert.ok(apart(await box(pf),await box(pm)),'faces panel leaves the bar clear ('+theme+')');
  assert.equal(await pf.getAttribute('data-docked'),'','phone panel docks at the bottom ('+theme+')');
  for(const sel of ['.s-status','#sPanelBtn','.s-pill']){
   const o=p.locator(sel).first();
   if(await o.isVisible())assert.ok(apart(await box(pf),await box(o)),'faces panel leaves '+sel+' clear ('+theme+')');
  }
  assert.equal(await p.locator('#selectionTools').isVisible(),false,'letter card steps aside while Faces is open ('+theme+')');
  await pf.locator('[data-lf-group="face"][data-mode="glass"]').tap();
  await pf.locator('[data-lf-group="shell"][data-mode="glass"]').tap();
  await shot(p,`phone-${theme}-2-faces-see-through`);
  assert.equal(await pm.isVisible(),true,'tapping inside the panel keeps the letter picked');
  await pf.locator('[data-lf-close]').tap();
  await p.waitForFunction(()=>document.querySelector('#letterFaces').hidden);
  assert.equal(await p.locator('#selectionTools').isVisible(),true,'letter card comes back when Faces closes ('+theme+')');
  assert.deepEqual(perr,[]);
  await phone.close();
 }
}finally{
 await browser?.close();
 server.kill();
}
