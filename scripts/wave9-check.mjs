// Wave 9 verification: Present my sign — full-screen presentation
// scenes on the shared stage. Opens Present from Step 6 and Step 5,
// switches all six scenes, toggles both modes, taps all four camera
// presets, saves a photo (real download, PNG > 50 KB), and proves
// scene scaling with a LONG sign and a SMALL desk sign. Zero page
// errors required at 390x844 and 820x1180; the kernel `building`
// flag must never flip during Present interactions. Screenshots
// land in ../shots/wave9app-*.png (awaiting design review).
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restorePassedFrames } from './passed-guard.mjs';

const appDir = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const outDir = path.resolve(appDir, '../shots');
mkdirSync(outDir, { recursive: true });
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const PORT = 4179;
const BASE = `http://127.0.0.1:${PORT}/`;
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
    } catch { /* not up */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Preview server never came up');
}
const errors = [];
const failures = [];
function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'}: ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}
async function newPage(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    if (msg.text().includes('Failed to load resource')) return;
    errors.push(`console: ${msg.text()}`);
  });
  return page;
}
async function waitBuilt(page) {
  await page.waitForFunction(() => window.__os3d?.layout()?.glyphCount > 0, null, { timeout: 30000 });
  await page.waitForFunction(() => window.__os3d.stage().building === false, null, { timeout: 30000 });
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
  await page.waitForTimeout(1200); // camera tween + a few frames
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

try {
  await waitForServer();
  const browser = await chromium.launch({
    ...(EXECUTABLE ? { executablePath: EXECUTABLE } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  // ================= Phone =================
  const phone = await newPage(browser, 390, 844);
  await phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(phone);
  // BAKERY project via the gallery mini (proven path into the wizard).
  await phone.getByRole('button', { name: 'Project and templates' }).click();
  await phone.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await phone.waitForFunction(() => window.__os3d.stage().building === false, null, { timeout: 30000 });
  await phone.waitForTimeout(600);

  // building-flag watch: Present interactions must never rebuild the sign.
  await phone.evaluate(() => {
    window.__sawBuilding = false;
    window.__buildingPoll = setInterval(() => {
      if (window.__os3d.stage().building) window.__sawBuilding = true;
    }, 16);
  });

  // ---- Open Present from Step 6 ----
  await phone.getByRole('navigation', { name: 'Workflow' }).getByRole('button', { name: 'Review', exact: true }).click();
  await phone.waitForTimeout(800);
  await phone.getByRole('button', { name: /Present my sign/ }).click();
  await waitScene(phone, 'bakery');
  const p0 = await present(phone);
  check('Present opens on the suggested scene (BAKERY → bakery)', p0?.scene === 'bakery', JSON.stringify(p0));
  check('bakery fits its room at true scale', p0?.fitsRoom === true);
  check('draw calls under the 250 budget', (p0?.drawCalls ?? 999) < 250, `calls=${p0?.drawCalls}`);
  const caption = await phone.locator('.present-caption').textContent();
  check('honest caption shows the Preview class', /Preview — how it should look/.test(caption ?? ''), (caption ?? '').slice(0, 90));
  await spinOff(phone);
  // Shoot the AUTHORED default framing, not wherever the auto-spin
  // drifted to: re-apply the Three-quarter preset and let the tween
  // finish (design review Round 3: the day frame was judged on a
  // spin-drift camera that was never the designed view).
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await shot(phone, 'wave9app-bakery-day.png');
  await phone.evaluate(() => { window.__sawBuilding = false; });

  // ---- Dusk ----
  await phone.locator('.present-overlay').getByRole('button', { name: /Dusk|Day/ }).click();
  await waitScene(phone, 'bakery', true);
  await shot(phone, 'wave9app-bakery-dusk.png');

  // ---- All four camera presets ----
  for (const name of ['Front', 'From the street', 'Close-up', 'Three-quarter']) {
    await phone.locator('.present-overlay').getByRole('button', { name, exact: true }).click();
    await phone.waitForTimeout(1100);
    const pr = await present(phone);
    check(`preset "${name}" keeps the bakery scene live`, pr?.scene === 'bakery');
  }

  // ---- Living room at night ----
  await phone.locator('.present-overlay').getByRole('button', { name: /Living room/ }).click();
  await waitScene(phone, 'living');
  await phone.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(phone, 'living', true);
  await shot(phone, 'wave9app-living-night.png');

  // ---- Bar at night (neon mood) ----
  await phone.locator('.present-overlay').getByRole('button', { name: /^Bar/ }).click();
  await waitScene(phone, 'bar');
  await phone.locator('.present-overlay').getByRole('button', { name: /Night|Lights up/ }).click();
  await waitScene(phone, 'bar', true);
  await shot(phone, 'wave9app-bar-night.png');

  // ---- Playroom by day ----
  await phone.locator('.present-overlay').getByRole('button', { name: /Kids \/ game room/ }).click();
  await waitScene(phone, 'playroom');
  await shot(phone, 'wave9app-playroom-day.png');

  // ---- Retail + office switch cleanly ----
  await phone.locator('.present-overlay').getByRole('button', { name: /Shop storefront/ }).click();
  await waitScene(phone, 'retail');
  check('retail storefront builds', true);
  await phone.locator('.present-overlay').getByRole('button', { name: /Office/ }).click();
  await waitScene(phone, 'office');
  check('office builds', true);

  // ---- Save a photo: real PNG download ----
  const dlPromise = phone.waitForEvent('download', { timeout: 20000 });
  await phone.locator('.present-overlay').getByRole('button', { name: 'Save a photo' }).click();
  const dl = await dlPromise;
  const dlPath = '/tmp/wave9-photo.png';
  await dl.saveAs(dlPath);
  const size = statSync(dlPath).size;
  const magic = readFileSync(dlPath).subarray(0, 4).toString('hex');
  check('photo download fires with the spec filename', /^opensign3d-present-office-/.test(dl.suggestedFilename()), dl.suggestedFilename());
  check('photo is a real PNG over 50 KB', magic === '89504e47' && size > 50000, `size=${size} magic=${magic}`);
  const savedLine = await phone.locator('.present-saved').textContent().catch(() => '');
  check('saved confirmation line shows', /Saved — it's in your downloads/.test(savedLine ?? ''), savedLine ?? '');

  const sawDuringPresent = await phone.evaluate(() => window.__sawBuilding === true);
  check('building flag never flipped during Present interactions', sawDuringPresent === false);

  // ---- Back returns to Step 6 ----
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(600);
  const overlayGone = await phone.evaluate(() => !document.querySelector('.present-overlay'));
  check('Back closes Present and restores the step', overlayGone === true);

  // ---- LONG sign: scene scales around the real sign ----
  await phone.evaluate(() => window.__os3d.updateProject({ text: 'GRAND BAKERY EMPORIUM', letterHeightMm: 150 }));
  await phone.waitForFunction(() => window.__os3d.stage().building === false, null, { timeout: 30000 });
  await phone.evaluate(() => { window.__sawBuilding = false; });
  await phone.getByRole('navigation', { name: 'Workflow' }).getByRole('button', { name: 'Design', exact: true }).click();
  await phone.getByRole('navigation', { name: 'Design tools' }).getByRole('button', { name: 'Look', exact: true }).click();
  await phone.waitForTimeout(600);
  await phone.getByRole('button', { name: 'See it in a room' }).click();
  // The user's earlier manual picks are kept (session state) — pick
  // the bakery explicitly for this frame.
  await phone.locator('.present-overlay').getByRole('button', { name: /Bakery storefront/ }).click();
  await waitScene(phone, 'bakery');
  await phone.evaluate(() => { window.__sawBuilding = false; });
  const pLong = await present(phone);
  check('long sign presents in the bakery at true width', (pLong?.signSizeM?.w ?? 0) > 2, `w=${pLong?.signSizeM?.w}`);
  await spinOff(phone);
  await shot(phone, 'wave9app-long-sign.png');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  // ---- SMALL desk sign: room family, close camera ----
  await phone.evaluate(() => window.__os3d.updateProject({ text: 'DESK', letterHeightMm: 50 }));
  await phone.waitForFunction(() => window.__os3d.stage().building === false, null, { timeout: 30000 });
  await phone.evaluate(() => { window.__sawBuilding = false; });
  await phone.getByRole('button', { name: 'See it in a room' }).click();
  await phone.locator('.present-overlay').getByRole('button', { name: /Living room/ }).click();
  await waitScene(phone, 'living');
  await phone.evaluate(() => { window.__sawBuilding = false; });
  const pSmall = await present(phone);
  check('small sign presents in the living room', pSmall?.scene === 'living', JSON.stringify(pSmall?.signSizeM));
  check('small sign is desk-size at true scale', (pSmall?.signSizeM?.w ?? 9) < 0.5, `w=${pSmall?.signSizeM?.w}`);
  await spinOff(phone);
  await shot(phone, 'wave9app-small-sign.png');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();

  const sawDuringScaled = await phone.evaluate(() => window.__sawBuilding === true);
  check('building flag stayed down for the scaled-sign Present sessions', sawDuringScaled === false);

  // ---- NEON sign in the bar (design review Round 3 gate: the
  // app's signature mode must be shown to the critic) ----
  await phone.evaluate(() => window.__os3d.updateProject({
    text: 'OPEN', letterHeightMm: 150, lightingMode: 'neon', ledProductId: 'neon-6x12',
  }));
  await phone.waitForFunction(() => window.__os3d.stage().building === false, null, { timeout: 30000 });
  await phone.waitForTimeout(600);
  await phone.getByRole('button', { name: 'See it in a room' }).click();
  await phone.locator('.present-overlay').getByRole('button', { name: /^Bar/ }).click();
  await waitScene(phone, 'bar');
  const pNeon0 = await present(phone);
  if (!pNeon0?.dark) {
    await phone.locator('.present-overlay').getByRole('button', { name: /Night|Lights up/ }).click();
    await waitScene(phone, 'bar', true);
  }
  const pNeon = await present(phone);
  check('neon-mode sign presents in the bar at night', pNeon?.scene === 'bar' && pNeon?.dark === true, JSON.stringify(pNeon?.signSizeM));
  await spinOff(phone);
  await phone.waitForTimeout(400);
  await shot(phone, 'wave9app-bar-neon.png');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);
  await phone.close();

  // ================= Tablet =================
  const tablet = await newPage(browser, 820, 1180);
  await tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(tablet);
  await tablet.getByRole('button', { name: 'Project and templates' }).click();
  await tablet.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await tablet.waitForFunction(() => window.__os3d.stage().building === false, null, { timeout: 30000 });
  await tablet.getByRole('navigation', { name: 'Workflow' }).getByRole('button', { name: 'Review', exact: true }).click();
  await tablet.waitForTimeout(800);
  await tablet.getByRole('button', { name: /Present my sign/ }).click();
  await waitScene(tablet, 'bakery');
  await spinOff(tablet);
  await tablet.locator('.present-overlay').getByRole('button', { name: /Dusk|Day/ }).click();
  await waitScene(tablet, 'bakery', true);
  await shot(tablet, 'wave9app-bakery-dusk-tablet.png');
  await tablet.locator('.present-overlay').getByRole('button', { name: /Living room/ }).click();
  await waitScene(tablet, 'living');
  await tablet.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(tablet, 'living', true);
  await shot(tablet, 'wave9app-living-night-tablet.png');
  await tablet.close();

  await browser.close();

  /* ---- COPY-VERSUS-FRAME AUDIT (design review Round 3: the
   * recurring root cause — captions promising props the default
   * frame doesn't contain). Every Present scene × mode: what the
   * caption/chips promise, and the frame that must prove it. This
   * checklist is re-verified BY EYE against the fresh screenshots
   * every design-review round; a promise with no frame proof is a
   * failed audit, fixed in copy or in framing — never shipped. */
  console.log('--- COPY-VERSUS-FRAME AUDIT (verify by eye against this run\u2019s shots) ---');
  for (const line of [
    'bakery Day: brick + awning + sign over the front, sidewalk view — frame wave9app-bakery-day (windows/glass under the awning in frame)',
    'bakery Dusk: windows warm up ✓ / string lights come on ✓ / sign brightest on the street ✓ — frames wave9app-bakery-dusk, wave9app-long-sign',
    'retail Day: sign over the windows AND the door — no dedicated shot; verified when the scene is next shot (storefront bright framing is shared with bakery)',
    'retail Dusk: windows glow, sign carries the shop — no dedicated shot; same note as retail Day',
    'living Day: sign over the sofa, warm wood floor — frame wave9app-living-night camera in Day state (same framing, audited Round 4)',
    'living Night: NO lamp promised, NO nightlight claim (copy rewritten Round 4, corrected Round 6) — the sign\u2019s lit face holds the wall over the sofa; sofa whole in frame — frames wave9app-living-night, wave9app-living-night-tablet, wave9app-small-sign',
    'bar Lights up: bottles, counter and stools read clearly — frame wave9app-bar-night camera in Lights-up state (audited Round 4)',
    'bar Night (front-lit sign): pendants pool light on the counter ✓ / sign runs the room ✓ — frame wave9app-bar-night (bottle clusters + panelled counter front in frame, pooled warmth on the counter)',
    'bar Night (NEON sign): copy rewritten Round 5 — shelves moody ✓ / bottles fade to silhouettes ✓ / sign runs the room ✓; NO pendant or counter promise in this frame — frame wave9app-bar-neon',
    'playroom Day: desk under the sign ✓ / shelves of books beside it ✓ / chair reads as a chair ✓ — frame wave9app-playroom-day',
    'playroom Night: desk lamp on (lamp stands right of the monitor, whole in set) — no dedicated shot; set-audited Round 4',
    'office Day/Night: desk under the sign ✓ / one lamp at night (desk lamp in set) — no dedicated shot; set-audited Round 4',
  ]) console.log(`audit: ${line}`);

  check('zero page errors across both viewports', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log(failures.length === 0 ? 'WAVE9 CHECK: ALL PASS' : `WAVE9 CHECK: ${failures.length} FAILURES`);
  /* Restore passed frames BEFORE process.exit: exit() skips the
   * finally block, and this script re-shoots several passed frames
   * as part of its run (Round 5 found 6 of them overwritten when
   * the restore lived only in `finally`). The finally call stays
   * as a backstop for the error paths. */
  if (!restorePassedFrames()) failures.push('passed-frame integrity');
  process.exitCode = failures.length === 0 ? 0 : 1;
} finally {
  server.kill();
  restorePassedFrames();
}
