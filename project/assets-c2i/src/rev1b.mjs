// Revision 1 part 2: bordered rug composition, prints set, bakery hybrid.
import { writeFileSync } from 'node:fs';
import * as L from './lib.mjs';
import { croissant2, fern2 } from './rev1.mjs';
const OUT = new URL('../rev1/', import.meta.url).pathname;
const save = (name, svg) => writeFileSync(OUT + name + '.svg', svg);

/* ---------- Bordered rug composition (768x576 study; rug-B banding as border) ---------- */
{
  const W = 768, H = 576;
  let g = `<rect width="${W}" height="${H}" fill="#A44A28"/>`;
  // inner diamond field (rug-A, looser)
  const dia = (x, y, s, stroke, fill, sw) =>
    `<g transform="translate(${x},${y}) scale(${s})"><path d="M0,-52 L40,0 L0,52 L-40,0 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/><path d="M0,-30 L23,0 L0,30 L-23,0 Z" fill="none" stroke="${stroke}" stroke-width="${sw * 0.8}"/><circle r="6" fill="${stroke}"/></g>`;
  g += dia(212, 190, 1.05, '#DCC49A', 'none', 3.2) + dia(556, 190, 1.05, '#DCC49A', 'none', 3.2);
  g += dia(384, 300, 1.2, '#DCC49A', 'none', 3.2);
  g += dia(212, 410, 1.05, '#DCC49A', 'none', 3.2) + dia(556, 410, 1.05, '#DCC49A', 'none', 3.2);
  g += dia(384, 130, 0.6, '#EAD9B8', '#C97A44', 3) + dia(384, 462, 0.6, '#EAD9B8', '#C97A44', 3);
  g += dia(120, 300, 0.6, '#EAD9B8', '#C97A44', 3) + dia(648, 300, 0.6, '#EAD9B8', '#C97A44', 3);
  // border frame: bands borrowed from rug-B (cream, rust pinstripe, deep rust outer)
  g += `<rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#7E3418" stroke-width="20"/>`;
  g += `<rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="#E7DCC2" stroke-width="9"/>`;
  g += `<rect x="42" y="42" width="${W - 84}" height="${H - 84}" fill="none" stroke="#B4552F" stroke-width="4"/>`;
  g += `<rect x="54" y="54" width="${W - 108}" height="${H - 108}" fill="none" stroke="#E7DCC2" stroke-width="3"/>`;
  // corner diamonds on the border
  for (const [x, y] of [[24, 24], [W - 24, 24], [24, H - 24], [W - 24, H - 24]])
    g += `<g transform="translate(${x},${y})"><path d="M0,-13 L10,0 L0,13 L-10,0 Z" fill="#E7DCC2"/></g>`;
  g += L.weave(W, H, 11, '#000000', '#FFFFFF', 0.07);
  save('rug-bordered', L.doc(W, H, g));
}

/* ---------- Prints rev: botanical set, peony hero ---------- */
{
  const r = L.rng(71);
  const PW = 384, PH = 512;
  const paper = `<rect width="${PW}" height="${PH}" fill="#F4ECDA"/>`;
  const rule = `<path d="M60,404 L324,404" stroke="#B9A87F" stroke-width="1.6"/>`;
  const cap = (t, fill = '#5A5142') => `<text x="192" y="478" text-anchor="middle" font-family="Noto Serif" font-size="17" letter-spacing="3" fill="${fill}">${t}</text>`;
  // P1 eucalyptus: oval leaves, graded sizes, alternating, deepened
  let eu = `<path d="M192,392 C 186,300 198,180 192,84" fill="none" stroke="#44543F" stroke-width="4.4"/>`;
  const pairs = [[352, 30, 21], [308, 27, 19], [264, 24, 17], [222, 21, 15], [182, 18, 13], [146, 15, 11]];
  for (const [y, w, h] of pairs) {
    eu += `<ellipse cx="${192 - w - 4}" cy="${y}" rx="${w}" ry="${h}" fill="#6E8567" transform="rotate(-24 ${192 - w - 4} ${y})"/>`;
    eu += `<ellipse cx="${192 + w + 4}" cy="${y - 16}" rx="${w * 0.94}" ry="${h * 0.94}" fill="#7E947F" transform="rotate(24 ${192 + w + 4} ${y - 16})"/>`;
  }
  eu += `<ellipse cx="192" cy="98" rx="12" ry="9" fill="#87A186"/>`;
  save('prints-1', L.doc(PW, PH, paper + eu + rule + cap('EUCALYPTUS')));
  // P2 peony HERO: full-bleed warm ground, cream/blush bloom
  let hero = `<rect width="${PW}" height="${PH}" fill="#A9662F"/>`;
  hero += `<rect width="${PW}" height="${PH}" fill="none" stroke="#8A5225" stroke-width="26"/>`;
  hero += L.bloom(r, 192, 218, 2.9, '#E8C9A0', '#C79F68', '#F7E3C2', 8);
  hero += L.leaf(r, 128, 356, 1.25, 60, 20, '#54684C', '#7E947F', -32);
  hero += L.leaf(r, 256, 356, 1.25, 60, 20, '#54684C', '#7E947F', 32);
  hero += `<path d="M52,404 L332,404" stroke="#E8C9A0" stroke-width="1.6"/>`;
  hero += cap('PEONY', '#F7E3C2');
  save('prints-2', L.doc(PW, PH, hero));
  // P3 citrus (kept, slightly deepened leaves)
  let cit = `<path d="M110,380 C 150,300 210,220 268,120" fill="none" stroke="#6B4A2C" stroke-width="6" stroke-linecap="round"/>`;
  for (const [x, y, rr] of [[238, 190, 40], [168, 268, 34], [272, 286, 30]])
    cit += `<circle cx="${x}" cy="${y}" r="${rr}" fill="#DFA53F"/><circle cx="${x - rr * 0.3}" cy="${y - rr * 0.32}" r="${rr * 0.34}" fill="#EFC26A"/>`;
  for (const [x, y, rot] of [[140, 190, -52], [250, 120, 24], [300, 220, 58], [120, 300, -70], [215, 330, 130]])
    cit += L.leaf(r, x, y, 1.05, 56, 19, '#54684C', '#7E947F', rot);
  save('prints-3', L.doc(PW, PH, paper + cit + rule + cap('CITRUS')));
  // P4 fern: darker, fronds end cleanly above the rule
  let fe = `<g transform="translate(148,392)">${fern2(0, 0, 1.32, '#4E6252', '#37493A', -7)}</g>`;
  fe += `<g transform="translate(240,392)">${fern2(0, 0, 1.12, '#5F7263', '#435646', 9)}</g>`;
  save('prints-4', L.doc(PW, PH, paper + fe + rule + cap('FERN')));
}

/* ---------- Bakery rev: poster-first hybrid on the chalkboard ---------- */
{
  const BW = 512, BH = 640;
  let g = `<rect width="${BW}" height="${BH}" fill="#26241F"/>`;
  g += `<rect width="${BW}" height="46" fill="#B33A26"/>`;
  g += `<text x="256" y="31" text-anchor="middle" font-family="Noto Serif" font-size="19" letter-spacing="6" fill="#F6EDD8">THE LITTLE BAKERY</text>`;
  g += `<rect x="20" y="66" width="${BW - 40}" height="${BH - 86}" fill="none" stroke="#8A7A5C" stroke-width="2.5"/>`;
  g += `<text x="256" y="138" text-anchor="middle" font-family="Great Vibes" font-size="58" fill="#F2E4C4">Fresh Daily</text>`;
  g += croissant2(256, 196, 1.5, -3);
  g += `<path d="M116,238 L396,238" stroke="#B4552F" stroke-width="3"/>`;
  const items = [['Butter Croissant', '4.50'], ['Sourdough Loaf', '6.00'], ['Baguette', '3.75'], ['Cinnamon Roll', '4.25'], ['Almond Danish', '4.75'], ['Coffee of the Day', '3.50']];
  items.forEach(([n, p], i) => {
    const y = 292 + i * 47;
    g += `<text x="84" y="${y}" font-family="Noto Serif" font-size="25" fill="#EFE6D0">${n}</text>`;
    g += `<text x="428" y="${y}" text-anchor="end" font-family="Noto Serif" font-size="25" fill="#F0CE8A">${p}</text>`;
    g += `<path d="M84,${y + 12} L428,${y + 12}" stroke="#5A5344" stroke-width="1.4" stroke-dasharray="2 6"/>`;
  });
  g += `<text x="256" y="606" text-anchor="middle" font-family="Noto Serif" font-size="16" letter-spacing="4" fill="#B9A87F">BAKED AT SUNRISE · EVERY DAY</text>`;
  save('bakery', L.doc(BW, BH, g));
}
console.log('rev1 part 2 done');
