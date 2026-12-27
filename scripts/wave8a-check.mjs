// Wave 8A verification: parts stage on Steps 5+6, §6.1 step-through,
// §5.2 inspection focus (incl. the §0.2 focus contract — building must
// never flip during a focus tap), §5.1 night mode. Zero page errors
// required at 390x844 and 820x1180; screenshots land in ../shots/.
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
const PORT = 4175;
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
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    if (msg.text().includes('Failed to load resource')) return;
    errors.push(`console: ${msg.text()}`);
  });
  return page;
}
async function waitBuilt(page) {
  await page.waitForFunction(() => document.body.textContent?.includes('Check passed'), { timeout: 30000 });
}
async function shot(page, name, headingText) {
  if (headingText) {
    await page.evaluate((t) => {
      const el = [...document.querySelectorAll('h2')].find((n) => n.textContent?.includes(t));
      el?.closest('.card')?.scrollIntoView({ block: 'start' });
    }, headingText);
    await page
      .waitForFunction(
        (t) => {
          const el = [...document.querySelectorAll('h2')].find((n) => n.textContent?.includes(t));
          const card = el?.closest('.card');
          if (!card?.querySelector('.scene-box')) return true;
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
async function setSlider(page, v) {
  await page.evaluate((val) => {
    const el = document.querySelector('.build-slider input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(val));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
  await page.waitForTimeout(500);
}
async function sliderMax(page) {
  return page.evaluate(() => Number(document.querySelector('.build-slider input')?.max ?? 0));
}
async function visibleParts(page) {
  return page.evaluate(() => window.__os3dStage?.visiblePartCount ?? -1);
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  // ---------- Phone: Step 5 (§5.2 focus contract + §5.1 night) ----------
  const phone = await newPage(browser, 390, 844);
  await phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(phone);
  await phone.evaluate(() => window.__os3d.updateProject({ text: 'BAKERY' }));
  await phone.getByRole('button', { name: /I want to customize everything/ }).click();
  await phone.waitForTimeout(600);
  await phone.getByRole('button', { name: /^5 Look$/ }).click();
  await phone.waitForFunction(
    () => document.body.textContent?.includes('The guided inspection'),
    { timeout: 30000 },
  );
  // Wait until the pipeline is fully settled before the contract poll.
  await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone.waitForTimeout(1200);
  await shot(phone, 'wave8a-step5-day-phone.png', 'Pick the colours');

  // §0.2 focus contract: poll `building` while tapping piece row 1.
  await phone.evaluate(() => {
    window.__sawBuilding = false;
    window.__poll = setInterval(() => {
      if (window.__os3d.stage().building) window.__sawBuilding = true;
    }, 5);
  });
  await phone.evaluate(() => {
    const card = [...document.querySelectorAll('.card')].find((c) =>
      c.textContent?.includes('The guided inspection'),
    );
    card?.scrollIntoView({ block: 'start' });
  });
  await phone.waitForTimeout(300);
  const row1 = phone.locator('.piece-rowbtn', { hasText: 'Piece 1' }).first();
  const row1Text = (await row1.textContent()) ?? '';
  await row1.click();
  await phone.waitForTimeout(900);
  const sawBuilding = await phone.evaluate(() => {
    clearInterval(window.__poll);
    return window.__sawBuilding;
  });
  check('focus tap never flipped building', sawBuilding === false);
  // Bring the stage back on screen so the hook snapshot refreshes.
  await shot(phone, 'wave8a-step5-piece1-phone.png', 'Pick the colours');
  const contract = await phone.evaluate(() => ({
    focusKind: window.__os3dStage?.focusKind,
    focus: window.__os3d.stage().focus,
  }));
  check('focusKind is piece after row tap', contract.focusKind === 'piece', JSON.stringify(contract.focus));
  const caption = await phone.evaluate(() => {
    const card = [...document.querySelectorAll('.card')].find((c) =>
      c.textContent?.includes('Pick the colours'),
    );
    return card?.textContent ?? '';
  });
  // Caption reuses row 1's own data (same char + bed area as the row).
  const rowCore = /Piece 1 · (\S+) — .*?sits on (\d+) mm²/.exec(row1Text.replace(/\s+/g, ' '));
  check(
    'focused caption matches row 1',
    !!rowCore && caption.includes(`Piece 1 · ${rowCore[1]}`) && caption.includes(`sits on ${rowCore[2]} mm²`),
    row1Text.slice(0, 60),
  );

  // §5.1 night (focus cleared first, so the whole sign glows).
  await phone.getByRole('button', { name: 'Show everything' }).click();
  await phone.waitForTimeout(500);
  await phone.getByRole('button', { name: 'Lit at night' }).click();
  await phone.waitForTimeout(1000);
  const nightState = await phone.evaluate(() => ({
    night: window.__os3d.stage().night,
    boxNight: !!document.querySelector('.scene-box.night'),
    caption: document.body.textContent?.includes('glow predicted from the LED spacing rule'),
  }));
  check('night toggle sets stageNight + night class + Preview caption',
    nightState.night && nightState.boxNight && nightState.caption, JSON.stringify(nightState));
  await shot(phone, 'wave8a-step5-night-phone.png', 'Pick the colours');
  await phone.getByRole('button', { name: 'Day', exact: true }).click();
  await phone.waitForTimeout(400);

  // New-control touch sizes on Step 5.
  const sizes5 = await phone.evaluate(() =>
    [...document.querySelectorAll('.piece-rowbtn, .chip')].map((el) => {
      const r = el.getBoundingClientRect();
      return { cls: el.className, h: Math.round(r.height), label: (el.textContent ?? '').trim().slice(0, 24) };
    }),
  );
  check('step5 rows/chips >= 48px', sizes5.every((s) => s.h >= 48), JSON.stringify(sizes5.filter((s) => s.h < 48)));

  // ---------- Phone: Step 6 (§6.1 step-through) ----------
  await phone.getByRole('button', { name: /^6 Print$/ }).click();
  await phone.waitForFunction(
    () => document.body.textContent?.includes('Watch it come together'),
    { timeout: 30000 },
  );
  await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await phone.waitForTimeout(1000);
  const N = await sliderMax(phone);
  check('step6 slider has parts', N >= 6, `N=${N}`);
  await setSlider(phone, 1);
  check('k=1 shows exactly 1 part', (await visibleParts(phone)) === 1, `visible=${await visibleParts(phone)}`);
  await shot(phone, 'wave8a-step6-build-first-phone.png', 'Watch it come together');
  const half = Math.max(1, Math.floor(N / 2));
  await setSlider(phone, half);
  check('k=half shows half the parts', (await visibleParts(phone)) === half, `visible=${await visibleParts(phone)}`);
  await shot(phone, 'wave8a-step6-build-half-phone.png', 'Watch it come together');
  await setSlider(phone, N);
  check('k=N shows all parts', (await visibleParts(phone)) === N);
  const fullLabel = await phone.evaluate(
    () => document.querySelector('.build-label')?.textContent ?? '',
  );
  check('k=N label reads Ready to print', fullLabel.includes('Ready to print'), fullLabel);
  await shot(phone, 'wave8a-step6-build-full-phone.png', 'Watch it come together');
  // Playback advances the visible count.
  await setSlider(phone, 0);
  const before = await visibleParts(phone);
  await phone.getByRole('button', { name: 'Play the build' }).click();
  await phone.waitForTimeout(1100);
  const during = await visibleParts(phone);
  check('playback increases visiblePartCount', during > before, `${before} -> ${during}`);
  await phone.getByRole('button', { name: 'Pause the build' }).click().catch(() => {});
  const sizes6 = await phone.evaluate(() =>
    ['.play-btn', '.build-slider input'].map((sel) => {
      const el = document.querySelector(sel);
      const r = el?.getBoundingClientRect();
      return { sel, h: r ? Math.round(r.height) : 0, w: r ? Math.round(r.width) : 0 };
    }),
  );
  check('step6 play/slider >= 48px', sizes6.every((s) => s.h >= 48 && (s.sel !== '.play-btn' || s.w >= 48)),
    JSON.stringify(sizes6));

  // Walk the remaining steps for zero-error coverage.
  for (const name of [/^1 Words$/, /^2 Size$/, /^3 Light$/, /^4 Place$/]) {
    await phone.getByRole('button', { name }).click();
    await phone.waitForTimeout(900);
  }
  await phone.close();

  // ---------- Tablet: Step 6 half ----------
  const tablet = await newPage(browser, 820, 1180);
  await tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(tablet);
  await tablet.evaluate(() => window.__os3d.updateProject({ text: 'BAKERY' }));
  await tablet.getByRole('button', { name: /I want to customize everything/ }).click();
  await tablet.waitForTimeout(500);
  await tablet.getByRole('button', { name: /^6 Print$/ }).click();
  await tablet.waitForFunction(
    () => document.body.textContent?.includes('Watch it come together'),
    { timeout: 30000 },
  );
  await tablet.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
  await tablet.waitForTimeout(1000);
  const Nt = await sliderMax(tablet);
  await setSlider(tablet, Math.max(1, Math.floor(Nt / 2)));
  await shot(tablet, 'wave8a-step6-build-half-tablet.png', 'Watch it come together');
  await tablet.close();

  await browser.close();
  if (errors.length > 0) {
    console.error('PAGE ERRORS:\n' + errors.join('\n'));
    process.exitCode = 1;
  }
  if (failures.length > 0) {
    console.error('CHECKS FAILED: ' + failures.join('; '));
    process.exitCode = 1;
  }
  if (!process.exitCode) {
    console.log('Wave 8A check: zero page errors at 390x844 and 820x1180; all assertions passed.');
  }
} finally {
  server.kill();
  restorePassedFrames();
}
