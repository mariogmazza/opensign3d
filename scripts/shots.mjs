// Playwright screenshot + smoke pass for OpenSign3D v2.
// Uses the locally installed Chromium (playwright downloads don't work in
// this environment). Serves dist/ via vite preview, walks the landing and
// Step 1 at phone and tablet sizes, and fails on any page error.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
    () => document.body.textContent?.includes("Drafter's check passed"),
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
  await phone.getByRole('button', { name: /Start my sign/ }).click();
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

  await browser.close();
} finally {
  server.kill('SIGTERM');
}

for (const w of warnings) console.warn('warning:', w);
if (errors.length > 0) {
  console.error(`\n${errors.length} page error(s):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('\nPlaywright pass complete: zero page errors.');
