import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:8766';
const server = spawn('python3', ['-m', 'http.server', '8766', '--bind', '127.0.0.1', '--directory', 'dist'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(origin)).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, executablePath: process.env.QA_CHROMIUM || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin);
  await page.locator('[data-intent="led"]').click();
  await page.waitForFunction(() => !document.querySelector('#saveProject').disabled);
  const step = name => page.locator(`.s-stepper [data-step="${name}"]`).click();
  async function text(value) {
    await step('words');
    await page.locator('#textInput').fill(value);
    await page.waitForFunction(value => JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')).text === value, value);
  }
  async function height(value) {
    await page.evaluate(value => {
      const range = document.querySelector('#heightRange');
      range.value = value; range.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    await page.waitForFunction(value => JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')).height === value, value);
  }
  async function kit(expectation) {
    await page.locator('#sPlanCuts').click();
    try {
      await page.waitForFunction(() => document.querySelector('#sSplitDownload:not([hidden])') ||
        (!document.querySelector('#sPlanCuts').disabled && document.querySelector('#sSplitStatus').textContent), null, { timeout: 20000 });
    } catch(error) {
      throw Error('Print planner did not finish: '+JSON.stringify(await page.evaluate(()=>({status:document.querySelector('#sSplitStatus').textContent,disabled:document.querySelector('#sPlanCuts').disabled,saveHidden:document.querySelector('#sSplitDownload').hidden,offline:!navigator.onLine}))),{cause:error});
    }
    assert.equal(await page.locator('#sSplitStatus').textContent(), '', 'unexpected planner error');
    assert.match(await page.locator('#sSplitResults').innerText(), expectation);
    const out = page.waitForEvent('download');
    await page.locator('#sSplitDownload').click();
    return JSZip.loadAsync(await readFile(await (await out).path()));
  }
  await text('TACO TACO');
  await step('size');
  await page.locator('#sPrinter').selectOption({ label: 'Bambu Lab A1 mini — 180 × 180 mm bed' });
  await height(110);
  await page.locator('#sPlanFromFit').click();
  await page.locator('#sSplitMode').selectOption('letters');
  let zip = await kit(/8 letters · 0 cuts/);
  const files = Object.keys(zip.files).filter(f => f.endsWith('.3mf'));
  assert.equal(new Set(files.map(f => f.split('/')[0])).size, 8);
  assert.match(await zip.file('START-HERE.txt').async('string'), /No cuts needed/);
  assert.ok(files.every(f => /^\d\d-/.test(f)));

  await text('O');
  await step('size');
  await height(330);
  await page.locator('#sPlanFromFit').click();
  await page.locator('#sPlanCuts').click();
  await page.waitForFunction(() => document.querySelector('#sSplitStatus').textContent.includes('needs to be cut'));
  assert.equal(await page.locator('#sSplitDownload').isVisible(), false);
  await page.locator('#sSplitMode').selectOption('auto');
  zip = await kit(/[1-9]\d* cuts?.*back connectors?/);
  const map = await zip.file('assembly-map.svg').async('string');
  assert.ok(map.includes('stroke-dasharray=') && /B[1-9]/.test(map));
  async function inspectFiles(archive, bed) {
    let count = 0;
    for (const file of Object.values(archive.files).filter(f => f.name.endsWith('.3mf'))) {
      const model = await JSZip.loadAsync(await file.async('nodebuffer'));
      const source = await model.file('3D/3dmodel.model').async('string');
      const vertices = [...source.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g)].map(m => m.slice(1).map(Number));
      assert.ok(vertices.length >= 4, file.name);
      for (let axis = 0; axis < 3; axis++) {
        const coords = vertices.map(v => v[axis]);
        assert.ok(Math.min(...coords) >= (axis < 2 ? 2.999 : 0), file.name);
        assert.ok(Math.max(...coords) <= (axis < 2 ? bed[axis] - 2.999 : bed[2]), file.name);
      }
      const edges = new Map();
      for (const tri of source.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)) {
        const [a, b, c] = tri.slice(1).map(Number);
        for (const [u, v] of [[a,b],[b,c],[c,a]]) {
          const pair = u < v ? `${u},${v}` : `${v},${u}`;
          const edge = edges.get(pair) || [0, 0]; edge[0]++; edge[1] += u < v ? 1 : -1; edges.set(pair, edge);
        }
      }
      assert.ok(edges.size && [...edges.values()].every(([n, d]) => n === 2 && d === 0), `not a closed oriented 3MF mesh: ${file.name}`);
      count++;
    }
    return count;
  }
  const count = await inspectFiles(zip, [180, 180, 180]);
  assert.ok(count > 3);
  // Start from automatic suggestions, then return to the simple export flow.
  await page.getByRole('button', { name: 'Adjust these cuts' }).click();
  await page.locator('#sCutUseSuggestions').click();
  assert.ok(await page.locator('#sCutSelect option').count() > 1);
  await page.locator('#sSplitMode').selectOption('auto');
  if (process.env.QA_SPLIT_FIXTURE) {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(process.env.QA_SPLIT_FIXTURE, await zip.generateAsync({type:'nodebuffer'}));
  }
  await step('size');
  await page.locator('#sPrinter').selectOption({ label: 'Other / custom size' });
  for (const [id, value] of [['bedX', '360'], ['bedY', '380'], ['bedZ', '100']]) await page.locator('#' + id).fill(value);
  await step('make');
  assert.equal(await page.locator('#sSplitDownload').isVisible(), false);
  await kit(/1 letter · 0 cuts/);
  await step('size');
  await height(125);
  await step('make');
  await page.locator('#sSplitMode').selectOption('custom');
  await page.locator('#sCutAdd').click();
  const field = async (id, value) => {
    const input = page.locator('#' + id);
    await input.fill(String(value)); await input.press('Tab');
  };
  const end = page.locator('.s-cut-editor-map [data-endpoint="end"]');
  await end.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const handle = await end.boundingBox();
  assert.ok(handle, 'cut-end handle should be visible');
  const beforeDrag = await page.locator('#sCutEX').inputValue();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 12, handle.y + handle.height / 2 + 3);
  await page.mouse.up();
  assert.notEqual(await page.locator('#sCutEX').inputValue(), beforeDrag);
  const oldEnd = await page.locator('#sCutEY').inputValue();
  await field('sCutAngle', 13);
  assert.notEqual(await page.locator('#sCutEY').inputValue(), oldEnd);
  const view = (await page.locator('.s-cut-custom .s-cut-editor-map').getAttribute('viewBox')).split(' ').map(Number);
  const w = view[2] + 2 * view[0], h = view[3] + 2 * view[0];
  await field('sCutSX', w / 2 - 8); await field('sCutSY', -10);
  await field('sCutEX', w / 2 + 8); await field('sCutEY', h + 10);
  await page.locator('#sCutConnector').selectOption('flush');
  // Stopping inside solid material must not silently extend the cut.
  await field('sCutEY', 5);
  await page.locator('#sPlanCuts').click();
  await page.waitForFunction(() => document.querySelector('#sSplitStatus').textContent.includes('stops inside'));
  assert.equal(await page.locator('#sSplitDownload').isVisible(), false);
  await field('sCutEY', h + 10);
  await page.locator('#sCutAdd').click();
  const y = h * 0.58, x = w / 2 - 8 + 16 * ((y + 10) / (h + 20));
  await field('sCutSX', x + 0.02); await field('sCutSY', y);
  await field('sCutEX', w + 10); await field('sCutEY', y);
  await page.locator('#sCutConnector').selectOption('none');
  await page.locator('#sCutSelect').selectOption('0');
  assert.equal(await page.locator('#sCutConnector').inputValue(), 'flush');
  const manual = await kit(/2 cuts.*recessed key/);
  const manualMap = await manual.file('assembly-map.svg').async('string');
  assert.ok(/K1/.test(manualMap));
  const manualGuide = await manual.file('START-HERE.txt').async('string');
  assert.ok(/recessed glue key/.test(manualGuide) && /0.3 mm side clearance/.test(manualGuide));
  assert.ok(manual.file(/recessed-key-1\.3mf/).length);
  assert.equal(manual.file(/back-connector-2\.3mf/).length, 0);
  const customCount = await inspectFiles(manual, [360, 380, 100]);
  assert.ok(customCount > 3);
  if (process.env.QA_CUSTOM_FIXTURE) {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(process.env.QA_CUSTOM_FIXTURE, await manual.generateAsync({ type:'nodebuffer' }));
  }
  // Separate front editing, plate-side orientation, and signed-map distinction.
  await page.locator('#sSplitMode').selectOption('auto');
  await page.locator('#sFrontMode').selectOption('stagger');
  let frontZip = await kit(/No front seam/);
  assert.match(await frontZip.file('START-HERE.txt').async('string'), /Front cover fits whole/);
  await page.locator('#sFrontMode').selectOption('manual');
  await page.locator('#sFaceCutAdd').click();
  await page.locator('#sFrontOrientation').selectOption('front');
  frontZip = await kit(/1 front cut/);
  assert.ok((await frontZip.file('assembly-map.svg').async('string')).includes('stroke="#124dd3"'));
  assert.match(await frontZip.file('START-HERE.txt').async('string'), /visible face down/);
  await inspectFiles(frontZip, [360, 380, 100]);

  // Thick solid lettering receives native joints, but the visible front is untouched.
  await text('I');
  await step('look');
  await page.locator('.s-lights [data-light="none"]').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')).lighting === 'none');
  await step('make');
  assert.equal(await page.locator('#sFrontFinish').isVisible(), false);
  await page.locator('#sSplitMode').selectOption('custom');
  await page.locator('#sCutAdd').click();
  const cutStartX = await page.locator('#sCutSX').inputValue();
  const cutEndX = await page.locator('#sCutEX').inputValue();
  await page.locator('#sCutFlip').click();
  assert.equal(await page.locator('#sCutSX').inputValue(), cutEndX);
  assert.equal(await page.locator('#sCutEX').inputValue(), cutStartX);
  await page.locator('#sCutConnector').selectOption('plug');
  const plugZip = await kit(/1 integrated plug/);
  assert.equal(plugZip.file(/-plug\.3mf$/).length, 1);
  assert.equal(plugZip.file(/-socket\.3mf$/).length, 1);
  assert.ok((await plugZip.file('assembly-map.svg').async('string')).includes('>J1</text>'));
  await inspectFiles(plugZip, [360, 380, 100]);
  await page.locator('#sCutConnector').selectOption('dowel');
  const pinZip = await kit(/1 alignment pin/);
  assert.equal(pinZip.file(/alignment-pin-1\.3mf$/).length, 1);
  await inspectFiles(pinZip, [360, 380, 100]);

  if (process.env.QA_FRONT_FIXTURE) {
    const { writeFile } = await import('node:fs/promises');
    const batch = new JSZip();
    for (const [type, archive] of [['front', frontZip], ['plug', plugZip], ['pin', pinZip]]) {
      for (const file of Object.values(archive.files).filter(f => f.name.endsWith('.3mf')))
        batch.file(type + '/' + file.name, await file.async('nodebuffer'));
    }
    await writeFile(process.env.QA_FRONT_FIXTURE, await batch.generateAsync({ type: 'nodebuffer' }));
  }
  await text('O');
  await step('look');
  await page.locator('.s-lights [data-light="front"]').click();
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('opensign3d-text-draft-v1')).lighting ?? 'front') === 'front');
  await step('size');
  await height(330);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
  await context.setOffline(true);
  await page.reload();
  await page.locator('[data-intent="resume"]').click();
  await page.waitForFunction(() => !document.querySelector('#saveProject').disabled);
  await step('size');
  await page.locator('#sPrinter').selectOption({ label: 'Bambu Lab A1 mini — 180 × 180 mm bed' });
  await page.locator('#sPlanFromFit').click();
  await kit(/[1-9]\d* cuts?/);
  assert.deepEqual(errors, []);
  console.log(`Print pieces browser smoke passed (${count} automatic and ${customCount} manual 3MF files checked, mobile and offline).`);
} finally {
  await browser?.close();
  server.kill();
}
