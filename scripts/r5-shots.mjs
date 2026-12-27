// Round 5 iteration shots: ONLY the frames under design review
// Round 5 (bakery-dusk phone+tablet at the recovered Round 2
// framing, playroom-day, bar-neon) — same flows as wave9-check.mjs,
// trimmed. NOT a verification script — wave9-check.mjs remains the
// gate. Passed frames are restored by the guard in `finally`.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restorePassedFrames } from './passed-guard.mjs';

const appDir = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const outDir = path.resolve(appDir, '../shots');
const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 4184;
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

  // ================= Phone =================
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
  // Same state the passed day frame is shot from (authored
  // three-quarter), then the Dusk toggle — the dusk camera tween
  // lands on the dark three-quarter (Round 5: Round 2 geometry).
  await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await phone.waitForTimeout(1200);
  await phone.locator('.present-overlay').getByRole('button', { name: /Dusk|Day/ }).click();
  await waitScene(phone, 'bakery', true);
  await shot(phone, 'wave9app-bakery-dusk.png');

  // Playroom by day (same session; playroom starts bright).
  await phone.locator('.present-overlay').getByRole('button', { name: /Kids \/ game room/ }).click();
  await waitScene(phone, 'playroom');
  await shot(phone, 'wave9app-playroom-day.png');
  await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await phone.waitForTimeout(500);

  // Neon in the bar (copy fix frame).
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
  const pNeon0 = await present(phone);
  if (!pNeon0?.dark) {
    await phone.locator('.present-overlay').getByRole('button', { name: /Night|Lights up/ }).click();
    await waitScene(phone, 'bar', true);
  }
  await spinOff(phone);
  await phone.waitForTimeout(400);
  await shot(phone, 'wave9app-bar-neon.png');
  await phone.close();

  // ================= Tablet =================
  const tablet = await newPage(browser, 820, 1180);
  await tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(tablet);
  await tablet.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await tablet.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await tablet.getByRole('button', { name: /^6 Print$/ }).click();
  await tablet.waitForTimeout(800);
  await tablet.getByRole('button', { name: /Present my sign/ }).click();
  await waitScene(tablet, 'bakery');
  await spinOff(tablet);
  await tablet.locator('.present-overlay').getByRole('button', { name: /Dusk|Day/ }).click();
  await waitScene(tablet, 'bakery', true);
  await shot(tablet, 'wave9app-bakery-dusk-tablet.png');
  await tablet.close();

  await browser.close();
  console.log(errors.length === 0 ? 'R5 SHOTS: no page errors' : `R5 SHOTS ERRORS: ${errors.slice(0, 4).join(' | ')}`);
} finally {
  server.kill();
  restorePassedFrames();
}
