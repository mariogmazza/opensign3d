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
  await wait(1500);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.textContent?.includes("Check passed"), null, { timeout: 30000 });
  console.log('OFFLINE OK: app cold-reloaded offline and rebuilt the sign plate');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
