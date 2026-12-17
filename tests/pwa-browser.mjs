// Exercise hosted subdirectory installs in a clean browser profile, without
// opening WebGL. A synthetic prompt tests event handoff, not OS installation.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
const dist=resolve('dist');
const initialHtml=await readFile(resolve(dist,'index.html'),'utf8');
const initialWorker=await readFile(resolve(dist,'sw.js'),'utf8');
const revision=initialHtml.match(/data-release="([^"]+)"/)?.[1];
assert.ok(revision,'content-derived release revision missing');
let version=revision, fail=false;
let external=[];
const contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.wasm':'application/wasm','.ttf':'font/ttf'};
const server=createServer(async (req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const match=url.pathname.match(/^\/(opensign3d|second)\/(.*)$/);
  if(!match){res.writeHead(404).end();return;}
  const [,scope,relative]=match;
  const path=resolve(dist,relative||'index.html');
  if(!path.startsWith(dist+'/')){res.writeHead(404).end();return;}
  if(scope==='opensign3d'&&fail&&relative==='css/simple.css'){res.writeHead(503).end();return;}
  try{
    let body=await readFile(path);
    if(scope==='opensign3d'){
      if(path===resolve(dist,'sw.js'))body=Buffer.from(initialWorker.replace(revision,version));
      if(path===resolve(dist,'index.html'))body=Buffer.from(initialHtml.replace(revision,version));
    }
    res.writeHead(200,{'Content-Type':contentType[extname(path)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
  }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const app=base+'/opensign3d/';
const second=base+'/second/';
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.QA_CHROMIUM||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:1280,height:900}});
  context.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});
  const page=await context.newPage();
  // Keep the simulated event deterministic even if the browser also emits a
  // native prompt; installability is independently checked via CDP below.
  await page.addInitScript(()=>window.addEventListener('beforeinstallprompt',event=>{
    if(event.isTrusted){event.preventDefault();event.stopImmediatePropagation();}
  },{capture:true}));
  // A prompt is fired during parsing, before launcher and editor modules load.
  await page.route(app,async route=>{
    const response=await route.fetch();
    let html=await response.text();
    html=html.replace('<script src="js/pwa.js"></script>', '<script src="js/pwa.js"></script><script>window.promptCalls=0;const e=new Event("beforeinstallprompt",{cancelable:true});e.prompt=async()=>{window.promptCalls++};e.userChoice=Promise.resolve({outcome:"dismissed"});window.dispatchEvent(e);</script>');
    await route.fulfill({response,body:html});
  },{times:1});
  await page.goto(app);
  await page.locator('#launchInstall').waitFor();
  assert.equal(await page.locator('#viewport canvas').count(),0);
  assert.equal(await page.locator('#launchInstall').textContent(),'Install OpenSign3D');
  await page.locator('#launchInstall').click();
  assert.equal(await page.evaluate(()=>window.promptCalls),1);
  // Fallback remains accessible, with no WebGL and no native event.
  await page.locator('#launchInstall').click();
  await page.locator('#installHelp[open]').waitFor();
  const installCopy=await page.locator('#installHelp').textContent();
  assert.match(installCopy,/Save editable project.*\.os3d.*Open project.*Safari drafts do not transfer automatically/);
  await page.locator('#installHelp button').click();
  await page.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('Offline app ready'),{},{timeout:60000});
  const registration=await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;return {scope:r.scope,controlled:!!navigator.serviceWorker.controller};});
  assert.equal(registration.scope,app);
  assert.equal(registration.controlled,true);
  const manifest=await (await page.request.get(app+'manifest.webmanifest')).json();
  assert.equal(manifest.display,'standalone');
  assert.equal(new URL(manifest.scope,app).href,app);
  assert.equal(new URL(manifest.start_url,app).href,app+'index.html');
  assert.ok(manifest.icons.some(i=>i.sizes==='192x192')&&manifest.icons.some(i=>i.sizes==='512x512'));
  // Ensure the real browser recognizes the manifest and app installability.
  const cdp=await context.newCDPSession(page);
  const parsed=await cdp.send('Page.getAppManifest');
  assert.equal(parsed.errors.filter(e=>e.critical).length,0);
  const installability=await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installability.installabilityErrors,[]);
  const draft=JSON.stringify({text:'RECOVER',note:'retained across app updates'});
  await page.evaluate(value=>localStorage.setItem('opensign3d-text-draft-v1',value),draft);
  await page.reload();
  await page.locator('#downloadDraft').waitFor();
  assert.equal(await page.locator('#viewport canvas').count(),0);
  const recovery=page.waitForEvent('download');
  await page.locator('#downloadDraft').click();
  assert.equal(await readFile(await (await recovery).path(),'utf8'),draft);

  const cachePrefix='opensign3d-shell:'+app+':';
  const cacheKey=cachePrefix+revision;
  const list=()=>page.evaluate(()=>caches.keys());
  assert.ok((await list()).includes(cacheKey));
  // Another deployment under the same origin must keep its own shell cache.
  const sibling=await context.newPage();
  await sibling.goto(second);
  await sibling.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('Offline app ready'),{},{timeout:60000});
  const siblingKey='opensign3d-shell:'+second+':'+revision;
  assert.ok((await list()).includes(siblingKey));
  await sibling.close();
  await context.setOffline(true);
  await page.reload();
  await page.locator('#downloadDraft').waitFor();
  assert.equal(await page.locator('#viewport canvas').count(),0);
  for(const path of ['vendor/occt-import-js/dist/occt-import-js.wasm','vendor/manifold-3d/manifold.wasm','fonts/Poppins-Bold.ttf']){
    assert.ok(await page.evaluate(async path=>{
      const res=await fetch(path);return res.ok&&(await res.arrayBuffer()).byteLength>1000;
    },path));
  }
  await context.setOffline(false);
  // Failed update: keep previous data and do not keep an incomplete new cache.
  const bad=revision+'-bad';
  version=bad;fail=true;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update().catch(()=>{});});
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.ready;return !r.installing&&!r.waiting;},{},{timeout:60000});
  assert.ok((await list()).includes(cacheKey));
  assert.ok(!(await list()).includes(cachePrefix+bad));
  assert.equal(await page.evaluate(()=>localStorage.getItem('opensign3d-text-draft-v1')),draft);
  const next=revision+'-next';
  fail=false;version=next;
  // Chromium throttles repeat updates; explicit update() requests a new version.
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.ready).waiting,{},{timeout:60000});
  await page.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('Update ready'));
  assert.ok((await list()).includes(cacheKey));
  assert.ok((await list()).includes(cachePrefix+next));
  assert.equal(await page.locator('html').getAttribute('data-release'),revision);
  await page.close();
  const reopened=await context.newPage();
  // Closing all old clients lets the waiting worker activate.
  await reopened.goto(app);
  await reopened.waitForFunction(async()=>{const reg=await navigator.serviceWorker.ready;return !reg.waiting;});
  await reopened.reload();
  await reopened.waitForFunction(()=>document.documentElement.dataset.release.endsWith('-next'));
  await reopened.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('Offline app ready'),{},{timeout:60000});
  assert.equal(await reopened.evaluate(()=>localStorage.getItem('opensign3d-text-draft-v1')),draft);
  const keys=await reopened.evaluate(()=>caches.keys());
  assert.ok(!keys.includes(cacheKey));
  assert.ok(keys.includes(siblingKey));
  assert.deepEqual(external,[]);
  console.log('PWA checks passed: subpath, Chrome installability, early install prompt, recovery download, offline WASM/fonts, scope isolation, failed/waiting update, offline-ready new revision.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
