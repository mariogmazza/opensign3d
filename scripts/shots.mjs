// Playwright screenshot + smoke pass for OpenSign3D v2.
// Uses the locally installed Chromium (playwright downloads don't work in
// this environment). Serves dist/ via vite preview, walks the landing and
// Step 1 at phone and tablet sizes, and fails on any page error.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restorePassedFrames } from './passed-guard.mjs';

const appDir = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const outDir = path.resolve(appDir, '../shots');
mkdirSync(outDir, { recursive: true });

const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}/`;

// Spawn vite's own entry point so `server` IS the vite process — killing
// an npx wrapper leaves the server behind and poisons the next run.
const server = spawn(
  'node',
  ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--host', '127.0.0.1'],
  { cwd: appDir, stdio: 'pipe' },
);

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Preview server never came up');
}

const errors = [];
const warnings = [];

async function newPage(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    // External CDN resource failures (the progressive-enhancement UI font
    // stylesheet) are warnings, not app errors — fallbacks render.
    if (msg.text().includes('Failed to load resource')) {
      warnings.push(`resource: ${msg.text()}`);
    } else {
      errors.push(`console: ${msg.text()}`);
    }
  });
  return page;
}

async function waitForPlate(page) {
  await page.waitForFunction(
    () => document.body.textContent?.includes("Check passed"),
    { timeout: 30000 },
  );
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  // --- Phone landing (primary deliverable: mobile first) ---
  const phone = await newPage(browser, 390, 844);
  await phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(phone);
  await phone.waitForTimeout(600);
  await phone.screenshot({ path: path.join(outDir, 'wave1-phone.png') });
  console.log('shot: wave1-phone.png (landing, 390x844)');

  // --- Phone Step 1: type a word, wait for real 3D + plate ---
  await phone.getByRole('button', { name: /I want to customize everything/ }).click();
  await phone.getByText('Inspect the hollow letters & dimensions', { exact: true }).click();
  await phone.waitForSelector('.viewport-box canvas', { timeout: 20000 });
  const input = phone.locator('.card .word-input').first();
  await input.fill('CAFE');
  await phone.waitForFunction(
    () => document.querySelector('.viewport-status')?.textContent?.includes('MM³'),
    { timeout: 30000 },
  );
  await phone.waitForFunction(
    () => document.body.textContent?.includes('4 letters, real outlines'),
    { timeout: 30000 },
  );
  await phone.waitForTimeout(900); // let the 3D frame settle
  // Full-page shot: Step 1 must show the word, the 3D sign AND the
  // dimension plate in one deliverable image. The fixed step bar is
  // hidden for this capture only — in a stitched full-page screenshot it
  // otherwise paints over the middle of the page (verified by hand:
  // with it hidden, the 3D sign is correctly centred in its card).
  await phone.addStyleTag({ content: '.stepbar{display:none !important}' });
  await phone.screenshot({ path: path.join(outDir, 'wave1-step1-phone.png'), fullPage: true });
  console.log('shot: wave1-step1-phone.png (Step 1 full page, CAFE in 3D, 390 wide)');
  await phone.close();

  // --- Tablet landing ---
  const tablet = await newPage(browser, 820, 1180);
  await tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(tablet);
  await tablet.waitForTimeout(600);
  await tablet.screenshot({ path: path.join(outDir, 'wave1-tablet.png') });
  console.log('shot: wave1-tablet.png (landing, 820x1180)');
  await tablet.close();

  // --- Wave 2, phone: oversize BAKERY 250mm on an A1 mini, Step 2 split ---
  const w2phone = await newPage(browser, 390, 844);
  await w2phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w2phone);
  await w2phone.evaluate(() => {
    const os = window.__os3d;
    os.updateProject({ text: 'BAKERY', letterHeightMm: 250, printerId: 'a1-mini' });
  });
  await w2phone.getByRole('button', { name: /I want to customize everything/ }).click();
  await w2phone.waitForTimeout(400);
  await w2phone.getByRole('button', { name: /^2 Size$/ }).click();
  await w2phone.waitForFunction(
    () => document.body.textContent?.includes('prints in') && document.body.textContent?.includes('pieces'),
    { timeout: 30000 },
  );
  await w2phone.waitForTimeout(800);
  // Scroll the bed plate into view for the deliverable shot.
  await w2phone.evaluate(() => {
    document.querySelectorAll('.card')[2]?.scrollIntoView({ block: 'start' });
  });
  await w2phone.waitForTimeout(500);
  await w2phone.screenshot({ path: path.join(outDir, 'wave2-phone.png') });
  console.log('shot: wave2-phone.png (Step 2 oversize split, 390x844)');

  // --- Wave 2, phone: cut editor open on the oversize letter ---
  await w2phone.getByRole('button', { name: /Adjust the cuts/ }).click();
  await w2phone.waitForFunction(
    () => document.body.textContent?.includes('Move the cut'),
    { timeout: 20000 },
  );
  await w2phone.evaluate(() => window.scrollTo(0, 0));
  await w2phone.waitForTimeout(600);
  await w2phone.screenshot({ path: path.join(outDir, 'wave2-cuteditor-phone.png') });
  console.log('shot: wave2-cuteditor-phone.png (cut editor, 390x844)');
  await w2phone.close();

  // --- Wave 2, tablet: Step 2 normal fit (OPEN 150 on the Voron) ---
  const w2tablet = await newPage(browser, 820, 1180);
  await w2tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w2tablet);
  await w2tablet.getByRole('button', { name: /I want to customize everything/ }).click();
  await w2tablet.waitForTimeout(400);
  await w2tablet.getByRole('button', { name: /^2 Size$/ }).click();
  await w2tablet.waitForFunction(
    () => document.body.textContent?.includes('fits the Voron 2.4 350 bed whole') || document.body.textContent?.includes('No cuts needed') || document.body.textContent?.includes('every letter fits'),
    { timeout: 30000 },
  );
  await w2tablet.waitForTimeout(800);
  await w2tablet.evaluate(() => {
    document.querySelectorAll('.card')[2]?.scrollIntoView({ block: 'start' });
  });
  await w2tablet.waitForTimeout(500);
  await w2tablet.screenshot({ path: path.join(outDir, 'wave2-tablet.png') });
  console.log('shot: wave2-tablet.png (Step 2 normal fit, 820x1180)');
  await w2tablet.close();

  // --- Wave 3, phone: Step 3 section plate, NIGHT, hot spots showing ---
  // A deliberately shallow sign (20 mm) so the D/P rule predicts dots:
  // the night preview must draw them, honestly labelled.
  const w3phone = await newPage(browser, 390, 844);
  await w3phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w3phone);
  await w3phone.evaluate(() => {
    window.__os3d.updateProject({ text: 'CAFE', depthMm: 20 });
  });
  await w3phone.getByRole('button', { name: /I want to customize everything/ }).click();
  await w3phone.waitForTimeout(400);
  await w3phone.getByRole('button', { name: /^3 Light$/ }).click();
  await w3phone.waitForFunction(
    () => document.body.textContent?.includes('Inside your narrowest letter'),
    { timeout: 30000 },
  );
  await w3phone.getByRole('button', { name: /Night/ }).click();
  await w3phone.waitForTimeout(500);
  await w3phone.evaluate(() => {
    const el = [...document.querySelectorAll('.plate-head')].find((n) =>
      n.textContent?.includes('Inside your narrowest'),
    );
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await w3phone.waitForTimeout(500);
  await w3phone.screenshot({ path: path.join(outDir, 'wave3-phone.png') });
  console.log('shot: wave3-phone.png (Step 3 section plate, night + hot spots, 390x844)');
  await w3phone.close();

  // --- Wave 3, tablet: Step 3 section plate, DAY, healthy sign ---
  const w3tablet = await newPage(browser, 820, 1180);
  await w3tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w3tablet);
  await w3tablet.getByRole('button', { name: /I want to customize everything/ }).click();
  await w3tablet.waitForTimeout(400);
  await w3tablet.getByRole('button', { name: /^3 Light$/ }).click();
  await w3tablet.waitForFunction(
    () => document.body.textContent?.includes('Inside your narrowest letter'),
    { timeout: 30000 },
  );
  await w3tablet.waitForTimeout(600);
  await w3tablet.evaluate(() => {
    const el = [...document.querySelectorAll('.plate-head')].find((n) =>
      n.textContent?.includes('Inside your narrowest'),
    );
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await w3tablet.waitForTimeout(500);
  await w3tablet.screenshot({ path: path.join(outDir, 'wave3-tablet.png') });
  console.log('shot: wave3-tablet.png (Step 3 section plate, day, 820x1180)');
  await w3tablet.close();

  // --- Wave 3, phone: Step 2 after the bed-load disclosure polish ---
  const w3step2 = await newPage(browser, 390, 844);
  await w3step2.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w3step2);
  await w3step2.evaluate(() => {
    window.__os3d.updateProject({ text: 'BAKERY', letterHeightMm: 250, printerId: 'a1-mini' });
  });
  await w3step2.getByRole('button', { name: /I want to customize everything/ }).click();
  await w3step2.waitForTimeout(400);
  await w3step2.getByRole('button', { name: /^2 Size$/ }).click();
  await w3step2.waitForFunction(
    () => document.body.textContent?.includes('See how each piece sits on the bed'),
    { timeout: 30000 },
  );
  await w3step2.waitForTimeout(600);
  await w3step2.evaluate(() => {
    document.querySelectorAll('.card')[2]?.scrollIntoView({ block: 'start' });
  });
  await w3step2.waitForTimeout(500);
  await w3step2.screenshot({ path: path.join(outDir, 'wave3-step2-phone.png') });
  console.log('shot: wave3-step2-phone.png (Step 2, bed loads collapsed, 390x844)');
  await w3step2.close();

  // --- Wave 4, phone: Step 6 kit — piece list in print order + downloads ---
  const w4phone = await newPage(browser, 390, 844);
  await w4phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w4phone);
  await w4phone.getByRole('button', { name: /I want to customize everything/ }).click();
  await w4phone.waitForTimeout(400);
  await w4phone.getByRole('button', { name: /^6 Print$/ }).click();
  await w4phone.waitForFunction(
    () => document.body.textContent?.includes('Everything checked and ready'),
    { timeout: 45000 },
  );
  await w4phone.waitForTimeout(600);
  await w4phone.evaluate(() => window.scrollTo(0, 0));
  await w4phone.waitForTimeout(400);
  await w4phone.screenshot({ path: path.join(outDir, 'wave4-phone.png') });
  console.log('shot: wave4-phone.png (Step 6 kit, downloads live, 390x844)');
  await w4phone.close();

  // --- Wave 4, tablet: Step 5 guided inspection ---
  const w4tablet = await newPage(browser, 820, 1180);
  await w4tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w4tablet);
  await w4tablet.getByRole('button', { name: /I want to customize everything/ }).click();
  await w4tablet.waitForTimeout(400);
  await w4tablet.getByRole('button', { name: /^5 Look$/ }).click();
  await w4tablet.waitForFunction(
    () => document.body.textContent?.includes('The guided inspection'),
    { timeout: 45000 },
  );
  await w4tablet.waitForTimeout(600);
  await w4tablet.evaluate(() => {
    const el = [...document.querySelectorAll('h2')].find((n) =>
      n.textContent?.includes('guided inspection'),
    );
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await w4tablet.waitForTimeout(500);
  await w4tablet.screenshot({ path: path.join(outDir, 'wave4-tablet.png') });
  console.log('shot: wave4-tablet.png (Step 5 inspection, 820x1180)');
  await w4tablet.close();

  // --- Wave 4, phone: Step 1 with the faces lifted off the hollow shells ---
  const w4shell = await newPage(browser, 390, 844);
  await w4shell.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w4shell);
  await w4shell.getByRole('button', { name: /I want to customize everything/ }).click();
  await w4shell.getByText('Inspect the hollow letters & dimensions', { exact: true }).click();
  await w4shell.waitForSelector('.viewport-box canvas', { timeout: 20000 });
  await w4shell.getByRole('button', { name: /Lift the faces/ }).click();
  await w4shell.waitForTimeout(1200); // parts rebuild + a settled 3D frame
  await w4shell.evaluate(() => {
    document.querySelector('.viewport-card')?.scrollIntoView({ block: 'start' });
  });
  await w4shell.waitForTimeout(500);
  await w4shell.screenshot({ path: path.join(outDir, 'wave4-shell-phone.png') });
  console.log('shot: wave4-shell-phone.png (Step 1, faces lifted, hollow shells, 390x844)');
  await w4shell.close();

  // --- Wave 5, phone: Step 4 outdoors — weather kit changes + notes ---
  const w5phone = await newPage(browser, 390, 844);
  await w5phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w5phone);
  await w5phone.evaluate(() => {
    window.__os3d.updateProject({ text: 'CAFE', environment: 'exposed', material: 'asa' });
  });
  await w5phone.getByRole('button', { name: /I want to customize everything/ }).click();
  await w5phone.waitForTimeout(400);
  await w5phone.getByRole('button', { name: /^4 Place$/ }).click();
  await w5phone.waitForFunction(
    () => document.body.textContent?.includes('FIG. 4 — SECTION'),
    { timeout: 45000 },
  );
  await w5phone.waitForTimeout(800);
  await w5phone.evaluate(() => {
    const el = [...document.querySelectorAll('h2')].find((n) =>
      n.textContent?.includes('What the weather kit changed'),
    );
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await w5phone.waitForTimeout(500);
  await w5phone.screenshot({ path: path.join(outDir, 'wave5-phone.png') });
  console.log('shot: wave5-phone.png (Step 4 outdoors, weather kit, 390x844)');
  await w5phone.close();

  // --- Wave 5, tablet: Step 4 wiring diagram plate ---
  const w5tablet = await newPage(browser, 820, 1180);
  await w5tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w5tablet);
  await w5tablet.evaluate(() => {
    window.__os3d.updateProject({ text: 'CAFE', environment: 'exposed', material: 'asa' });
  });
  await w5tablet.getByRole('button', { name: /I want to customize everything/ }).click();
  await w5tablet.waitForTimeout(400);
  await w5tablet.getByRole('button', { name: /^4 Place$/ }).click();
  await w5tablet.waitForFunction(
    () => document.body.textContent?.includes('FIG. 5 — WIRING'),
    { timeout: 45000 },
  );
  await w5tablet.waitForTimeout(800);
  await w5tablet.evaluate(() => {
    const el = [...document.querySelectorAll('.plate-head')].find((n) =>
      n.textContent?.includes('FIG. 5'),
    );
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await w5tablet.waitForTimeout(500);
  await w5tablet.screenshot({ path: path.join(outDir, 'wave5-tablet.png') });
  console.log('shot: wave5-tablet.png (Step 4 wiring plate, 820x1180)');
  await w5tablet.close();

  // --- Wave 5, phone: Step 6 kit for the outdoor sign ---
  const w5kit = await newPage(browser, 390, 844);
  await w5kit.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w5kit);
  await w5kit.evaluate(() => {
    window.__os3d.updateProject({ text: 'CAFE', environment: 'exposed', material: 'asa' });
  });
  await w5kit.getByRole('button', { name: /I want to customize everything/ }).click();
  await w5kit.waitForTimeout(400);
  await w5kit.getByRole('button', { name: /^6 Print$/ }).click();
  await w5kit.waitForFunction(
    () => document.body.textContent?.includes('Everything checked and ready'),
    { timeout: 60000 },
  );
  await w5kit.waitForTimeout(600);
  await w5kit.evaluate(() => window.scrollTo(0, 0));
  await w5kit.waitForTimeout(400);
  await w5kit.screenshot({ path: path.join(outDir, 'wave5-kit-phone.png') });
  console.log('shot: wave5-kit-phone.png (Step 6 outdoor kit, 390x844)');
  await w5kit.close();

  // --- Wave 6, phone: the FINAL landing (Phase 8 full build) ---
  const w6phone = await newPage(browser, 390, 844);
  await w6phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w6phone);
  await w6phone.waitForTimeout(600);
  await w6phone.screenshot({ path: path.join(outDir, 'wave6-phone.png') });
  console.log('shot: wave6-phone.png (final landing, 390x844)');
  await w6phone.close();

  // --- Wave 6, tablet: final Step 6 — kit, downloads, buy list ---
  const w6tablet = await newPage(browser, 820, 1180);
  await w6tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w6tablet);
  await w6tablet.getByRole('button', { name: /I want to customize everything/ }).click();
  await w6tablet.waitForTimeout(400);
  await w6tablet.getByRole('button', { name: /^6 Print$/ }).click();
  await w6tablet.waitForFunction(
    () => document.body.textContent?.includes('Everything checked and ready'),
    { timeout: 60000 },
  );
  await w6tablet.waitForTimeout(600);
  await w6tablet.evaluate(() => {
    const el = [...document.querySelectorAll('h2')].find((n) =>
      n.textContent?.includes('buy list'),
    );
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await w6tablet.waitForTimeout(500);
  await w6tablet.screenshot({ path: path.join(outDir, 'wave6-tablet.png') });
  console.log('shot: wave6-tablet.png (final Step 6, buy list, 820x1180)');
  await w6tablet.close();

  // --- Wave 6, phone: final Step 5 guided inspection ---
  const w6step5 = await newPage(browser, 390, 844);
  await w6step5.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w6step5);
  await w6step5.getByRole('button', { name: /I want to customize everything/ }).click();
  await w6step5.waitForTimeout(400);
  await w6step5.getByRole('button', { name: /^5 Look$/ }).click();
  await w6step5.waitForFunction(
    () => document.body.textContent?.includes('The guided inspection'),
    { timeout: 45000 },
  );
  await w6step5.waitForTimeout(600);
  await w6step5.evaluate(() => {
    const el = [...document.querySelectorAll('h2')].find((n) =>
      n.textContent?.includes('guided inspection'),
    );
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await w6step5.waitForTimeout(500);
  await w6step5.screenshot({ path: path.join(outDir, 'wave6-step5-phone.png') });
  console.log('shot: wave6-step5-phone.png (final Step 5 inspection, 390x844)');
  await w6step5.close();

  // --- Wave 6, desktop sanity: 1280 wide, landing + Step 1 render ---
  const w6desk = await newPage(browser, 1280, 900);
  await w6desk.goto(BASE, { waitUntil: 'networkidle' });
  await waitForPlate(w6desk);
  await w6desk.getByRole('button', { name: /I want to customize everything/ }).click();
  await w6desk.getByText('Inspect the hollow letters & dimensions', { exact: true }).click();
  await w6desk.waitForSelector('.viewport-box canvas', { timeout: 20000 });
  await w6desk.waitForTimeout(800);
  console.log('desktop 1280 sanity: landing + Step 1 3D rendered, errors counted globally');
  await w6desk.close();

  await browser.close();
} finally {
  server.kill('SIGTERM');
}

restorePassedFrames();

for (const w of warnings) console.warn('warning:', w);
if (errors.length > 0) {
  console.error(`\n${errors.length} page error(s):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('\nPlaywright pass complete: zero page errors.');
