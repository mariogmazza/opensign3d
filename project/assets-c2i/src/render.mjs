// Render SVG -> PNG with Chromium (Playwright from the app's node_modules).
// Usage: node render.mjs <svgPath> <pngPath> <w> <h> [--tile2]
// --tile2 renders the svg repeated 2x2 at the given tile size (seam judge).
import { chromium } from '/home/hatch/workspace/opensign3d-v2/app/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';

const [svgPath, pngPath, wS, hS, mode] = process.argv.slice(2);
const w = +wS, h = +hS;
const svg = readFileSync(svgPath, 'utf8');
import { readFileSync as rf } from 'node:fs';
const fonts = rf(new URL('./fonts.css', import.meta.url), 'utf8');
let body = svg;
if (mode === '--tile2') {
  const inner = svg.replace(/width="\d+" height="\d+"/, `width="${w}" height="${h}"`);
  body = `<div style="display:grid;grid-template-columns:${w}px ${w}px;width:${w * 2}px">${inner}${inner}${inner}${inner}</div>`;
}
const html = `<html><head><style>${fonts}*{margin:0;padding:0}svg{display:block}</style></head><body>${body}</body></html>`;
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell' });
const page = await browser.newPage({ viewport: { width: mode === '--tile2' ? w * 2 : w, height: mode === '--tile2' ? h * 2 : h } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(120);
await page.screenshot({ path: pngPath });
await browser.close();
console.log('rendered', pngPath);
