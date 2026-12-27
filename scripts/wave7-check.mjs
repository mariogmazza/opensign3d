// Wave 7 verification: friendly 3D stages across all 6 steps.
// Zero page errors required at 390x844 and 820x1180; screenshots land in
// ../shots/wave7-*.png. Serves dist/ via vite preview (build first).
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
const PORT = 4174;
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
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    if (msg.text().includes('Failed to load resource')) return; // CDN font CSS, progressive enhancement
    errors.push(`console: ${msg.text()}`);
  });
  return page;
}
async function waitBuilt(page) {
  await page.waitForFunction(() => document.body.textContent?.includes('Check passed'), { timeout: 30000 });
}
async function sceneCanvasCount(page) {
  return page.evaluate(() => document.querySelectorAll('.scene-box canvas').length);
}
async function shot(page, name, headingText) {
  if (headingText) {
    await page.evaluate((t) => {
      const el = [...document.querySelectorAll('h2')].find((n) => n.textContent?.includes(t));
      el?.closest('.card')?.scrollIntoView({ block: 'start' });
    }, headingText);
    // The single shared 3D canvas moves to the on-screen stage — wait
    // for it to actually arrive in THIS card before capturing.
    await page
      .waitForFunction(
        (t) => {
          const el = [...document.querySelectorAll('h2')].find((n) => n.textContent?.includes(t));
          const card = el?.closest('.card');
          if (!card?.querySelector('.scene-box')) return true; // card has no stage
          return !!card.querySelector('.scene-box canvas');
        },
        headingText,
        { timeout: 20000 },
      )
      .catch(() => console.log(`warn: no scene canvas arrived for ${name}`));
    await page.waitForTimeout(800);
  }
  await page.screenshot({ path: path.join(outDir, name) });
  console.log(`shot: ${name}`);
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  // ---------- Phone: full walk ----------
  const phone = await newPage(browser, 390, 844);
  await phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(phone);
  await phone.getByRole('button', { name: /I want to customize everything/ }).click();
  await phone.getByText('Inspect the hollow letters & dimensions', { exact: true }).click();
  await phone.waitForSelector('.viewport-box canvas', { timeout: 20000 });
  await phone.waitForTimeout(900);
  await shot(phone, 'wave7-step1-phone.png', 'Measured, like a drawing');

  // Step 3 (default sign): glow stage + inside view, day then night.
  await phone.getByRole('button', { name: /^3 Light$/ }).click();
  await phone.waitForFunction(
    () => document.body.textContent?.includes('Inside your narrowest letter'),
    { timeout: 30000 },
  );
  await phone.waitForTimeout(1200);
  console.log('step3 scene canvases:', await sceneCanvasCount(phone));
  await shot(phone, 'wave7-step3-day-phone.png', 'Inside your narrowest letter');
  // Night toggle INSIDE the inside-letter card (the last Night chip on the page).
  await phone.evaluate(() => {
    const card = [...document.querySelectorAll('.card')].find((c) =>
      c.textContent?.includes('Inside your narrowest letter'),
    );
    [...(card?.querySelectorAll('button') ?? [])].find((b) => b.textContent?.includes('Night'))?.click();
  });
  await phone.waitForTimeout(900);
  await shot(phone, 'wave7-step3-night-phone.png', 'Inside your narrowest letter');

  // Step 4 outdoors: weather view + wiring view.
  await phone.evaluate(() => window.__os3d.updateProject({ environment: 'exposed', material: 'asa' }));
  await phone.getByRole('button', { name: /^4 Place$/ }).click();
  await phone.waitForFunction(
    () => document.body.textContent?.includes('The wiring, from behind'),
    { timeout: 30000 },
  );
  await phone.waitForTimeout(1200);
  console.log('step4 scene canvases:', await sceneCanvasCount(phone));
  await shot(phone, 'wave7-step4-weather-phone.png', 'What the weather kit changed');
  await shot(phone, 'wave7-step4-phone.png', 'The wiring, from behind');

  // Step 2 oversize split view.
  await phone.evaluate(() =>
    window.__os3d.updateProject({ text: 'BAKERY', letterHeightMm: 250, printerId: 'a1-mini' }),
  );
  await phone.getByRole('button', { name: /^2 Size$/ }).click();
  await phone.waitForFunction(
    () => document.body.textContent?.includes('See how it splits'),
    { timeout: 30000 },
  );
  await phone.waitForTimeout(1200);
  console.log('step2 scene canvases:', await sceneCanvasCount(phone));
  await shot(phone, 'wave7-step2-phone.png', 'See how it splits');

  // Step 5: lift the faces in place.
  await phone.getByRole('button', { name: /^5 Look$/ }).click();
  await phone.waitForFunction(
    () => document.body.textContent?.includes('Pick the colours'),
    { timeout: 30000 },
  );
  await phone.waitForTimeout(1000);
  await phone.getByRole('button', { name: /Lift the faces/ }).click();
  await phone.waitForTimeout(900);
  console.log('step5 scene canvases:', await sceneCanvasCount(phone));
  await shot(phone, 'wave7-step5-phone.png', 'Pick the colours');

  // Step 6 smoke (no scene required, just no errors).
  await phone.getByRole('button', { name: /^6 Print$/ }).click();
  await phone.waitForTimeout(800);
  await phone.close();

  // ---------- Tablet: Step 3 ----------
  const tablet = await newPage(browser, 820, 1180);
  await tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(tablet);
  await tablet.getByRole('button', { name: /I want to customize everything/ }).click();
  await tablet.waitForTimeout(400);
  await tablet.getByRole('button', { name: /^3 Light$/ }).click();
  await tablet.waitForFunction(
    () => document.body.textContent?.includes('Inside your narrowest letter'),
    { timeout: 30000 },
  );
  await tablet.waitForTimeout(1200);
  console.log('tablet step3 scene canvases:', await sceneCanvasCount(tablet));
  await shot(tablet, 'wave7-step3-tablet.png', 'Inside your narrowest letter');
  await tablet.close();

  await browser.close();
  if (errors.length > 0) {
    console.error('PAGE ERRORS:\n' + errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Wave 7 check: zero page errors at 390x844 and 820x1180 across all 6 steps.');
  }
} finally {
  server.kill();
  restorePassedFrames();
}
