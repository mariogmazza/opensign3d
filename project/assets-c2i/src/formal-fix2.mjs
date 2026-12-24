// Formal repair pass 2: wallpaper half-drop as the governing structure —
// two wide motif columns, vertical step 512, column B offset exactly 256.
import { writeFileSync } from 'node:fs';
import * as L from './lib.mjs';
import { fern2, massLeaf } from './rev1.mjs';
const OUT = new URL('../final/', import.meta.url).pathname;
const S = 1024;
const r = L.rng(97);

let under = '';
for (const [x, y, s, rot] of [[512, 300, 2.7, 10], [90, 880, 2.2, -24], [900, 90, 2.0, 30], [420, 1010, 1.8, -8]])
  under += massLeaf(x, y, s, '#1D1423', rot);
under = under.replaceAll('rgba(0,0,0,0.18)', 'rgba(0,0,0,0.07)');

const bloomAt = (x, y, s, fam, rot) => {
  const [c, d, li] = fam === 'rose' ? ['#A9718B', '#6E4258', '#D3A7BC'] : ['#A97B4F', '#77572F', '#CBA26B'];
  let g = L.bloom(r, x, y, s * 1.9, c, d, li, rot);
  g += L.leaf(r, x + 62 * s, y + 48 * s, s * 1.9, 46, 15, '#4E6252', '#75886F', 38);
  g += L.leaf(r, x - 64 * s, y + 36 * s, s * 1.9, 42, 14, '#435646', '#6B7F66', -42);
  return g;
};

let mid = '';
// Column A (x=256): motifs at y 170 and y 682 (step 512)
mid += bloomAt(256, 170, 0.62, 'ochre', -12);
mid += fern2(256, 800, 1.1, '#55684F', '#3E4F3C', -12, 1);
// Column B (x=768): offset +256 — motifs at y 426 and y 938
mid += bloomAt(768, 426, 0.54, 'rose', 14);
mid += L.sprig(r, 768, 990, 1.3, '#54624F', '#71836B', 10);
// gold dot clusters grouped against two stems
let dots = '';
for (const [x, y] of [[352, 268], [672, 524]])
  dots += `<circle cx="${x}" cy="${y}" r="6" fill="#D9C08A"/><circle cx="${x + 21}" cy="${y + 11}" r="4.5" fill="#C9AB6C"/><circle cx="${x + 7}" cy="${y + 24}" r="3.8" fill="#D9C08A"/>`;

writeFileSync(OUT + 'wallpaper-floral-dark.svg',
  L.doc(S, S, `<rect width="${S}" height="${S}" fill="#181119"/>` + L.wrapped(S, () => under + mid + dots), L.tileClip(S)));
console.log('wallpaper half-drop v3 done');
