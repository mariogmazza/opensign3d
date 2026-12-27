// Fix-round shot: Step 2 wall context (wave8fix-step2-wall250) —
// same setup as the Round 2 frame (BAKERY, Archivo Black, Shopfront
// 250, "On a wall") so the critic compares like with like.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { restorePassedFrames } from './passed-guard.mjs';

const appDir = '/home/hatch/workspace/opensign3d-v2/app';
const outDir = '/home/hatch/workspace/opensign3d-v2/shots';
const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 4181;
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
try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(`console: ${msg.text()}`);
    }
  });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.body.textContent?.includes('Check passed'), { timeout: 30000 });
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await page.evaluate(() => window.__os3d.updateProject({ text: 'BAKERY' }));
  await page.getByRole('button', { name: /I want to customize everything/ }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: /^2 Size$/ }).click();
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__os3d.updateProject({ fontId: 'archivo-black' }));
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await page.getByRole('button', { name: /Shopfront/ }).click();
  await page.waitForTimeout(1200);
  const wallChip = page.getByRole('button', { name: 'On a wall' });
  if (await wallChip.count()) await wallChip.first().click();
  await page.evaluate(() => document.querySelector('.scene-box')?.scrollIntoView({ block: 'center' }));
  await page
    .waitForFunction(() => window.__os3dStage?.specView === 'wall', null, { timeout: 45000 })
    .catch(() => console.log('warn: specView never became wall'));
  await page.waitForTimeout(1200);
  // Frame the card like the Round 2 shot: heading at the top.
  await page.evaluate(() => {
    const el = [...document.querySelectorAll('h2')].find((n) => n.textContent?.includes('See how it splits'));
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(outDir, 'wave8fix-step2-wall250-phone.png') });
  console.log('shot: wave8fix-step2-wall250-phone.png');
  await browser.close();
  console.log(errors.length === 0 ? 'ZERO PAGE ERRORS' : `ERRORS: ${errors.join(' | ')}`);
} finally {
  server.kill();
  restorePassedFrames();
}
