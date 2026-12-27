/**
 * Wave 10 iteration shots (studio + greenery only) — the fast
 * re-shoot loop while polishing those two scenes. The acceptance
 * gate remains scripts/wave10-check.mjs; this just refreshes the
 * two frames it produces, with the same projects and framing.
 * Run: node scripts/wave10-shots.mjs [port]
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restorePassedFrames } from './passed-guard.mjs';

const appDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(appDir, '..', 'shots');
const PORT = process.argv[2] ?? '4319';
const BASE = `http://127.0.0.1:${PORT}/`;
const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], { cwd: appDir, stdio: 'ignore' });
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE); if (r.ok) return; } catch { /* up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('preview server did not come up');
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
try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true })).newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 200)));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__os3d, { timeout: 30000 });
  await page.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  const setProject = async (patch) => {
    await page.evaluate((p) => window.__os3d.updateProject(p), patch);
    await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 45000 });
    await page.waitForTimeout(500);
  };
  const openPresent = async () => {
    await page.getByRole('button', { name: /^6 Print$/ }).click();
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: /Present my sign/ }).click();
  };
  // Studio, day + evening
  await setProject({
    text: 'LUMI', fontId: 'poppins-bold', letterHeightMm: 300,
    lightingMode: 'front', ledProductId: 'strip-10mm-120', voltage: 12,
    colors: { shell: '#B08D3E', base: '#6B5320', face: '#D9B45B' },
  });
  await openPresent();
  await page.locator('.present-overlay').getByRole('button', { name: /Beauty studio/ }).click();
  await waitScene(page, 'studio');
  await spinOff(page);
  await page.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, 'wave10-studio-day.png') });
  console.log('shot: wave10-studio-day.png');
  await page.locator('.present-overlay').getByRole('button', { name: /Evening|Day/ }).click();
  await waitScene(page, 'studio', true);
  await page.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, 'wave10-studio-evening.png') });
  console.log('shot: wave10-studio-evening.png');
  await page.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
  await page.waitForTimeout(500);
  // Greenery, night
  await setProject({
    text: 'Good Vibes', fontId: 'sacramento', letterHeightMm: 160,
    lightingMode: 'neon', ledProductId: 'neon-6x12',
    colors: { shell: '#3A2E33', base: '#241C20', face: '#FF5CA8' },
  });
  await openPresent();
  await page.locator('.present-overlay').getByRole('button', { name: /Greenery wall/ }).click();
  await waitScene(page, 'greenery');
  await spinOff(page);
  await page.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
  await waitScene(page, 'greenery', true);
  await page.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, 'wave10-greenery-night.png') });
  console.log('shot: wave10-greenery-night.png');
  console.log('present:', JSON.stringify(await present(page)));
  await browser.close();
} finally {
  restorePassedFrames();
  server.kill();
}
