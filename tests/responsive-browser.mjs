import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';
import JSZip from 'jszip';

const useWebKit=process.env.QA_ENGINE==='webkit';
const port=useWebKit?'8773':'8772';
const origin='http://127.0.0.1:'+port;
const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
const cases=[
  ['narrow phone',320,568,true], ['Android size',412,915,true], ['phone landscape',667,375,true],
  ['tablet portrait',820,1180,true], ['tablet landscape',1024,768,true], ['desktop',1440,900,false]
];
let browser;
try {
  for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break;}catch{} await new Promise(r=>setTimeout(r,100));}
  browser=useWebKit?await webkit.launch():await chromium.launch({
    headless:true,executablePath:process.env.QA_CHROMIUM||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  for (const [name,width,height,touch] of cases) {
    const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,acceptDownloads:true});
    try {
      const page=await context.newPage(), errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(15000);
      const press=selector=>page.locator(selector)[touch?'tap':'click']();
      await page.goto(origin+'/');
      assert.equal(await page.locator('[data-intent=resume]').isVisible(),false,name);
      await press('[data-intent=name]');
      await page.waitForFunction(()=>!document.querySelector('#saveProject').disabled && !document.querySelector('#sPlanCuts').disabled);
      await page.locator('#textInput').fill('TEST');
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem('opensign3d-text-draft-v1'))?.text==='TEST');
      if(await page.locator('[data-start=skip]').isVisible()) await press('[data-start=skip]');
      if(width<=1100){
        await press('#sMoreBtn');
        assert.equal(await page.locator('[data-more=saveProject]').isVisible(),true,name);
        assert.equal(await page.locator('[data-more=installBtn]').isVisible(),true,name);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#sMoreBtn').getAttribute('aria-expanded'),'false',name);
      }
      for (const level of ['simple','standard','pro']) {
        await press('button[data-level="'+level+'"]');
        const steps=level==='pro'?['words','look','size','make','more']:['words','look','size','make'];
        for (const step of steps) {
          await press('#s-tab-'+step);
          assert.equal(await page.locator('#s-tab-'+step).getAttribute('aria-selected'),'true',name+' '+step);
          assert.equal(await page.locator('#s-page-'+step).isVisible(),true,name+' '+step);
          assert.equal(await page.locator('.s-page:visible').count(),1,name+' '+step);
          const clipped=await page.evaluate(()=> {
            const stage=document.querySelector('main.stage').getBoundingClientRect();
            const width=document.documentElement.clientWidth;
            return [...document.querySelectorAll('.s-pill button,.topbar-actions button,.s-stepper button')].flatMap(b=>{
              const r=b.getBoundingClientRect();
              const a=b.closest('.s-pill')?stage.left:0, z=b.closest('.s-pill')?stage.right:width;
              return r.width&&r.height&&(r.left<a-1||r.right>z+1)?[b.getAttribute('aria-label')||b.textContent.trim()]:[];
            });
          });
          assert.deepEqual(clipped,[],name+' '+level+' '+step+' clipped controls');
        }
      }
      await page.locator('#s-tab-more').press('Home');
      assert.equal(await page.locator('#s-tab-words').getAttribute('aria-selected'),'true',name);
      await page.locator('#s-tab-words').press('ArrowRight');
      assert.equal(await page.locator('#s-tab-look').getAttribute('aria-selected'),'true',name);
      await page.locator('button[data-level=pro]').press('ArrowLeft');
      assert.equal(await page.locator('button[data-level=standard]').getAttribute('aria-checked'),'true',name);
      assert.equal(await page.locator('#s-tab-more').isVisible(),false,name);
      await press('#fitView');await press('[data-pov=front]');await press('[data-pov=iso]');await press('#sXray');
      assert.equal(await page.locator('#sXray').getAttribute('aria-pressed'),'true',name);
      await press('#sPanelBtn');
      assert.equal(await page.locator('#sPanelBtn').getAttribute('aria-expanded'),'false',name);
      await press('#sPanelBtn');
      assert.equal(await page.locator('#sPanelBtn').getAttribute('aria-expanded'),'true',name);
      await press('#s-tab-make');
      const downloadPromise=page.waitForEvent('download');
      await press('#sDownload');
      const file=await downloadPromise;
      assert.match(file.suggestedFilename(),/\.3mf$/);
      const zip=await JSZip.loadAsync(await readFile(await file.path()));
      assert.ok((await zip.file('3D/3dmodel.model').async('string')).includes('<triangle '),name);
      assert.deepEqual(errors,[],name);
      console.log(`${useWebKit?'WebKit':'Chromium'} ${name}: all steps, levels, responsive controls, and standard 3MF passed`);
    } finally { await context.close(); }
  }
} finally { await browser?.close();server.kill(); }
