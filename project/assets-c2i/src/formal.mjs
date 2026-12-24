// Formal drawing at final resolution, developed from the selected revisions.
// Carried required repairs are implemented per family (see PLAN.md).
import { writeFileSync } from 'node:fs';
import * as L from './lib.mjs';
import { croissant2, fern2, massLeaf } from './rev1.mjs';
const OUT = new URL('../final/', import.meta.url).pathname;
const save = (name, svg) => writeFileSync(OUT + name + '.svg', svg);
const S = 1024;

/* ============ WALLPAPER — 1024 tile, TRUE half-drop, whisper underlayer ============ */
{
  const r = L.rng(37);
  // Half-drop lattice: motif anchors in columns; odd columns offset by half
  // the vertical step (256). Anchors wrap-drawn -> seamless + half-drop.
  let under = '', mid = '';
  for (const [x, y, s, rot] of [[200, 420, 2.6, -16], [760, 180, 2.3, 20], [520, 860, 2.8, 4], [980, 640, 2.1, -28], [60, 60, 1.9, 36]])
    under += massLeaf(x, y, s, '#1D1423', rot); // whisper: ~1 value step off the #181119 ground, vein nearly gone
  under = under.replaceAll('rgba(0,0,0,0.18)', 'rgba(0,0,0,0.07)');
  const bloomAt = (x, y, s, fam) => {
    const [c, d, li] = fam === 'rose'
      ? ['#A9718B', '#6E4258', '#D3A7BC'] : ['#A97B4F', '#77572F', '#CBA26B'];
    let g = L.bloom(r, x, y, s * 1.9, c, d, li, L.R(r, -25, 25));
    g += L.leaf(r, x + 58 * s, y + 46 * s, s * 1.9, 44, 14, '#4E6252', '#75886F', L.R(r, 15, 55));
    g += L.leaf(r, x - 60 * s, y + 34 * s, s * 1.9, 40, 13, '#435646', '#6B7F66', L.R(r, -55, -15));
    return g;
  };
  // columns at x=128,384,640,896; rows step 256; odd columns +128 vertical offset
  const fams = ['ochre', 'rose', 'ochre', 'rose'];
  for (let col = 0; col < 4; col++) {
    const x = 128 + col * 256, off = col % 2 ? 128 : 0;
    for (let row = 0; row < 4; row++) {
      const y = (row * 256 + off + 64) % 1024;
      const fam = fams[(col + row) % 4];
      const s = ((col * 7 + row * 3) % 3) * 0.09 + 0.34; // deliberate two-size system ~0.34 / 0.43 / 0.52
      mid += bloomAt(x + ((col * 31 + row * 47) % 41) - 20, y, s, fam);
    }
  }
  // fern in two variants, placed off-lattice
  mid += fern2(300, 700, 1.05, '#55684F', '#3E4F3C', -14);
  mid += fern2(880, 300, 0.85, '#4C604A', '#37493A', 38, -1);
  mid += L.sprig(r, 560, 480, 1.1, '#54624F', '#71836B', 14);
  mid += L.sprig(r, 120, 900, 0.95, '#54624F', '#71836B', -20);
  // gold dot clusters of 3 against stems
  let dots = '';
  for (const [x, y] of [[392, 262], [712, 800], [188, 486], [908, 530], [576, 640]])
    dots += `<circle cx="${x}" cy="${y}" r="6" fill="#D9C08A"/><circle cx="${x + 21}" cy="${y + 11}" r="4.5" fill="#C9AB6C"/><circle cx="${x + 7}" cy="${y + 24}" r="3.8" fill="#D9C08A"/>`;
  save('wallpaper-floral-dark', L.doc(S, S, `<rect width="${S}" height="${S}" fill="#181119"/>` + L.wrapped(S, () => under + mid + dots), L.tileClip(S)));
}

/* ============ FOLIAGE — 1024 tile, layered canopy (from rev1, not denser) ============ */
{
  const r = L.rng(51);
  let back = '', mid = '', front = '';
  for (const [x, y, s, rot] of [[180, 520, 3.0, -14], [600, 340, 3.4, 10], [940, 660, 2.8, 26], [360, 1000, 3.2, -4], [840, 80, 2.4, 34], [60, 80, 2.2, -28]])
    back += massLeaf(x, y, s, '#1C3524', rot);
  mid += L.sprig(r, 300, 660, 1.6, '#4A5D4C', '#67805F', 12);
  mid += L.sprig(r, 816, 600, 1.4, '#4A5D4C', '#67805F', -16);
  mid += L.sprig(r, 524, 420, 1.1, '#435646', '#5D7357', 24);
  const fronds = [[104, 420, 2.0, -20, 1.15], [300, 280, 1.7, 8, 0.8], [476, 470, 2.2, -6, 1.3], [660, 260, 1.8, 16, 0.9], [856, 430, 2.1, -26, 1.1], [984, 240, 1.5, 30, 0.75], [192, 904, 1.9, 10, 1.0], [432, 856, 2.1, -16, 1.2], [704, 904, 1.8, 4, 0.85], [936, 940, 2.0, -10, 1.05], [48, 1000, 1.6, 22, 0.9], [600, 660, 1.4, 44, 0.8]];
  for (const [x, y, s, rot, sx] of fronds) front += fern2(x, y, s, '#4E7A54', '#33543A', rot, sx);
  front += fern2(360, 180, 1.3, '#446C4B', '#2C4A33', 58, 1.1);
  front += fern2(796, 1040, 1.2, '#446C4B', '#2C4A33', -52, 1.0);
  save('foliage-greenery', L.doc(S, S, `<rect width="${S}" height="${S}" fill="#12251A"/>` + L.wrapped(S, () => back + mid + front), L.tileClip(S)));
}

/* ============ RUG TILE — 1024 seamless variant (softened bone palette) ============ */
{
  const dia = (x, y, s, stroke, fill, sw) =>
    `<g transform="translate(${x},${y}) scale(${s})"><path d="M0,-104 L80,0 L0,104 L-80,0 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/><path d="M0,-60 L46,0 L0,60 L-46,0 Z" fill="none" stroke="${stroke}" stroke-width="${sw * 0.8}"/><circle r="12" fill="${stroke}"/></g>`;
  let m = `<rect width="${S}" height="${S}" fill="#A44A28"/>`;
  m += L.wrapped(S, () =>
    dia(256, 256, 1, '#D8C39A', 'none', 6) + dia(768, 768, 1, '#D8C39A', 'none', 6) +
    dia(768, 256, 0.62, '#E2CFA3', '#C97A44', 5.6) + dia(256, 768, 0.62, '#E2CFA3', '#C97A44', 5.6) +
    dia(0, 512, 0.5, '#D8C39A', 'none', 5.6) + dia(512, 0, 0.5, '#D8C39A', 'none', 5.6) +
    dia(512, 512, 0.5, '#D8C39A', 'none', 5.6) + dia(1024, 512, 0.5, '#D8C39A', 'none', 5.6) + dia(512, 1024, 0.5, '#D8C39A', 'none', 5.6));
  m += L.weave(S, S, 22, '#000000', '#FFFFFF', 0.05);
  save('rug-terracotta-tile', L.doc(S, S, m, L.tileClip(S)));
}

/* ============ RUG BORDERED — 1024x768 formal composition ============ */
{
  const W = 1024, H = 768;
  let g = `<rect width="${W}" height="${H}" fill="#A44A28"/>`;
  const dia = (x, y, s, stroke, fill, sw) =>
    `<g transform="translate(${x},${y}) scale(${s})"><path d="M0,-104 L80,0 L0,104 L-80,0 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/><path d="M0,-60 L46,0 L0,60 L-46,0 Z" fill="none" stroke="${stroke}" stroke-width="${sw * 0.8}"/><circle r="12" fill="${stroke}"/></g>`;
  g += dia(283, 253, 1.05, '#D8C39A', 'none', 6) + dia(741, 253, 1.05, '#D8C39A', 'none', 6);
  g += dia(512, 400, 1.2, '#D8C39A', 'none', 6);
  g += dia(283, 547, 1.05, '#D8C39A', 'none', 6) + dia(741, 547, 1.05, '#D8C39A', 'none', 6);
  g += dia(512, 173, 0.6, '#E2CFA3', '#C97A44', 5.6) + dia(512, 616, 0.6, '#E2CFA3', '#C97A44', 5.6);
  g += dia(160, 400, 0.6, '#E2CFA3', '#C97A44', 5.6) + dia(864, 400, 0.6, '#E2CFA3', '#C97A44', 5.6);
  // border: deep rust outer, bone band (softened), rust pinstripe, bone hairline
  g += `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="#7E3418" stroke-width="26"/>`;
  g += `<rect x="42" y="42" width="${W - 84}" height="${H - 84}" fill="none" stroke="#D8C39A" stroke-width="12"/>`;
  g += `<rect x="58" y="58" width="${W - 116}" height="${H - 116}" fill="none" stroke="#B4552F" stroke-width="5"/>`;
  g += `<rect x="72" y="72" width="${W - 144}" height="${H - 144}" fill="none" stroke="#D8C39A" stroke-width="4"/>`;
  // corner motifs INSIDE the border corners
  for (const [x, y] of [[100, 100], [W - 100, 100], [100, H - 100], [W - 100, H - 100]])
    g += `<g transform="translate(${x},${y})"><path d="M0,-17 L13,0 L0,17 L-13,0 Z" fill="none" stroke="#D8C39A" stroke-width="3.4"/><circle r="3.6" fill="#D8C39A"/></g>`;
  g += L.weave(W, H, 22, '#000000', '#FFFFFF', 0.05);
  save('rug-terracotta-bordered', L.doc(W, H, g));
}
console.log('formal part 1 done');
