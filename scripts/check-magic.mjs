import { chromium } from 'playwright';
import { preview } from 'vite';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const server = await preview({ preview: { host: '127.0.0.1', port: 4650, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://127.0.0.1:4650/');
  const click = (name) => page.getByRole('button', { name }).click();
  const settled = () => page.waitForTimeout(700);
  const fits = async () =>
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('.showcase canvas').waitFor();
  await settled();
  await fits();
  await click(/60 seconds/);
  await click(/finish it/);
  await page.getByText('Your sign is ready!').waitFor();
  await settled();
  await fits();
  const download = page.waitForEvent('download');
  await click(/full print kit/);
  const files = unzipSync(await readFile(await (await download).path()));
  assert.ok(files['START-HERE.txt']?.length);
  assert.ok(Object.keys(files).some((name) => name.endsWith('.3mf')));
  console.log('Kit verified', Object.keys(files).length);
  await click(/^1 Words$/);
  for (const step of ['Words', 'Size', 'Light', 'Place', 'Look', 'Print']) {
    await click(new RegExp('^\\d ' + step + '$'));
    await page.waitForTimeout(1200);
    await fits();
    console.log(step, 'fits phone');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.httpServer.close();
}
