import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', '4175', '--host', '127.0.0.1', '--strictPort'], { cwd: process.cwd(), stdio: 'pipe' });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let browser;
try {
  let ready = false;
  for (let i = 0; i < 40; i++) { try { const r = await fetch('http://127.0.0.1:4175/'); if (r.ok) { ready = true; break; } } catch {} await wait(400); }
  if (!ready) throw new Error('Offline preview did not start');
  browser = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}), args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4175/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 60000 });
  await page.waitForFunction(() => document.body.textContent?.includes("Check passed"), null, { timeout: 30000 });
  const install = page.getByRole('button', { name: 'Install OpenSign3D' });
  await install.waitFor({ state: 'visible' });
  // Test the captured prompt contract without claiming a native OS install.
  const cancelled = await page.evaluate(() => {
    window.__installPromptCalls = 0;
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    offer.prompt = async () => { window.__installPromptCalls++; };
    offer.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(offer);
    return offer.defaultPrevented;
  });
  if (!cancelled) throw new Error('Install prompt was not captured');
  await install.click();
  await page.getByRole('status').filter({ hasText: 'Installation accepted' }).waitFor();
  if (await page.evaluate(() => window.__installPromptCalls) !== 1) throw new Error('Install prompt was not called once');
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    const response = await fetch(link.href);
    return response.json();
  });
  for (const size of ['192x192', '512x512']) {
    if (!manifest.icons.some(icon => icon.sizes === size && icon.type === 'image/png')) throw new Error('Missing PWA icon: ' + size);
  }
  console.log('INSTALL OK: browser install-prompt contract and manifest icons (simulated prompt)');
  await wait(1500);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.textContent?.includes("Check passed"), null, { timeout: 30000 });
  await page.getByRole('button', { name: 'Install OpenSign3D' }).waitFor({ state: 'visible' });
  console.log('OFFLINE OK: app cold-reloaded offline and rebuilt the sign plate');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
