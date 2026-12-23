/**
 * Wave 10 acceptance (the aesthetic pass — BENCHMARK.md):
 *  - the hero combination end-to-end in the browser: Sacramento
 *    script + neon builds, and Present opens on the BEDROOM for a
 *    name sign (the name rule), pink tube from the user's colour;
 *  - bedroom day + night (THE benchmark frame), studio day/evening,
 *    brick night, greenery night, and a living-night re-shot under
 *    a NEW filename showing the grade on an existing scene;
 *  - Save a photo from the bedroom night frame: real PNG, and the
 *    pixels themselves carry the grade (pink wash present in the
 *    wall region, corners darker than the centre — the vignette
 *    composited into the capture);
 *  - the four new scenes build with draw calls in budget, the
 *    building flag never flips during Present, the copy-versus-
 *    frame audit is printed for every shot, and the passed frames
 *    are restored byte-identical at the end (passed-guard).
 * Run: npm run build && node scripts/wave10-check.mjs [port]
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restorePassedFrames } from './passed-guard.mjs';

const appDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(appDir, '..', 'shots');
const PORT = process.argv[2] ?? '4317';
const BASE = `http://127.0.0.1:${PORT}/`;
const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], { cwd: appDir, stdio: 'ignore' });
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('preview server did not come up');
}

async function newPage(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check('page has no uncaught errors', false, String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    // Same filter as the wave 7–9 harnesses: resource-load failures
    // (the offline Google Fonts stylesheet, and the art-swap probes
    // for Code2Image files that have not landed yet) are expected.
    if (m.text().includes('Failed to load resource')) return;
    check('console has no errors', false, m.text().slice(0, 200));
  });
  return page;
}
async function waitBuilt(page) {
  await page.waitForFunction(() => !!window.__os3d, { timeout: 30000 });
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
}
const present = (page) => page.evaluate(() => window.__os3dStage?.present ?? null);
async function waitScene(page, scene, dark) {
  await page.waitForFunction(
    (s) => {
      const pr = window.__os3dStage?.present;
      return pr && pr.scene === s.scene && (s.dark === undefined || pr.dark === s.dark);
    },
    { scene, dark },
    { timeout: 45000 },
  );
  await page.waitForTimeout(1200);
}
async function spinOff(page) {
  const btn = page.locator('.present-overlay').getByRole('button', { name: /Spin/ });
  const label = await btn.textContent().catch(() => '');
  if (label && label.includes('on')) await btn.click();
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(outDir, name) });
  console.log(`shot: ${name}`);
}
async function audit(page, label) {
  const a = await page.evaluate(() => {
    const pr = window.__os3dStage?.present;
    const chips = [...document.querySelectorAll('.present-overlay .chip')].map((c) => c.textContent.trim());
    const caption = document.querySelector('.present-caption')?.textContent ?? '';
    const btns = [...document.querySelectorAll('.present-actions button')].map((b) => b.textContent.trim());
    return { scene: pr?.scene, dark: pr?.dark, signSizeM: pr?.signSizeM, chips, caption, btns };
  });
  console.log(`  [audit ${label}] scene=${a.scene} dark=${a.dark} sign=${a.signSizeM ? `${a.signSizeM.w.toFixed(2)}x${a.signSizeM.h.toFixed(2)}m` : '?'}`);
  console.log(`    chips: ${a.chips.join(' | ')}`);
  console.log(`    buttons: ${a.btns.join(' | ')}`);
  console.log(`    caption: ${a.caption}`);
  return a;
}
async function openPresent(page) {
  await page.getByRole('button', { name: /^6 Print$/ }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: /Present my sign/ }).click();
  await page.waitForTimeout(900);
  // The building watch measures only what happens INSIDE Present
  // (scene switches, modes, presets, photo) — it restarts once
  // the overlay is up and the step stage has settled behind it,
  // the same discipline as the wave 9 harness.
  await page.evaluate(() => { window.__sawBuilding = false; });
}
async function setProject(page, patch) {
  await page.evaluate((p) => window.__os3d.updateProject(p), patch);
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 45000 });
  await page.waitForTimeout(500);
  // A project edit legitimately rebuilds the sign — the building
  // watch measures only what happens INSIDE Present, so it
  // restarts from every settled project (the wave 9 harness did
  // the same between its Present sections).
  await page.evaluate(() => { window.__sawBuilding = false; });
}

const NEON_TRIM = { shell: '#3A2E33', base: '#241C20' };
try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  // ================= Phone =================
  const phone = await newPage(browser, 390, 844);
  await phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(phone);
  // The Code2Image artwork ships in public/art/ — every file the
  // scenes reference must actually serve (no placeholder surfaces).
  const artFiles = [
    'print-eucalyptus.png', 'print-peony.png', 'print-citrus.png', 'print-fern.png',
    'wallpaper-floral-dark.png', 'foliage-greenery.png', 'rug-terracotta-bordered.png',
    'rug-terracotta-tile.png', 'bakery-menu-board.png', 'bakery-window-card.png',
  ];
  const artStatus = await phone.evaluate(async (files) => {
    const out = {};
    for (const f of files) {
      const r = await fetch(`art/${f}`);
      out[f] = r.status;
    }
    return out;
  }, artFiles);
  check('all 10 Code2Image art files serve', Object.values(artStatus).every((s) => s === 200), JSON.stringify(artStatus));
  await phone.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone.waitForTimeout(600);
  await phone.evaluate(() => {
    window.__sawBuilding = false;
    window.__buildingPoll = setInterval(() => {
      if (window.__os3d.stage().building) window.__sawBuilding = true;
    }, 16);
  });

  // ---- A: THE BENCHMARK — Sacramento 'Sophia', pink neon, bedroom ----
  await setProject(phone, {
    text: 'Sophia', fontId: 'sacramento', letterHeightMm: 400,
    lightingMode: 'neon', ledProductId: 'neon-6x12',
    colors: { ...NEON_TRIM, face: '#FF5CA8' },
  });
  await openPresent(phone);
  await waitScene(phone, 'bedroom');
  const pa = await present(phone);
  check('A name sign opens Present on the bedroom (name rule)', pa?.scene === 'bedroom', JSON.stringify(pa));
  check('bedroom fits its room at true scale', pa?.fitsRoom === true);
  check('bedroom draw calls under the 250 budget', (pa?.drawCalls ?? 999) < 250, `calls=${pa?.drawCalls}`);
  const caption = await phone.locator('.present-caption').textContent();
  check('honest caption shows the Preview class', /Preview — how it should look/.test(caption ?? ''), (caption ?? '').slice(0, 90));
  await spinOff(phone);
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await shot(phone, 'wave10-bedroom-day.png');
  await audit(phone, 'bedroom-day');
  await phone.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(phone, 'bedroom', true);
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await shot(phone, 'wave10-bedroom-night.png');
  await audit(phone, 'bedroom-night — THE benchmark frame');

  // Save a photo of the benchmark frame: the PNG must carry the grade.
  const dlPromise = phone.waitForEvent('download', { timeout: 20000 });
  await phone.locator('.present-overlay').getByRole('button', { name: 'Save a photo' }).click();
  const dl = await dlPromise;
  const dlPath = '/tmp/wave10-photo.png';
  await dl.saveAs(dlPath);
  const size = statSync(dlPath).size;
  const magic = readFileSync(dlPath).subarray(0, 4).toString('hex');
  check('photo filename is the bedroom night capture', dl.suggestedFilename() === 'opensign3d-present-bedroom-night.png', dl.suggestedFilename());
  check('photo is a real PNG over 50 KB', magic === '89504e47' && size > 50000, `size=${size}`);
  const px = await phone.evaluate(async (b64) => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = `data:image/png;base64,${b64}`; });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const sample = (x0, y0, x1, y1) => {
      const d = g.getImageData(Math.floor(x0), Math.floor(y0), Math.max(2, Math.floor(x1 - x0)), Math.max(2, Math.floor(y1 - y0))).data;
      let r = 0, gg = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 16) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
      return { r: r / n, g: gg / n, b: b / n };
    };
    const W = img.width, H = img.height;
    const wall = sample(W * 0.3, H * 0.08, W * 0.7, H * 0.3); // wall around the sign
    const corner = sample(0, 0, W * 0.1, H * 0.1);
    const centre = sample(W * 0.45, H * 0.45, W * 0.55, H * 0.55);
    const lum = (p) => 0.2126 * p.r + 0.7152 * p.g + 0.0722 * p.b;
    return { wall, pink: wall.r - wall.b, cornerLum: lum(corner), centreLum: lum(centre) };
  }, readFileSync(dlPath).toString('base64'));
  check('saved photo shows the pink wash on the wall', px.pink > 12, `r-b=${px.pink.toFixed(1)} wall=${JSON.stringify(px.wall)}`);
  check('saved photo carries the vignette (corners darker than centre)', px.cornerLum < px.centreLum - 4, `corner=${px.cornerLum.toFixed(1)} centre=${px.centreLum.toFixed(1)}`);
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  // ---- B: beauty studio, dimensional gold letters ----
  await setProject(phone, {
    text: 'LUMI', fontId: 'poppins-bold', letterHeightMm: 300,
    lightingMode: 'front', ledProductId: 'strip-5mm-120',
    colors: { shell: '#B08D3E', base: '#6B5320', face: '#D9B45B' },
  });
  await openPresent(phone);
  await phone.locator('.present-overlay').getByRole('button', { name: /Beauty studio/ }).click();
  await waitScene(phone, 'studio');
  const pb = await present(phone);
  check('studio builds within budget', (pb?.drawCalls ?? 999) < 250, `calls=${pb?.drawCalls}`);
  await spinOff(phone);
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await shot(phone, 'wave10-studio-day.png');
  await audit(phone, 'studio-day');
  await phone.locator('.present-overlay').getByRole('button', { name: /Evening|Day/ }).click();
  await waitScene(phone, 'studio', true);
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await shot(phone, 'wave10-studio-evening.png');
  await audit(phone, 'studio-evening');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  // ---- C: brick wall, warm-orange script neon ----
  await setProject(phone, {
    text: 'Lucky', fontId: 'sacramento', letterHeightMm: 200,
    lightingMode: 'neon', ledProductId: 'neon-6x12',
    colors: { ...NEON_TRIM, face: '#FF8C42' },
  });
  await openPresent(phone);
  await phone.locator('.present-overlay').getByRole('button', { name: /Brick wall/ }).click();
  await waitScene(phone, 'brick');
  const pc = await present(phone);
  check('brick builds within budget', (pc?.drawCalls ?? 999) < 250, `calls=${pc?.drawCalls}`);
  await spinOff(phone);
  await phone.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(phone, 'brick', true);
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await shot(phone, 'wave10-brick-night.png');
  await audit(phone, 'brick-night');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  // ---- D: greenery wall, pink script neon ----
  await setProject(phone, {
    text: 'Good Vibes', fontId: 'sacramento', letterHeightMm: 160,
    lightingMode: 'neon', ledProductId: 'neon-6x12',
    colors: { ...NEON_TRIM, face: '#FF5CA8' },
  });
  await openPresent(phone);
  await phone.locator('.present-overlay').getByRole('button', { name: /Greenery wall/ }).click();
  await waitScene(phone, 'greenery');
  const pd = await present(phone);
  check('greenery builds within budget', (pd?.drawCalls ?? 999) < 250, `calls=${pd?.drawCalls}`);
  await spinOff(phone);
  await phone.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(phone, 'greenery', true);
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await shot(phone, 'wave10-greenery-night.png');
  await audit(phone, 'greenery-night');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  const saw = await phone.evaluate(() => window.__sawBuilding === true);
  check('building flag never flipped during Wave 10 Present', saw === false);

  // ---- E+F: fresh page, the app's own seeded BAKERY project ----
  // The passed storefront framing was tuned on the seeded sign
  // (~0.99 m wide); a hand-set 0.48 m sign pulls the fit-to-sign
  // camera in twice as close and the windows leave the frame.
  // E and F therefore run on a fresh page with the seeded project
  // untouched — the exact path the wave 9 frames were shot on.
  const phone2 = await newPage(browser, 390, 844);
  await phone2.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(phone2);
  await phone2.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await phone2.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone2.waitForTimeout(600);
  await phone2.evaluate(() => {
    window.__sawBuilding = false;
    window.__buildingPoll = setInterval(() => {
      if (window.__os3d.stage().building) window.__sawBuilding = true;
    }, 16);
  });
  await openPresent(phone2);
  await waitScene(phone2, 'bakery');
  await spinOff(phone2);
  // E: an existing scene under the grade (new filename). No preset
  // click — the wave 9 living frame is the carried three-quarter.
  await phone2.locator('.present-overlay').getByRole('button', { name: /Living room/ }).click();
  await waitScene(phone2, 'living');
  await phone2.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(phone2, 'living', true);
  await shot(phone2, 'wave10-living-night-grade.png');
  await audit(phone2, 'living-night-grade');
  // F: the bakery's Code2Image pieces, in the window at dusk.
  await phone2.locator('.present-overlay').getByRole('button', { name: /Bakery storefront/ }).click();
  await waitScene(phone2, 'bakery');
  const pf = await present(phone2);
  if (!pf?.dark) {
    await phone2.locator('.present-overlay').getByRole('button', { name: /Dusk|Day/ }).click();
  }
  await waitScene(phone2, 'bakery', true);
  await phone2.waitForTimeout(1500); // let the art textures finish swapping in
  await shot(phone2, 'wave10-bakery-dusk-art.png');
  await audit(phone2, 'bakery-dusk-art');
  const saw2 = await phone2.evaluate(() => window.__sawBuilding === true);
  check('building flag never flipped (seeded-project session)', saw2 === false);
  await phone2.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone2.waitForTimeout(500);

  // ================= Tablet: benchmark frame at 820 =================
  const tablet = await newPage(browser, 820, 1180);
  await tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(tablet);
  await tablet.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await tablet.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await setProject(tablet, {
    text: 'Sophia', fontId: 'sacramento', letterHeightMm: 400,
    lightingMode: 'neon', ledProductId: 'neon-6x12',
    colors: { ...NEON_TRIM, face: '#FF5CA8' },
  });
  await openPresent(tablet);
  await waitScene(tablet, 'bedroom');
  await spinOff(tablet);
  await tablet.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(tablet, 'bedroom', true);
  await tablet.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await tablet.waitForTimeout(1200);
  await shot(tablet, 'wave10-bedroom-night-tablet.png');
  await audit(tablet, 'bedroom-night-tablet');

  await browser.close();
} finally {
  restorePassedFrames();
  server.kill();
}
console.log(failures === 0 ? '\nWAVE10 CHECKS: ALL PASS' : `\nWAVE10 CHECKS: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
