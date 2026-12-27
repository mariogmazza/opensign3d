// Formal repair pass 1: wallpaper half-drop made structural + window card layout.
import { writeFileSync } from 'node:fs';
import * as L from './lib.mjs';
import { croissant2, fern2, massLeaf } from './rev1.mjs';
const OUT = new URL('../final/', import.meta.url).pathname;
const save = (name, svg) => writeFileSync(OUT + name + '.svg', svg);
const S = 1024;

/* ===== Wallpaper: half-drop on a 3-column lattice, step 341, offset 170 =====
   Columns are wide and few so the offset is a governing rhythm, not a jitter;
   motif scale varies strongly and alternate columns lean on sprigs/ferns. */
{
  const r = L.rng(41);
  let under = '';
  for (const [x, y, s, rot] of [[200, 420, 2.6, -16], [760, 180, 2.3, 20], [520, 860, 2.8, 4], [980, 640, 2.1, -28], [60, 60, 1.9, 36]])
    under += massLeaf(x, y, s, '#1D1423', rot);
  under = under.replaceAll('rgba(0,0,0,0.18)', 'rgba(0,0,0,0.07)');
  const bloomAt = (x, y, s, fam, rot) => {
    const [c, d, li] = fam === 'rose' ? ['#A9718B', '#6E4258', '#D3A7BC'] : ['#A97B4F', '#77572F', '#CBA26B'];
    let g = L.bloom(r, x, y, s * 1.9, c, d, li, rot);
    g += L.leaf(r, x + 58 * s, y + 46 * s, s * 1.9, 44, 14, '#4E6252', '#75886F', L.R(r, 15, 55));
    g += L.leaf(r, x - 60 * s, y + 34 * s, s * 1.9, 40, 13, '#435646', '#6B7F66', L.R(r, -55, -15));
    return g;
  };
  let mid = '';
  const cols = [170, 512, 854], step = 341, off = 170;
  const plan = [
    // [col, row, kind, fam, scale]
    [0, 0, 'bloom', 'ochre', 0.52], [0, 1, 'sprig', '', 1.15], [0, 2, 'bloom', 'rose', 0.4],
    [1, 0, 'bloom', 'rose', 0.44], [1, 1, 'bloom', 'ochre', 0.36], [1, 2, 'fern', '', 1.0],
    [2, 0, 'sprig', '', 1.0], [2, 1, 'bloom', 'rose', 0.5], [2, 2, 'bloom', 'ochre', 0.42],
  ];
  for (const [ci, row, kind, fam, s] of plan) {
    const x = cols[ci] + ((ci * 53 + row * 37) % 61) - 30;
    const y = ((row * step + (ci % 2 ? off : 0) + 120) % 1024);
    if (kind === 'bloom') mid += bloomAt(x, y, s, fam, ((ci * 29 + row * 43) % 51) - 25);
    else if (kind === 'sprig') mid += L.sprig(r, x, y + 90, s, '#54624F', '#71836B', ci % 2 ? -16 : 14);
    else mid += fern2(x, y + 100, s, '#55684F', '#3E4F3C', ci % 2 ? 30 : -14, ci % 2 ? -1 : 1);
  }
  // a second fern variant off-lattice + dot clusters against stems
  mid += fern2(700, 950, 0.8, '#4C604A', '#37493A', 44, -1);
  let dots = '';
  for (const [x, y] of [[392, 262], [712, 800], [188, 486], [908, 530], [576, 640]])
    dots += `<circle cx="${x}" cy="${y}" r="6" fill="#D9C08A"/><circle cx="${x + 21}" cy="${y + 11}" r="4.5" fill="#C9AB6C"/><circle cx="${x + 7}" cy="${y + 24}" r="3.8" fill="#D9C08A"/>`;
  save('wallpaper-floral-dark', L.doc(S, S, `<rect width="${S}" height="${S}" fill="#181119"/>` + L.wrapped(S, () => under + mid + dots), L.tileClip(S)));
}

/* ===== Bakery window card: croissant clears all text; rule runs clean ===== */
{
  const CW = 1024, CH = 640;
  let c = `<rect width="${CW}" height="${CH}" fill="#26241F"/>`;
  c += `<rect x="24" y="24" width="${CW - 48}" height="${CH - 48}" fill="none" stroke="#8A7A5C" stroke-width="4"/>`;
  c += croissant2(235, 322, 2.0, -4); // spans roughly x 55..415 — text block starts at x 470
  c += `<text x="700" y="262" text-anchor="middle" font-family="Great Vibes" font-size="84" fill="#F2E4C4">Baked at Sunrise</text>`;
  c += `<path d="M465,306 L935,306" stroke="#B4552F" stroke-width="5"/>`;
  c += `<text x="700" y="372" text-anchor="middle" font-family="Noto Serif" font-size="22" letter-spacing="3" fill="#EFE6D0">CROISSANTS · SOURDOUGH · BAGUETTES</text>`;
  c += `<text x="700" y="428" text-anchor="middle" font-family="Noto Serif" font-size="22" letter-spacing="3" fill="#F5D78E">FROM 7 AM · EVERY DAY</text>`;
  c += `<text x="235" y="486" text-anchor="middle" font-family="Noto Serif" font-size="21" letter-spacing="4" fill="#B9A87F">FRESH FROM THE OVEN</text>`;
  save('bakery-window-card', L.doc(CW, CH, c));
}
console.log('formal fix 1 done');
