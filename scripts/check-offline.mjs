import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', '4175', '--host', '127.0.0.1'], { cwd: process.cwd(), stdio: 'pipe' });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
try {
  for (let i = 0; i < 40; i++) { try { const r = await fetch('http://127.0.0.1:4175/'); if (r.ok) break; } catch {} await wait(400); }
  const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4175/', { waitUntil: 'networkidle' });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => document.body.textContent?.includes("Drafter's check passed"), { timeout: 30000 });
  await wait(1500);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.textContent?.includes("Drafter's check passed"), { timeout: 30000 });
  console.log('OFFLINE OK: app cold-reloaded offline and rebuilt the sign plate');
  await browser.close();
} finally { server.kill('SIGTERM'); }
