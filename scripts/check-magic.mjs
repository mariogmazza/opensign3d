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
  const workflow = page.getByRole('navigation', { name: 'Workflow' });
  const tools = page.getByRole('navigation', { name: 'Design tools' });
  const sign = page.getByRole('textbox', { name: 'Sign text', exact: true });
  await sign.waitFor();
  const initial = await sign.inputValue();
  await sign.fill('FRESH');
  await click('Undo');
  assert.equal(await sign.inputValue(), initial);
  await click('Redo');
  assert.equal(await sign.inputValue(), 'FRESH');
  await click('Undo');
  const height = page.getByRole('spinbutton', { name: 'Letter height' });
  const originalHeight = await height.inputValue();
  await height.fill('17');
  // Force a layout rebuild while the dimension field still has focus.
  await page.evaluate(() => window.__os3d.updateProject({ text: 'DRAFT' }));
  await page.waitForFunction(() => window.__os3d.layout()?.glyphCount === 5 && !window.__os3d.stage().building);
  assert.equal(await height.inputValue(), '17');
  await height.fill(originalHeight);
  await height.blur();
  await click('Undo');
  await click('Expand controls');
  await click('Show model');
  await click('Project and templates');
  await page.locator('.showcase canvas').waitFor();
  await settled();
  await fits();
  await click('Open print review');
  await page.getByRole('heading', { name: 'Ready to print', exact: true }).waitFor();
  await settled();
  await fits();
  const download = page.waitForEvent('download');
  await click(/full print kit/);
  const files = unzipSync(await readFile(await (await download).path()));
  assert.ok(files['START-HERE.txt']?.length);
  assert.ok(Object.keys(files).some((name) => name.endsWith('.3mf')));
  console.log('Kit verified', Object.keys(files).length);
  await workflow.getByRole('button', { name: 'Design', exact: true }).click();
  for (const tool of ['Text', 'Light', 'Place', 'Look']) {
    await tools.getByRole('button', { name: tool, exact: true }).click();
    await settled();
    await fits();
    console.log(tool, 'fits phone');
  }
  await page.getByText('Print pieces and inspection', { exact: true }).click();
  await page.locator('.piece-rowbtn').first().click();
  const previewPanel = page.locator('details').filter({ hasText: 'Assembled sign preview' });
  await previewPanel.locator('.setting-content').waitFor();
  assert.ok(await previewPanel.evaluate(el => el.open));
  for (const phase of ['Split', 'Review']) {
    await workflow.getByRole('button', { name: phase, exact: true }).click();
    await settled();
    await fits();
    console.log(phase, 'fits phone');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.httpServer.close();
}
