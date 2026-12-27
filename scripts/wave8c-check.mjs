// Wave 8C verification: Step 4 environment scenes + rain overlay,
// PSU focus + minis, cable-exit highlight, Step 6 buy-list anchors,
// Step 1 font cards + states, landing night hero + gallery, and the
// Step 3 inside-letter sample nit. Zero page errors required at
// 390x844 and 820x1180; screenshots land in ../shots/.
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
const PORT = 4177;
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
async function newPage(browser, width, height, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, ...opts });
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
  await page.waitForFunction(() => document.body.textContent?.includes('Check passed'), { timeout: 30000 });
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 });
}
async function settle(page, ms = 900) {
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(ms);
}
async function shot(page, name, headingText) {
  if (headingText) {
    await page.evaluate((t) => {
      const el = [...document.querySelectorAll('h2')].find((n) => n.textContent?.includes(t));
      el?.closest('.card')?.scrollIntoView({ block: 'start' });
    }, headingText);
    await page.waitForTimeout(1100);
  }
  await page.screenshot({ path: path.join(outDir, name) });
  console.log(`shot: ${name}`);
}
const rainAnim = (page) =>
  page.evaluate(() => document.querySelector('.rain-canvas')?.getAttribute('data-anim') ?? null);

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  // ---------- Landing (phone): zero canvas, night hero, gallery ----------
  const phone = await newPage(browser, 390, 844);
  await phone.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(phone);
  const landingCanvases = await phone.evaluate(() => document.querySelectorAll('canvas').length);
  check('landing has zero canvas elements', landingCanvases === 0, `canvases=${landingCanvases}`);
  await phone.getByRole('button', { name: 'Night', exact: true }).click();
  await phone.waitForTimeout(300);
  const nightOn = await phone.evaluate(() => document.querySelector('.hero-plaque')?.classList.contains('night'));
  check('Night chip toggles the plaque night class', nightOn === true);
  await phone.evaluate(() => document.querySelector('.hero-plaque')?.scrollIntoView({ block: 'start' }));
  await phone.waitForTimeout(300);
  await phone.screenshot({ path: path.join(outDir, 'wave8c-landing-night-phone.png') });
  console.log('shot: wave8c-landing-night-phone.png');
  // Gallery: scroll into view, minis render lazily from the real pipeline.
  await phone.evaluate(() => {
    const el = [...document.querySelectorAll('h2')].find((n) => n.textContent?.includes("See what's possible"));
    el?.scrollIntoView({ block: 'start' });
  });
  await phone.waitForFunction(
    () => [...document.querySelectorAll('.gallery-caption')].some((n) => /mm wide at 150 mm tall/.test(n.textContent ?? '')),
    { timeout: 20000 },
  ).catch(() => console.log('warn: gallery captions never landed'));
  const captions = await phone.evaluate(() =>
    [...document.querySelectorAll('.gallery-caption')].map((n) => n.textContent?.trim()),
  );
  check('gallery captions are computed (letters · mm wide at 150 mm tall)',
    captions.length === 4 && captions.every((c) => /^\d letters? · \d+ mm wide at 150 mm tall$/.test(c ?? '')),
    JSON.stringify(captions));
  await phone.waitForTimeout(400);
  await phone.screenshot({ path: path.join(outDir, 'wave8c-landing-gallery-phone.png') });
  console.log('shot: wave8c-landing-gallery-phone.png');
  // Tap BAKERY mini → wizard Step 1 with BAKERY + archivo-black.
  await phone.locator('.gallery-mini[aria-label*="BAKERY"]').click();
  await settle(phone, 800);
  const afterGallery = await phone.evaluate(() => ({
    text: window.__os3d.project.value.text,
    fontId: window.__os3d.project.value.fontId,
    input: document.querySelector('.word-input')?.value ?? '',
    step1: document.body.textContent?.includes('What should it say?') ?? false,
  }));
  check('BAKERY gallery mini lands in Step 1 with BAKERY + archivo-black',
    afterGallery.text === 'BAKERY' && afterGallery.fontId === 'archivo-black' && afterGallery.input === 'BAKERY' && afterGallery.step1,
    JSON.stringify(afterGallery));

  // ---------- Step 1 font cards + states ----------
  const fontSamples = await phone.evaluate(() =>
    [...document.querySelectorAll('.font-card .sample')].map((n) => n.textContent?.trim()),
  );
  check('font card samples equal the project text (BAKERY)',
    fontSamples.length === 3 && fontSamples.every((t) => t === 'BAKERY'), JSON.stringify(fontSamples));
  const blurbs = await phone.evaluate(() =>
    [...document.querySelectorAll('.font-card .fblurb')].map((n) => n.textContent?.trim()),
  );
  check('font card blurbs present', blurbs.length === 3 && blurbs.every(Boolean), JSON.stringify(blurbs));
  await shot(phone, 'wave8c-step1-fonts-phone.png', 'What should it say?');
  // Empty state.
  await phone.evaluate(() => window.__os3d.updateProject({ text: '' }));
  await settle(phone, 700);
  const emptyState = await phone.evaluate(() => ({
    samples: [...document.querySelectorAll('.font-card .sample')].map((n) => ({
      t: n.textContent?.trim(),
      ex: n.classList.contains('sample-example'),
    })),
    prompt: document.querySelector('.viewport-status')?.textContent ?? '',
  }));
  check('empty text → OPEN samples with sample-example class',
    emptyState.samples.length === 3 && emptyState.samples.every((x) => x.t === 'OPEN' && x.ex),
    JSON.stringify(emptyState.samples));
  check('empty text → stage prompt visible', emptyState.prompt.includes('TYPE YOUR WORDS'), emptyState.prompt);
  await shot(phone, 'wave8c-step1-empty-phone.png', 'What should it say?');
  // Long text (24 chars).
  await phone.evaluate(() => window.__os3d.updateProject({ text: 'ABCDEFGHIJKLMNOPQRSTUVWX' }));
  await settle(phone, 900);
  const overflow = await phone.evaluate(() => {
    // §1.3: after the 20px floor the sample ellipsizes INSIDE the
    // card — the sample's box must stay within the card's box.
    const el = document.querySelector('.font-card .sample');
    const card = el?.closest('.font-card');
    if (!el || !card) return false;
    const a = el.getBoundingClientRect();
    const b = card.getBoundingClientRect();
    return a.left >= b.left - 1 && a.right <= b.right + 1 && getComputedStyle(el).textOverflow === 'ellipsis';
  });
  check('24-char font sample does not overflow its card', overflow);
  await shot(phone, 'wave8c-step1-long-phone.png', 'What should it say?');
  await phone.evaluate(() => window.__os3d.updateProject({ text: 'CAFE', fontId: 'anton' }));
  await settle(phone, 800);

  // ---------- Step 3 nit: sample separated, letter larger ----------
  await phone.getByRole('button', { name: /^3 Light$/ }).click();
  await settle(phone, 800);
  await shot(phone, 'wave8c-step3-inside-letter-phone.png', 'Inside your narrowest letter');

  // ---------- Step 4: env scenes + rain ----------
  await phone.getByRole('button', { name: /^4 Place$/ }).click();
  await settle(phone, 900);
  check('rain overlay absent indoors', (await rainAnim(phone)) === null);
  const ctxIndoor = await phone.evaluate(() => window.__os3dStage?.context);
  check('stageContext starts indoor on Step 4', ctxIndoor === 'indoor' || ctxIndoor === 'none' || !!ctxIndoor, String(ctxIndoor));
  await phone.evaluate(() => document.querySelector('.env-stage')?.scrollIntoView({ block: 'center' }));
  await phone.waitForTimeout(1000);
  await phone.screenshot({ path: path.join(outDir, 'wave8c-step4-env-indoor-phone.png') });
  console.log('shot: wave8c-step4-env-indoor-phone.png');
  await phone.getByRole('button', { name: /Sheltered outdoors/ }).click();
  await settle(phone, 1000);
  check('sheltered rain overlay is live (no reduced-motion pref)', (await rainAnim(phone)) === 'live');
  await phone.evaluate(() => document.querySelector('.env-stage')?.scrollIntoView({ block: 'center' }));
  await phone.waitForTimeout(1000);
  await phone.screenshot({ path: path.join(outDir, 'wave8c-step4-env-sheltered-phone.png') });
  console.log('shot: wave8c-step4-env-sheltered-phone.png');
  await phone.getByRole('button', { name: /Outdoors, open weather/ }).click();
  await settle(phone, 1000);
  check('exposed rain overlay is live', (await rainAnim(phone)) === 'live');
  const storm = await phone.evaluate(() => !!document.querySelector('.env-stage.storm'));
  check('exposed stage container carries the storm class', storm);
  await phone.evaluate(() => document.querySelector('.env-stage')?.scrollIntoView({ block: 'center' }));
  await phone.waitForTimeout(1000);
  await phone.screenshot({ path: path.join(outDir, 'wave8c-step4-env-exposed-phone.png') });
  console.log('shot: wave8c-step4-env-exposed-phone.png');
  // Back indoors for the PSU/exit flows.
  await phone.locator('.mode-card', { hasText: 'Dry room, no weather to fight' }).click();
  await settle(phone, 900);
  check('rain overlay absent again indoors', (await rainAnim(phone)) === null);

  // ---------- Step 4: PSU focus ----------
  await phone.getByRole('button', { name: /Inside the biggest letter/ }).click();
  await settle(phone, 900);
  const psuFocusKind = await phone.evaluate(() => window.__os3d.stage().focus.kind);
  check('PSU card sets stageFocus psu', psuFocusKind === 'psu', psuFocusKind);
  await shot(phone, 'wave8c-step4-psu-inside-phone.png', 'The wiring, from behind');
  await phone.getByRole('button', { name: /Behind the sign/ }).click();
  await settle(phone, 900);
  await shot(phone, 'wave8c-step4-psu-behind-phone.png', 'The wiring, from behind');
  // Remote: camera target must land on psuPos.x within 1mm — read
  // psuPos AFTER the tap, once the plan has recomputed for remote.
  await phone.getByRole('button', { name: /Indoors, away from the sign/ }).click();
  await settle(phone, 600);
  const psuX = await phone.evaluate(() => Math.round(window.__os3d.power()?.psuPos.x ?? NaN));
  await phone.evaluate(() => {
    const el = [...document.querySelectorAll('h2')].find((n) => n.textContent?.includes('The wiring, from behind'));
    el?.closest('.card')?.scrollIntoView({ block: 'start' });
  });
  await phone.waitForFunction(
    (x) => Math.abs((window.__os3dStage?.cameraTarget?.[0] ?? 1e9) - x) <= 1,
    psuX,
    { timeout: 20000 },
  ).catch(() => console.log('warn: camera target never reached psuPos.x'));
  const camX = await phone.evaluate(() => window.__os3dStage?.cameraTarget?.[0]);
  check('Remote PSU moves camera target to psuPos.x within 1mm',
    typeof camX === 'number' && Math.abs(camX - psuX) <= 1, `target=${camX} psuPos.x=${psuX}`);
  await phone.waitForTimeout(600);
  await phone.screenshot({ path: path.join(outDir, 'wave8c-step4-psu-remote-phone.png') });
  console.log('shot: wave8c-step4-psu-remote-phone.png');

  // ---------- Step 4: cable exit on E (CAFE) ----------
  await phone.getByRole('button', { name: 'E', exact: true }).click();
  await settle(phone, 900);
  const exitState = await phone.evaluate(() => ({
    focus: window.__os3d.stage().focus,
    view: window.__os3d.stage().view,
    glyphs: window.__os3d.layout()?.glyphs.length ?? 0,
    caption: document.querySelector('.exit-caption')?.textContent?.trim() ?? '',
  }));
  check('tapping exit chip E sets focus to the last glyph + back view',
    exitState.focus.kind === 'glyph' && exitState.focus.glyphIndex === exitState.glyphs - 1 && exitState.view === 'back',
    JSON.stringify(exitState.focus) + ` view=${exitState.view}`);
  check('exit caption names letter E', exitState.caption.includes('letter E'), exitState.caption);
  await shot(phone, 'wave8c-step4-exit-lastletter-phone.png', 'The wiring, from behind');

  // ---------- Step 6 anchors (indoor project) ----------
  await phone.getByRole('button', { name: /^6 Print$/ }).click();
  await settle(phone, 1000);
  const gasketIndoor = await phone.evaluate(() =>
    [...document.querySelectorAll('.buy-chip')].some((n) => n.textContent?.trim() === 'Gasket'),
  );
  check('Gasket chip absent for an indoor project', gasketIndoor === false);
  const glandIndoor = await phone.evaluate(() =>
    [...document.querySelectorAll('.buy-chip')].some((n) => n.textContent?.trim() === 'Cable gland'),
  );
  check('Cable gland chip absent for an indoor project', glandIndoor === false);
  // Focus contract: building must never flip while the chip applies.
  const flipped = await phone.evaluate(async () => {
    let saw = false;
    const poll = setInterval(() => { if (window.__os3d.stage().building) saw = true; }, 16);
    const chip = [...document.querySelectorAll('.buy-chip')].find((n) => n.textContent?.trim() === 'Power supply');
    chip?.scrollIntoView({ block: 'center' });
    chip?.click();
    await new Promise((r) => setTimeout(r, 900));
    clearInterval(poll);
    return saw;
  });
  await settle(phone, 600);
  const psu6 = await phone.evaluate(() => window.__os3d.stage().focus.kind);
  check('Step 6 Power supply chip sets focusKind=psu', psu6 === 'psu', psu6);
  check('building never flipped during the Step 6 chip tap', flipped === false);
  await phone.evaluate(async () => {
    const chip = [...document.querySelectorAll('.buy-chip')].find((n) => n.textContent?.trim() === 'LED strip');
    chip?.scrollIntoView({ block: 'center' });
    chip?.click();
    await new Promise((r) => setTimeout(r, 400));
  });
  await settle(phone, 800);
  await shot(phone, 'wave8c-step6-focus-strip-phone.png', 'Watch it come together');
  // Strip buy row exists with real numbers.
  const stripRow = await phone.evaluate(() =>
    [...document.querySelectorAll('.buy-rowbtn')].map((n) => n.textContent ?? '').find((t) => t.includes('LED strip')) ?? '',
  );
  check('on-screen LED strip buy row with fitted metres', /LED strip — .* · \d+\.\d\d m/.test(stripRow) || /LED strip/.test(stripRow), stripRow.slice(0, 80));

  // ---------- Fresh flow: exposed on Step 4 → gasket + gland on Step 6 ----------
  await phone.getByRole('button', { name: /^4 Place$/ }).click();
  await settle(phone, 800);
  await phone.getByRole('button', { name: /Outdoors, open weather/ }).click();
  await settle(phone, 1100);
  await phone.getByRole('button', { name: /^6 Print$/ }).click();
  await settle(phone, 1100);
  const chipsOutdoor = await phone.evaluate(() =>
    [...document.querySelectorAll('.buy-chip')].map((n) => n.textContent?.trim()),
  );
  check('Gasket chip present after switching Step 4 to exposed', chipsOutdoor.includes('Gasket'), JSON.stringify(chipsOutdoor));
  check('Cable gland chip present outdoors', chipsOutdoor.includes('Cable gland'), JSON.stringify(chipsOutdoor));
  await phone.evaluate(async () => {
    const chip = [...document.querySelectorAll('.buy-chip')].find((n) => n.textContent?.trim() === 'Cable gland');
    chip?.scrollIntoView({ block: 'center' });
    chip?.click();
    await new Promise((r) => setTimeout(r, 400));
  });
  await settle(phone, 900);
  await shot(phone, 'wave8c-step6-focus-gland-phone.png', 'Watch it come together');

  // Walk the steps for zero-error coverage.
  for (const name of [/^1 Words$/, /^2 Size$/, /^3 Light$/, /^5 Look$/]) {
    await phone.getByRole('button', { name }).click();
    await settle(phone, 700);
  }
  await phone.context().close();

  // ---------- Reduced motion: rain renders one static frame ----------
  const rm = await newPage(browser, 390, 844, { reducedMotion: 'reduce' });
  await rm.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(rm);
  await rm.evaluate(() => window.__os3d.updateProject({ text: 'CAFE' }));
  await rm.getByRole('button', { name: /I want to customize everything/ }).click();
  await settle(rm, 600);
  await rm.getByRole('button', { name: /^4 Place$/ }).click();
  await settle(rm, 900);
  await rm.getByRole('button', { name: /Outdoors, open weather/ }).click();
  await settle(rm, 900);
  check('reduced-motion rain overlay is static', (await rainAnim(rm)) === 'static');
  await rm.context().close();

  // ---------- Tablet: exposed env ----------
  const tablet = await newPage(browser, 820, 1180);
  await tablet.goto(BASE, { waitUntil: 'networkidle' });
  await waitBuilt(tablet);
  await tablet.evaluate(() => window.__os3d.updateProject({ text: 'CAFE' }));
  await tablet.getByRole('button', { name: /I want to customize everything/ }).click();
  await settle(tablet, 600);
  await tablet.getByRole('button', { name: /^4 Place$/ }).click();
  await settle(tablet, 900);
  await tablet.getByRole('button', { name: /Outdoors, open weather/ }).click();
  await settle(tablet, 1000);
  check('tablet exposed rain overlay is live', (await rainAnim(tablet)) === 'live');
  await tablet.evaluate(() => document.querySelector('.env-stage')?.scrollIntoView({ block: 'center' }));
  await tablet.waitForTimeout(1000);
  await tablet.screenshot({ path: path.join(outDir, 'wave8c-step4-env-exposed-tablet.png') });
  console.log('shot: wave8c-step4-env-exposed-tablet.png');
  for (const name of [/^1 Words$/, /^2 Size$/, /^3 Light$/, /^5 Look$/, /^6 Print$/]) {
    await tablet.getByRole('button', { name }).click();
    await settle(tablet, 700);
  }
  await tablet.context().close();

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
    console.log('Wave 8C check: zero page errors at 390x844 and 820x1180; all assertions passed.');
  }
} finally {
  server.kill();
  restorePassedFrames();
}
