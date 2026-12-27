/**
 * Round 8 iteration harness (TEMPORARY — deleted before the final
 * commit). Mirrors wave10-check's flows with patient timeouts for
 * the shared VM's CPU contention; prints measured shares,
 * luminance samples and anchor projections per frame. Does NOT
 * restore passed frames — inspection wants the fresh files.
 * Usage: node scripts/r8-shots.mjs [scene ...]  (default: all)
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(appDir, '..', 'shots');
const PORT = '4319';
const BASE = `http://127.0.0.1:${PORT}/`;
const EXECUTABLE = '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const ONLY = process.argv.slice(2);
const want = (k) => ONLY.length === 0 || ONLY.includes(k);

const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', PORT, '--host', '127.0.0.1', '--strictPort'], { cwd: appDir, stdio: 'ignore' });
async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(BASE); if (r.ok) return; } catch { /* up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('preview server did not come up');
}
async function newPage(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (m.text().includes('Failed to load resource')) return;
    console.log('CONSOLE-ERR', m.text().slice(0, 200));
  });
  return page;
}
async function waitBuilt(page) {
  await page.waitForFunction(() => !!window.__os3d, { timeout: 120000 });
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 120000 });
}
const present = (page) => page.evaluate(() => window.__os3dStage?.present ?? null);

async function waitCameraSettled(page) {
  let last = null;
  for (let i = 0; i < 40; i++) {
    const cur = await page.evaluate(() => {
      const r = window.__os3dStage?.present?.signRect;
      return r ? JSON.stringify(r) : null;
    });
    if (cur && cur === last) return;
    last = cur;
    await page.waitForTimeout(500);
  }
}

async function waitScene(page, scene, dark) {
  await page.waitForFunction(
    (s) => {
      const pr = window.__os3dStage?.present;
      return pr && pr.scene === s.scene && (s.dark === undefined || pr.dark === s.dark);
    },
    { scene, dark },
    { timeout: 120000 },
  );
  await page.waitForTimeout(2000);
}
async function spinOff(page) {
  const btn = page.locator('.present-overlay').getByRole('button', { name: /Spin/ });
  const label = await btn.textContent().catch(() => '');
  if (label && label.includes('on')) await btn.click();
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(outDir, name), timeout: 120000 });
  console.log(`shot: ${name}`);
}
async function sampleStage(page, name) {
  const b64 = readFileSync(path.join(outDir, name)).toString('base64');
  const geo = await page.evaluate(() => {
    const el = document.querySelector('.present-stage .scene-box');
    const r = el?.getBoundingClientRect();
    const pr = window.__os3dStage?.present;
    return { stage: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null, rect: pr?.signRect ?? null, dsf: window.devicePixelRatio || 1 };
  });
  if (!geo.stage || !geo.rect) return null;
  return page.evaluate(async ({ b64, stage, rect, dsf }) => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = `data:image/png;base64,${b64}`; });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const sx = stage.x * dsf, sy = stage.y * dsf, sw = stage.w * dsf, sh = stage.h * dsf;
    const rx0 = sx + ((rect.x0 + 1) / 2) * sw, rx1 = sx + ((rect.x1 + 1) / 2) * sw;
    const ry0 = sy + (1 - (rect.y1 + 1) / 2) * sh, ry1 = sy + (1 - (rect.y0 + 1) / 2) * sh;
    const cx = (rx0 + rx1) / 2, cy = (ry0 + ry1) / 2;
    const hx0 = cx - (rx1 - rx0) * 0.7, hx1 = cx + (rx1 - rx0) * 0.7;
    const hy0 = cy - (ry1 - ry0) * 0.85, hy1 = cy + (ry1 - ry0) * 0.85;
    const d = g.getImageData(Math.floor(sx), Math.floor(sy), Math.floor(sw), Math.floor(sh)).data;
    const W = Math.floor(sw);
    const sign = [], halo = [], wall = [], wallRest = [];
    for (let y = 0; y < sh; y += 2) {
      for (let x = 0; x < sw; x += 2) {
        const i = (y * W + x) * 4;
        const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        const px = sx + x, py = sy + y;
        if (px >= rx0 && px <= rx1 && py >= ry0 && py <= ry1) sign.push(lum);
        else if (px >= hx0 && px <= hx1 && py >= hy0 && py <= hy1) halo.push(lum);
        else if (py >= hy0 && py <= hy1) wall.push(lum);
        else wallRest.push(lum);
      }
    }
    let wallSample = wall.length > 200 ? wall : wallRest;
    if (wallSample.length <= 200) {
      wallSample = [];
      for (let y = 0; y < sh; y += 2) {
        for (let x = 0; x < sw; x += 2) {
          const inCorner = (x < sw * 0.1 || x > sw * 0.9) && (y < sh * 0.1 || y > sh * 0.9);
          if (!inCorner) continue;
          const i = (y * W + x) * 4;
          wallSample.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
        }
      }
    }
    const pct = (arr, q) => {
      if (!arr.length) return 0;
      const a = [...arr].sort((m, n) => m - n);
      return a[Math.min(a.length - 1, Math.floor(q * a.length))];
    };
    const mean = (arr) => (arr.length ? arr.reduce((m, n) => m + n, 0) / arr.length : 0);
    return {
      signTop: +pct(sign, 0.97).toFixed(1), signMean: +mean(sign).toFixed(1),
      haloMean: +mean(halo).toFixed(1), haloTop: +pct(halo, 0.9).toFixed(1),
      wallMean: +mean(wallSample).toFixed(1),
    };
  }, { b64, stage: geo.stage, rect: geo.rect, dsf: geo.dsf });
}
async function report(page, label, name) {
  const pr = await present(page);
  const s = name ? await sampleStage(page, name) : null;
  console.log(`== ${label}: share=${pr?.signShare} calls=${pr?.drawCalls} lum=${JSON.stringify(s)}`);
  console.log(`   anchors=${JSON.stringify(pr?.anchors)}`);
}
async function openPresent(page) {
  await page.getByRole('button', { name: /^6 Print$/ }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: /Present my sign/ }).click();
  await page.waitForTimeout(1200);
}
async function setProject(page, patch) {
  await page.evaluate((p) => window.__os3d.updateProject(p), patch);
  await page.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 120000 });
  await page.waitForTimeout(700);
}
const NEON_TRIM = { shell: '#3A2E33', base: '#241C20' };

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  if (want('bedroom') || want('studio') || want('brick') || want('greenery')) {
    const phone = await newPage(browser, 390, 844);
    await phone.goto(BASE, { waitUntil: 'networkidle' });
    await waitBuilt(phone);
    await phone.locator('.gallery-mini[aria-label*="BAKERY"]').click();
    await phone.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 120000 });
    await phone.waitForTimeout(800);

    if (want('bedroom')) {
      await setProject(phone, {
        text: 'Sophia', fontId: 'sacramento', letterHeightMm: 400,
        lightingMode: 'neon', ledProductId: 'neon-6x12',
        colors: { ...NEON_TRIM, face: '#FF5CA8' },
      });
      await openPresent(phone);
      await waitScene(phone, 'bedroom');
      await spinOff(phone);
      await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
      await phone.waitForTimeout(2000);
      await shot(phone, 'wave10-bedroom-day.png');
      await report(phone, 'bedroom-day', 'wave10-bedroom-day.png');
      await phone.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
      await waitScene(phone, 'bedroom', true);
      await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
      await phone.waitForTimeout(2000);
      await shot(phone, 'wave10-bedroom-night.png');
      await report(phone, 'bedroom-night', 'wave10-bedroom-night.png');
      await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
      await phone.waitForTimeout(700);
    }

    if (want('studio')) {
      await setProject(phone, {
        text: 'LUMI', fontId: 'poppins-bold', letterHeightMm: 300,
        lightingMode: 'front', ledProductId: 'strip-10mm-120', voltage: 12,
        colors: { shell: '#B08D3E', base: '#6B5320', face: '#D9B45B' },
      });
      await openPresent(phone);
      await phone.locator('.present-overlay').getByRole('button', { name: /Beauty studio/ }).click();
      await waitScene(phone, 'studio');
      await spinOff(phone);
      await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
      await phone.waitForTimeout(2000);
      await shot(phone, 'wave10-studio-day.png');
      await report(phone, 'studio-day', 'wave10-studio-day.png');
      await phone.locator('.present-overlay').getByRole('button', { name: /Evening|Day/ }).click();
      await waitScene(phone, 'studio', true);
      await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
      await phone.waitForTimeout(2000);
      await shot(phone, 'wave10-studio-evening.png');
      await report(phone, 'studio-evening', 'wave10-studio-evening.png');
      await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
      await phone.waitForTimeout(700);
    }

    if (want('brick')) {
      await setProject(phone, {
        text: 'Lucky', fontId: 'sacramento', letterHeightMm: 200,
        lightingMode: 'neon', ledProductId: 'neon-6x12',
        colors: { ...NEON_TRIM, face: '#FF8C42' },
      });
      await openPresent(phone);
      await phone.locator('.present-overlay').getByRole('button', { name: /Brick wall/ }).click();
      await waitScene(phone, 'brick');
      await spinOff(phone);
      await phone.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
      await waitScene(phone, 'brick', true);
      await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
      await phone.waitForTimeout(2000);
      await shot(phone, 'wave10-brick-night.png');
      await report(phone, 'brick-night', 'wave10-brick-night.png');
      await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
      await phone.waitForTimeout(700);
    }

    if (want('greenery')) {
      await setProject(phone, {
        text: 'Good Vibes', fontId: 'sacramento', letterHeightMm: 160,
        lightingMode: 'neon', ledProductId: 'neon-6x12',
        colors: { ...NEON_TRIM, face: '#FF5CA8' },
      });
      await openPresent(phone);
      await phone.locator('.present-overlay').getByRole('button', { name: /Greenery wall/ }).click();
      await waitScene(phone, 'greenery');
      await spinOff(phone);
      await phone.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
      await waitScene(phone, 'greenery', true);
      await phone.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
      await phone.waitForTimeout(2000);
      await shot(phone, 'wave10-greenery-night.png');
      await report(phone, 'greenery-night', 'wave10-greenery-night.png');
      const md5 = createHash('md5').update(readFileSync(path.join(outDir, 'wave10-greenery-night.png'))).digest('hex');
      console.log(`greenery md5=${md5} (passed: f8075ab38aa089e9c4d61fdc409c6a6e) ${md5 === 'f8075ab38aa089e9c4d61fdc409c6a6e' ? 'IDENTICAL' : 'DIFFERS'}`);
      await phone.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
      await phone.waitForTimeout(700);
    }
    await phone.close();
  }

  if (want('living') || want('bakery')) {
    const phone2 = await newPage(browser, 390, 844);
    await phone2.goto(BASE, { waitUntil: 'networkidle' });
    await waitBuilt(phone2);
    await phone2.locator('.gallery-mini[aria-label*="BAKERY"]').click();
    await phone2.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 120000 });
    await phone2.waitForTimeout(800);
    await openPresent(phone2);
    await waitScene(phone2, 'bakery');
    await spinOff(phone2);
    if (want('living')) {
      await phone2.locator('.present-overlay').getByRole('button', { name: /Living room/ }).click();
      await waitScene(phone2, 'living');
      await phone2.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
      await waitScene(phone2, 'living', true);
      await shot(phone2, 'wave10-living-night-grade.png');
      await report(phone2, 'living-night', 'wave10-living-night-grade.png');
    }
    if (want('bakery')) {
      await phone2.locator('.present-overlay').getByRole('button', { name: /Bakery storefront/ }).click();
      await waitScene(phone2, 'bakery');
      const pf = await present(phone2);
      if (!pf?.dark) await phone2.locator('.present-overlay').getByRole('button', { name: /Dusk|Day/ }).click();
      await waitScene(phone2, 'bakery', true);
      await phone2.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
      await phone2.waitForTimeout(2000);
      await phone2.waitForTimeout(1000);
      await shot(phone2, 'wave10-bakery-dusk-art.png');
      await report(phone2, 'bakery-dusk', 'wave10-bakery-dusk-art.png');
    }
    await phone2.close();
  }

  if (want('tablet')) {
    const tablet = await newPage(browser, 820, 1180);
    await tablet.goto(BASE, { waitUntil: 'networkidle' });
    await waitBuilt(tablet);
    await tablet.locator('.gallery-mini[aria-label*="BAKERY"]').click();
    await tablet.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 120000 });
    await setProject(tablet, {
      text: 'Sophia', fontId: 'sacramento', letterHeightMm: 400,
      lightingMode: 'neon', ledProductId: 'neon-6x12',
      colors: { ...NEON_TRIM, face: '#FF5CA8' },
    });
    await openPresent(tablet);
    await waitScene(tablet, 'bedroom');
    await spinOff(tablet);
    await tablet.locator('.present-overlay').getByRole('button', { name: /Night|Day/ }).click();
    await waitScene(tablet, 'bedroom', true);
    await tablet.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
    await tablet.waitForTimeout(2000);
    await shot(tablet, 'wave10-bedroom-night-tablet.png');
    await report(tablet, 'bedroom-tablet', 'wave10-bedroom-night-tablet.png');
    await tablet.locator('.present-overlay').getByRole('button', { name: /Back/ }).click();
    await tablet.waitForTimeout(700);
    await setProject(tablet, {
      text: 'LUMI', fontId: 'poppins-bold', letterHeightMm: 300,
      lightingMode: 'front', ledProductId: 'strip-10mm-120', voltage: 12,
      colors: { shell: '#B08D3E', base: '#6B5320', face: '#D9B45B' },
    });
    await openPresent(tablet);
    await tablet.locator('.present-overlay').getByRole('button', { name: /Beauty studio/ }).click();
    await waitScene(tablet, 'studio');
    await tablet.locator('.present-overlay').getByRole('button', { name: /Day|Evening/ }).click();
    await waitScene(tablet, 'studio', true);
    await spinOff(tablet);
    await tablet.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
    await waitCameraSettled(tablet);
    await tablet.waitForTimeout(2000);
    await shot(tablet, 'wave10-studio-evening-tablet.png');
    await report(tablet, 'studio-evening-tablet', 'wave10-studio-evening-tablet.png');
    await tablet.locator('.present-overlay').getByRole('button', { name: /Day|Evening/ }).click();
    await waitScene(tablet, 'studio', false);
    await tablet.locator('.present-overlay').getByRole('button', { name: 'Three-quarter', exact: true }).click();
    await waitCameraSettled(tablet);
    await tablet.waitForTimeout(2000);
    await shot(tablet, 'wave10-studio-day-tablet.png');
    await report(tablet, 'studio-day-tablet', 'wave10-studio-day-tablet.png');
    await tablet.close();
  }

  if (want('fonts')) {
    const fc = await newPage(browser, 390, 844);
    await fc.goto(BASE, { waitUntil: 'networkidle' });
    await waitBuilt(fc);
    await fc.locator('.gallery-mini[aria-label*="BAKERY"]').click();
    await fc.waitForFunction(() => window.__os3d.stage().building === false, { timeout: 120000 });
    await setProject(fc, { text: 'Sophia', fontId: 'sacramento' });
    await fc.waitForTimeout(1500);
    const trunc = await fc.evaluate(() => [...document.querySelectorAll('.font-card')].map((card) => {
      const el = card.querySelector('.sample');
      return {
        card: card.querySelector('.fname')?.textContent,
        text: el?.textContent,
        sw: el?.scrollWidth, cw: el?.clientWidth,
        fs: el ? parseFloat(getComputedStyle(el).fontSize) : 0,
      };
    }));
    for (const t of trunc) console.log(`fontcard ${t.card}: "${t.text}" fs=${t.fs} sw=${t.sw} cw=${t.cw} ${t.sw <= t.cw + 1 ? 'FITS' : 'TRUNCATES'}`);
    await fc.locator('.font-grid').screenshot({ path: path.join(outDir, 'wave10-fontcards-phone.png'), timeout: 120000 });
    console.log('shot: wave10-fontcards-phone.png');
    await fc.close();
  }

  await browser.close();
  console.log('R8 HARNESS DONE');
} finally {
  server.kill();
}
