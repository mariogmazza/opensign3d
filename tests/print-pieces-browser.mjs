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
    await page.waitForFunction(() => document.querySelector('#sSplitDownload:not([hidden])') ||
      (!document.querySelector('#sPlanCuts').disabled && document.querySelector('#sSplitStatus').textContent), null, { timeout: 20000 });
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
  let count = 0;
  for (const file of Object.values(zip.files).filter(f => f.name.endsWith('.3mf'))) {
    const model = await JSZip.loadAsync(await file.async('nodebuffer'));
    const source = await model.file('3D/3dmodel.model').async('string');
    const vertices = [...source.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g)].map(m => m.slice(1).map(Number));
    assert.ok(vertices.length >= 4, file.name);
    for (let axis = 0; axis < 3; axis++) {
      const coords = vertices.map(v => v[axis]);
      assert.ok(Math.min(...coords) >= (axis < 2 ? 2.999 : 0), file.name);
      assert.ok(Math.max(...coords) <= (axis < 2 ? 177.001 : 180), file.name);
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
  assert.ok(count > 3);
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
  console.log(`Print pieces browser smoke passed (${count} oversized-part 3MF files checked, mobile and offline).`);
} finally {
  await browser?.close();
  server.kill();
}
