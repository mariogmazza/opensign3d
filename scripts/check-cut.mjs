import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const port = 4176;
const base = `http://127.0.0.1:${port}/`;
const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(base)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error('Cut preview failed to start');
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.body.textContent.includes('Check passed'), null, { timeout: 60000 });
  await page.evaluate(() => window.__os3d.updateProject({ text: 'BAKERY', letterHeightMm: 250, printerId: 'a1-mini', manualCuts: [] }));
  await page.getByRole('button', { name: /I want to customize everything/ }).click();
  await page.getByRole('button', { name: /^2 Size$/ }).click();
  await page.waitForFunction(() => window.__os3d.plan()?.cuts.some(cut => cut.glyphIndex === 0), null, { timeout: 60000 });
  await page.getByRole('button', { name: 'Adjust the cuts' }).click();
  await page.locator('.cut-help summary').click();
  await page.getByRole('button',{name:/Play example/}).click();
  await page.waitForFunction(()=>document.querySelector('.cut-help video').currentTime>0.15);
  await page.getByRole('button',{name:'Pause example'}).click();
  await page.locator('.cut-help').screenshot({path:'../shots/cut-help-390.png'});
  await page.locator('.cut-help summary').click();
  const cut = page.getByRole('group', { name: 'Select a cut' }).getByRole('button').first();
  await cut.click();
  const count = () => page.evaluate(() => window.__os3d.project.value.manualCuts.length);
  if (await count() !== 0) throw new Error('Selecting an automatic cut must not pin it');
  const nudge = page.getByRole('button', { name: 'Move cut forward 1 mm' });
  await nudge.click();
  await page.waitForFunction(() => window.__os3d.project.value.manualCuts.length === 1);
  const first = await page.evaluate(() => window.__os3d.project.value.manualCuts[0].atMm);
  await nudge.click();
  await page.waitForFunction(at => window.__os3d.project.value.manualCuts[0]?.atMm === at + 1, first);
  if (await count() !== 1) throw new Error('Nudging twice must edit the same pinned cut');
  await page.getByRole('button', { name: 'Dovetail slide key', exact: true }).click();
  await page.waitForFunction(() => window.__os3d.project.value.manualCuts[0]?.connector === 'dovetail');
  if (await count() !== 1) throw new Error('Connector editing duplicated the cut');
  mkdirSync('../shots', { recursive: true });
  await page.screenshot({ path: '../shots/cut-guided-phone.png', fullPage: true });
  await page.getByRole('button', { name: 'Remove this cut' }).click();
  await page.waitForFunction(() => window.__os3d.project.value.manualCuts.length === 0);
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('CUT OK: select, pin, nudge, connector, remove; no page errors (390×844)');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
