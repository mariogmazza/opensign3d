// Phase 9 touch audit (TECH-PLAN §4.4): at phone size, walk the landing
// and every wizard step and assert every visible interactive element is
// at least 48x48 CSS px. Also asserts no element relies on a native
// title= tooltip. Exits non-zero on any violation or page error.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 4173;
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
const violations = [];

async function audit(page, where) {
  const found = await page.evaluate(() => {
    const out = [];
    const els = document.querySelectorAll(
      'button, input, select, textarea, a[href], [role="button"]',
    );
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue; // hidden
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      out.push({
        tag: el.tagName.toLowerCase(),
        cls: el.className?.toString().slice(0, 40) ?? '',
        label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        title: el.getAttribute('title'),
      });
    }
    return out;
  });
  for (const f of found) {
    if (f.w < 48 || f.h < 48) {
      violations.push(`${where}: <${f.tag} class="${f.cls}"> "${f.label}" is ${f.w}x${f.h}`);
    }
    if (f.title) {
      violations.push(`${where}: <${f.tag}> "${f.label}" relies on a title= tooltip`);
    }
  }
  return found.length;
}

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
  await page.waitForFunction(
    () => document.body.textContent?.includes("Check passed"),
    { timeout: 30000 },
  );
  console.log(`landing: ${await audit(page, 'landing')} interactive elements`);

  await page.getByRole('button', { name: /I want to customize everything/ }).click();
  await page.waitForTimeout(500);
  const steps = [/^1 Words$/, /^2 Size$/, /^3 Light$/, /^4 Place$/, /^5 Look$/, /^6 Print$/];
  for (const [i, name] of steps.entries()) {
    await page.getByRole('button', { name }).click();
    await page.waitForTimeout(i === 5 ? 2500 : 1200);
    console.log(`step ${i + 1}: ${await audit(page, `step ${i + 1}`)} interactive elements`);
  }

  // Cut editor + its bottom sheet (connector picker included). Needs an
  // oversize sign — the editor only exists when there are cuts.
  await page.evaluate(() => {
    window.__os3d.updateProject({ text: 'BAKERY', letterHeightMm: 250, printerId: 'a1-mini' });
  });
  await page.getByRole('button', { name: /^2 Size$/ }).click();
  await page.waitForFunction(
    () => document.body.textContent?.includes('prints in'),
    { timeout: 30000 },
  );
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Adjust the cuts/ }).click();
  await page.waitForFunction(
    () => document.body.textContent?.includes('Move the cut'),
    { timeout: 20000 },
  );
  console.log(`cut editor: ${await audit(page, 'cut editor')} interactive elements`);
  // Select a cut handle to open the sheet, if any cut exists.
  const handle = page.locator('.cut-editor svg g circle').first();
  if (await handle.count()) {
    await handle.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 1 });
    await handle.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 1 });
    await page.waitForTimeout(600);
    console.log(`cut sheet: ${await audit(page, 'cut sheet')} interactive elements`);
  }

  await browser.close();
} finally {
  server.kill('SIGTERM');
}

if (errors.length) {
  console.error(`\n${errors.length} page error(s):`);
  for (const e of errors) console.error(' -', e);
}
if (violations.length) {
  console.error(`\n${violations.length} touch violation(s):`);
  for (const v of violations) console.error(' -', v);
}
if (errors.length || violations.length) process.exit(1);
console.log('\nTouch audit clean: every interactive element >= 48px, no title= tooltips.');
