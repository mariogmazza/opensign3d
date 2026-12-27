// Round 4 iteration shots: only the frames under design review
// (same flows as wave9-check.mjs, trimmed). NOT a verification
// script — wave9-check.mjs remains the gate.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restorePassedFrames } from './passed-guard.mjs';

const appDir = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const outDir = path.resolve(appDir, '../shots');
const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 4183;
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
const present = (page) => page.evaluate(() => window.__os3dStage?.present ?? null);

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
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
  await shot(phone, 'wave9app-bakery-day.png');

  await phone.locator('.present-overlay').getByRole('button', { name: /Living room/ }).click();
  await waitScene(phone, 'living');
  await phone.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(phone, 'living', true);
  await shot(phone, 'wave9app-living-night.png');

  await phone.locator('.present-overlay').getByRole('button', { name: /Kids \/ game room/ }).click();
  await waitScene(phone, 'playroom');
  await shot(phone, 'wave9app-playroom-day.png');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  // Long sign at dusk
  await phone.evaluate(() => window.__os3d.updateProject({ text: 'GRAND BAKERY EMPORIUM', letterHeightMm: 150 }));
  await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone.getByRole('button', { name: /^5 Look$/ }).click();
  await phone.waitForTimeout(600);
  await phone.getByRole('button', { name: 'See it in a room' }).click();
  await phone.locator('.present-overlay').getByRole('button', { name: /Bakery storefront/ }).click();
  await waitScene(phone, 'bakery');
  const pLong0 = await present(phone);
  if (!pLong0?.dark) {
    await phone.locator('.present-overlay').getByRole('button', { name: /Dusk|Day/ }).click();
    await waitScene(phone, 'bakery', true);
  }
  await spinOff(phone);
  await shot(phone, 'wave9app-long-sign.png');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  // Small sign, living at night (dark persists)
  await phone.evaluate(() => window.__os3d.updateProject({ text: 'DESK', letterHeightMm: 50 }));
  await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone.getByRole('button', { name: 'See it in a room' }).click();
  await phone.locator('.present-overlay').getByRole('button', { name: /Living room/ }).click();
  await waitScene(phone, 'living');
  await spinOff(phone);
  await shot(phone, 'wave9app-small-sign.png');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  // Neon in the bar
  await phone.evaluate(() => window.__os3d.updateProject({
    text: 'OPEN', letterHeightMm: 150, lightingMode: 'neon', ledProductId: 'neon-6x12',
  }));
  await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone.waitForTimeout(600);
  await phone.getByRole('button', { name: 'See it in a room' }).click();
  await phone.locator('.present-overlay').getByRole('button', { name: /^Bar/ }).click();
  await waitScene(phone, 'bar');
  const pNeon0 = await present(phone);
  if (!pNeon0?.dark) {
    await phone.locator('.present-overlay').getByRole('button', { name: /Night|Lights up/ }).click();
    await waitScene(phone, 'bar', true);
  }
  await spinOff(phone);
  await phone.waitForTimeout(400);
  await shot(phone, 'wave9app-bar-neon.png');
  await phone.close();

  const tablet = await newPage(browser, 820, 1180);
  await tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(tablet);
  await tablet.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await tablet.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await tablet.getByRole('button', { name: /^6 Print$/ }).click();
  await tablet.waitForTimeout(800);
  await tablet.getByRole('button', { name: /Present my sign/ }).click();
  await waitScene(tablet, 'bakery');
  await tablet.locator('.present-overlay').getByRole('button', { name: /Living room/ }).click();
  await waitScene(tablet, 'living');
  await tablet.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(tablet, 'living', true);
  await spinOff(tablet);
  await shot(tablet, 'wave9app-living-night-tablet.png');
  await tablet.close();

  await browser.close();
  console.log(errors.length === 0 ? 'R4 SHOTS: no page errors' : `R4 SHOTS ERRORS: ${errors.slice(0, 4).join(' | ')}`);
} finally {
  server.kill();
  restorePassedFrames();
}
