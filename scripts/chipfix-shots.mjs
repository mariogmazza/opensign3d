// Chip-finding verification shots (design review Round 5 FINDING —
// chip-row labels slicing mid-word at the right edge). Re-shoots the
// frames that showed the clipping, with the .fade-row overlay
// dissolve fix: Present bakery-dusk (scene row "Shop st…", camera
// row "From the stre…"), Present bar-neon (scene row cut through
// "Bakery", camera row "From the doo…"), and a step screen with a
// chip row (Step 2 context row — wraps, must show no slicing).
// Plus tight edge crops of the Present rows so the dissolve can be
// verified in frame at reading size. NOT a gate script — the critic
// re-verifies from these frames. Passed frames are restored by the
// guard in `finally`; this script never writes a passed filename.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restorePassedFrames } from './passed-guard.mjs';

const appDir = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const outDir = path.resolve(appDir, '../shots');
const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 4186;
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
async function newPage(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(`console: ${msg.text()}`);
    }
  });
  return page;
}
async function waitBuilt(page) {
  await page.waitForFunction(() => document.body.textContent?.includes('Check passed'), { timeout: 30000 });
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
}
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
async function clipShot(page, selector, name) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`no bounding box for ${selector}`);
  await page.screenshot({ path: path.join(outDir, name), clip: box });
  console.log(`clip: ${name} (${Math.round(box.width)}x${Math.round(box.height)})`);
}
async function fadeState(page, tag) {
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('.fade-row')].map((w) => ({
      left: w.getAttribute('data-fade-left'),
      right: w.getAttribute('data-fade-right'),
      row: w.querySelector('[class*=present-]')?.className ?? '',
    })),
  );
  console.log(`fade state [${tag}]:`, JSON.stringify(rows));
  return rows;
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  // ============ Phone: Present bakery-dusk ============
  const phone = await newPage(browser, 390, 844);
  await phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(phone);
  await phone.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone.waitForTimeout(600);
  await phone.getByRole('button', { name: /^6 Print$/ }).click();
  await phone.waitForTimeout(800);
  await phone.getByRole('button', { name: /Present my sign/ }).click();
  await waitScene(phone, 'bakery');
  await spinOff(phone);
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await phone.locator('.present-overlay').getByRole('button', { name: /Dusk|Day/ }).click();
  await waitScene(phone, 'bakery', true);
  const f1 = await fadeState(phone, 'bakery-dusk');
  if (!f1.some((r) => r.right === 'true')) throw new Error('bakery-dusk: no row reports a right-edge overflow fade');
  await shot(phone, 'wave9app-chipfix-bakery-dusk.png');
  await clipShot(phone, '.present-top', 'wave9app-chipfix-bakery-dusk-toprow.png');
  await clipShot(phone, '.present-controls', 'wave9app-chipfix-bakery-dusk-ctlrows.png');

  // ============ Phone: Present bar-neon ============
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);
  await phone.evaluate(() => window.__os3d.updateProject({
    text: 'OPEN', letterHeightMm: 150, lightingMode: 'neon', ledProductId: 'neon-6x12',
  }));
  await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone.waitForTimeout(600);
  await phone.getByRole('button', { name: /^5 Look$/ }).click();
  await phone.waitForTimeout(600);
  await phone.getByRole('button', { name: 'See it in a room' }).click();
  await phone.locator('.present-overlay').getByRole('button', { name: /^Bar/ }).click();
  await waitScene(phone, 'bar');
  const pr = await phone.evaluate(() => window.__os3dStage?.present ?? null);
  if (!pr?.dark) {
    await phone.locator('.present-overlay').getByRole('button', { name: /Night|Lights up/ }).click();
    await waitScene(phone, 'bar', true);
  }
  await spinOff(phone);
  await phone.waitForTimeout(400);
  const f2 = await fadeState(phone, 'bar-neon');
  if (!f2.some((r) => r.right === 'true')) throw new Error('bar-neon: no row reports a right-edge overflow fade');
  await shot(phone, 'wave9app-chipfix-bar-neon.png');
  await clipShot(phone, '.present-top', 'wave9app-chipfix-bar-neon-toprow.png');
  await phone.close();

  // ============ Phone: Step 2 wall (step-stage chip row) ============
  const step = await newPage(browser, 390, 844);
  await step.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(step);
  await step.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await step.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await step.waitForTimeout(600);
  await step.getByRole('button', { name: /^2 Size$/ }).click();
  await step.waitForTimeout(800);
  await step.getByRole('button', { name: 'On a wall', exact: true }).click();
  await step.waitForTimeout(1200);
  await shot(step, 'wave9app-chipfix-step2-wall.png');
  await step.close();

  await browser.close();
  console.log(errors.length === 0 ? 'CHIPFIX SHOTS: no page errors' : `CHIPFIX SHOTS ERRORS: ${errors.slice(0, 4).join(' | ')}`);
  if (errors.length) process.exitCode = 1;
} finally {
  server.kill();
  restorePassedFrames();
}
