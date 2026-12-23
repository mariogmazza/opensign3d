// Formal part 2: prints set (768x1024) + bakery pieces (1024 wide).
import { writeFileSync } from 'node:fs';
import * as L from './lib.mjs';
import { croissant2, fern2 } from './rev1.mjs';
const OUT = new URL('../final/', import.meta.url).pathname;
const save = (name, svg) => writeFileSync(OUT + name + '.svg', svg);
const PW = 768, PH = 1024;

/* ============ PRINTS ============ */
{
  const r = L.rng(71);
  const paper = `<rect width="${PW}" height="${PH}" fill="#F4ECDA"/>`;
  const rule = `<path d="M120,808 L648,808" stroke="#B9A87F" stroke-width="3"/>`;
  const cap = (t, fill = '#5A5142') => `<text x="384" y="956" text-anchor="middle" font-family="Noto Serif" font-size="34" letter-spacing="6" fill="${fill}">${t}</text>`;
  // 1 — Eucalyptus, deepened overall (both sides), graded oval leaves, clean bud tip
  let eu = `<path d="M384,784 C 372,600 396,360 384,168" fill="none" stroke="#3E5040" stroke-width="9"/>`;
  const pairs = [[704, 60, 42], [616, 54, 38], [528, 48, 34], [444, 42, 30], [364, 36, 26], [292, 30, 22]];
  for (const [y, w, h] of pairs) {
    eu += `<ellipse cx="${384 - w - 8}" cy="${y}" rx="${w}" ry="${h}" fill="#5F7A58" transform="rotate(-24 ${384 - w - 8} ${y})"/>`;
    eu += `<ellipse cx="${384 + w + 8}" cy="${y - 32}" rx="${w * 0.94}" ry="${h * 0.94}" fill="#68825F" transform="rotate(24 ${384 + w + 8} ${y - 32})"/>`;
  }
  eu += `<ellipse cx="384" cy="176" rx="17" ry="24" fill="#5F7A58"/>`;
  save('print-eucalyptus', L.doc(PW, PH, paper + eu + rule + cap('EUCALYPTUS')));
  // 2 — Peony hero, full-bleed warm ground
  let hero = `<rect width="${PW}" height="${PH}" fill="#A9662F"/>`;
  hero += `<rect width="${PW}" height="${PH}" fill="none" stroke="#8A5225" stroke-width="52"/>`;
  hero += L.bloom(r, 384, 436, 5.8, '#E8C9A0', '#C79F68', '#F7E3C2', 8);
  hero += L.leaf(r, 256, 712, 2.5, 60, 20, '#54684C', '#7E947F', -32);
  hero += L.leaf(r, 512, 712, 2.5, 60, 20, '#54684C', '#7E947F', 32);
  hero += `<path d="M104,808 L664,808" stroke="#E8C9A0" stroke-width="3"/>`;
  hero += cap('PEONY', '#F7E3C2');
  save('print-peony', L.doc(PW, PH, hero));
  // 3 — Citrus
  let cit = `<path d="M220,760 C 300,600 420,440 536,240" fill="none" stroke="#6B4A2C" stroke-width="12" stroke-linecap="round"/>`;
  for (const [x, y, rr] of [[476, 380, 80], [336, 536, 68], [544, 572, 60]])
    cit += `<circle cx="${x}" cy="${y}" r="${rr}" fill="#DFA53F"/><circle cx="${x - rr * 0.3}" cy="${y - rr * 0.32}" r="${rr * 0.34}" fill="#EFC26A"/>`;
  for (const [x, y, rot] of [[280, 380, -52], [500, 240, 24], [600, 440, 58], [240, 600, -70], [430, 660, 130]])
    cit += L.leaf(r, x, y, 2.1, 56, 19, '#54684C', '#7E947F', rot);
  save('print-citrus', L.doc(PW, PH, paper + cit + rule + cap('CITRUS')));
  // 4 — Fern, darker step, bases clean above the rule
  let fe = `<g transform="translate(296,784)">${fern2(0, 0, 2.64, '#4E6252', '#37493A', -7)}</g>`;
  fe += `<g transform="translate(480,784)">${fern2(0, 0, 2.24, '#5F7263', '#435646', 9)}</g>`;
  save('print-fern', L.doc(PW, PH, paper + fe + rule + cap('FERN')));
}

/* ============ BAKERY — menu board 1024x1280 + window card 1024x640 ============ */
{
  const BW = 1024, BH = 1280;
  let g = `<rect width="${BW}" height="${BH}" fill="#26241F"/>`;
  // faint chalk speckle
  const r = L.rng(97);
  let sp = '<g fill="#FFFFFF">';
  for (let i = 0; i < 260; i++) sp += `<circle cx="${L.R(r, 30, 994)}" cy="${L.R(r, 120, 1250)}" r="${L.R(r, 0.7, 1.7)}" opacity="${L.R(r, 0.02, 0.05)}"/>`;
  g += sp + '</g>';
  g += `<rect width="${BW}" height="92" fill="#B33A26"/>`;
  g += `<text x="512" y="62" text-anchor="middle" font-family="Noto Serif" font-size="38" letter-spacing="12" fill="#F6EDD8">THE LITTLE BAKERY</text>`;
  g += `<rect x="40" y="132" width="${BW - 80}" height="${BH - 172}" fill="none" stroke="#8A7A5C" stroke-width="5"/>`;
  g += `<text x="512" y="276" text-anchor="middle" font-family="Great Vibes" font-size="116" fill="#F2E4C4">Fresh Daily</text>`;
  g += croissant2(512, 392, 3.0, -3);
  g += `<path d="M232,476 L792,476" stroke="#B4552F" stroke-width="6"/>`;
  const items = [['Butter Croissant', '4.50'], ['Sourdough Loaf', '6.00'], ['Baguette', '3.75'], ['Cinnamon Roll', '4.25'], ['Almond Danish', '4.75'], ['Coffee of the Day', '3.50']];
  items.forEach(([n, p], i) => {
    const y = 584 + i * 94;
    g += `<text x="168" y="${y}" font-family="Noto Serif" font-size="50" fill="#EFE6D0">${n}</text>`;
    g += `<text x="856" y="${y}" text-anchor="end" font-family="Noto Serif" font-size="50" fill="#F5D78E">${p}</text>`;
    g += `<path d="M168,${y + 24} L856,${y + 24}" stroke="#5A5344" stroke-width="2.6" stroke-dasharray="4 12"/>`;
  });
  g += `<text x="512" y="1212" text-anchor="middle" font-family="Noto Serif" font-size="32" letter-spacing="8" fill="#B9A87F">BAKED AT SUNRISE · EVERY DAY</text>`;
  save('bakery-menu-board', L.doc(BW, BH, g));
  // Window card: same board language, landscape, croissant + sunrise line
  const CW = 1024, CH = 640;
  let c = `<rect width="${CW}" height="${CH}" fill="#26241F"/>`;
  c += `<rect x="24" y="24" width="${CW - 48}" height="${CH - 48}" fill="none" stroke="#8A7A5C" stroke-width="4"/>`;
  c += croissant2(300, 330, 2.6, -4);
  c += `<text x="600" y="290" text-anchor="middle" font-family="Great Vibes" font-size="92" fill="#F2E4C4">Baked at Sunrise</text>`;
  c += `<path d="M470,330 L880,330" stroke="#B4552F" stroke-width="5"/>`;
  c += `<text x="600" y="392" text-anchor="middle" font-family="Noto Serif" font-size="30" letter-spacing="5" fill="#EFE6D0">CROISSANTS · SOURDOUGH · BAGUETTES</text>`;
  c += `<text x="600" y="446" text-anchor="middle" font-family="Noto Serif" font-size="26" letter-spacing="4" fill="#F5D78E">FROM 7 AM · EVERY DAY</text>`;
  save('bakery-window-card', L.doc(CW, CH, c));
}
console.log('formal part 2 done');
