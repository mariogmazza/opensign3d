// Revision 1: structural reorganisation + required repairs on the selected studies.
import { writeFileSync } from 'node:fs';
import * as L from './lib.mjs';
const S = 512, OUT = new URL('../rev1/', import.meta.url).pathname;
const save = (name, svg) => writeFileSync(OUT + name + '.svg', svg);

// Crescent croissant: tapered segments along an arc, groove arcs between.
export function croissant2(x, y, s, rot, body = '#D99A4E', shade = '#A96F2C', light = '#F0C078') {
  let g = `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">`;
  const segs = [[-64, 16, 15, 10, -38], [-46, 2, 20, 14, -22], [-24, -7, 24, 18, -8], [0, -10, 26, 20, 0], [24, -7, 24, 18, 8], [46, 2, 20, 14, 22], [64, 16, 15, 10, 38]];
  for (const [cx, cy, w, h, a] of segs)
    g += `<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}" fill="${body}" transform="rotate(${a} ${cx} ${cy})"/>`;
  for (const [cx, cy, w, h, a] of [[-24, -9, 15, 13, -8], [0, -12, 16, 14, 0], [24, -9, 15, 13, 8]])
    g += `<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}" fill="${light}" transform="rotate(${a} ${cx} ${cy})"/>`;
  for (const gx of [-36, -12, 12, 36])
    g += `<path d="M${gx},-24 Q${gx + 4},0 ${gx},22" fill="none" stroke="${shade}" stroke-width="3" opacity="0.65"/>`;
  g += `<path d="M-76,22 Q0,40 76,22" fill="none" stroke="${shade}" stroke-width="3.4" opacity="0.55"/>`;
  return g + '</g>';
}
// Fern variant with width/tilt control and tapered leaflets.
export function fern2(x, y, s, main, dark, rot, sx = 1) {
  let g = `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s * sx},${s})">`;
  const H = 215;
  g += `<path d="M0,0 C 9,${-H * 0.4} -7,${-H * 0.75} 0,${-H}" fill="none" stroke="${dark}" stroke-width="3.6"/>`;
  for (let i = 0; i < 15; i++) {
    const t = i / 14, cy = -14 - t * (H - 26), ll = 60 * (1 - t * 0.8) + 4;
    g += `<path d="M0,${cy} q ${-ll * 0.55},${-ll * 0.3} ${-ll},${-ll * 0.14}" fill="none" stroke="${main}" stroke-width="${5.6 - t * 1.8}" stroke-linecap="round"/>`;
    g += `<path d="M0,${cy - 5} q ${ll * 0.55},${-ll * 0.3} ${ll},${-ll * 0.14}" fill="none" stroke="${main}" stroke-width="${5.6 - t * 1.8}" stroke-linecap="round"/>`;
  }
  return g + '</g>';
}
// Broad simple leaf mass (back layer / underlayer), low detail.
export function massLeaf(x, y, s, fill, rot) {
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})"><path d="M0,0 C 58,-14 84,-70 74,-128 C 65,-178 30,-204 0,-208 C -30,-204 -65,-178 -74,-128 C -84,-70 -58,-14 0,0 Z" fill="${fill}"/><path d="M0,-10 L0,-196" stroke="rgba(0,0,0,0.18)" stroke-width="4"/></g>`;
}

/* ---------- Wallpaper rev: selected B + half-drop, 3 tiers, muted ochre ---------- */
{
  const r = L.rng(29);
  let under = '', mid = '', dots = '';
  // tier 0: faint large leaf masses, very low contrast on the plum ground
  for (const [x, y, s, rot] of [[120, 300, 1.5, -18], [400, 130, 1.3, 22], [270, 500, 1.6, 6], [500, 380, 1.2, -30], [30, 60, 1.1, 40]])
    under += massLeaf(x, y, s, '#221827', rot);
  // tier 1: blooms — ochre muted + smaller; dusty rose at two deliberate sizes
  const blooms = [[84, 96, 0.8, '#A97B4F', '#77572F', '#CBA26B'], [318, 66, 0.62, '#A9718B', '#6E4258', '#D3A7BC'], [452, 176, 0.88, '#A97B4F', '#77572F', '#CBA26B'], [168, 262, 0.6, '#A9718B', '#6E4258', '#D3A7BC'], [392, 330, 0.72, '#A97B4F', '#77572F', '#CBA26B'], [64, 428, 0.66, '#A97B4F', '#77572F', '#CBA26B'], [258, 452, 0.82, '#A9718B', '#6E4258', '#D3A7BC'], [486, 468, 0.55, '#A97B4F', '#77572F', '#CBA26B']];
  for (const [x, y, s, c, d, li] of blooms) {
    mid += L.bloom(r, x, y, s, c, d, li, L.R(r, -25, 25));
    mid += L.leaf(r, x + 30 * s, y + 24 * s, s, 42, 14, '#4E6252', '#75886F', L.R(r, 15, 55));
    mid += L.leaf(r, x - 32 * s, y + 18 * s, s, 38, 12, '#435646', '#6B7F66', L.R(r, -55, -15));
  }
  // fern in TWO variants at different positions/orientations
  mid += fern2(104, 356, 0.58, '#55684F', '#3E4F3C', -14);
  mid += fern2(428, 96, 0.46, '#4C604A', '#37493A', 38, -1);
  mid += L.sprig(r, 214, 158, 0.6, '#54624F', '#71836B', 16);
  mid += L.sprig(r, 330, 420, 0.5, '#54624F', '#71836B', -22);
  // tier 2: gold dots grouped in 2-3 against stems
  for (const [x, y] of [[196, 128], [352, 396], [92, 240], [452, 262], [286, 316]])
    dots += `<circle cx="${x}" cy="${y}" r="3.2" fill="#D9C08A"/><circle cx="${x + 11}" cy="${y + 6}" r="2.4" fill="#C9AB6C"/><circle cx="${x + 4}" cy="${y + 13}" r="2" fill="#D9C08A"/>`;
  save('wallpaper', L.doc(S, S, `<rect width="${S}" height="${S}" fill="#181119"/>` + L.wrapped(S, () => under + mid + dots), L.tileClip(S)));
}

/* ---------- Foliage rev: selected B + layered canopy ---------- */
{
  const r = L.rng(51);
  let back = '', front = '', mid = '';
  for (const [x, y, s, rot] of [[90, 260, 1.5, -14], [300, 170, 1.7, 10], [470, 330, 1.4, 26], [180, 500, 1.6, -4], [420, 40, 1.2, 34], [30, 40, 1.1, -28]])
    back += massLeaf(x, y, s, '#1C3524', rot);
  // eucalyptus drawn in the middle so fronds tuck over it; value dropped
  mid += L.sprig(r, 150, 330, 0.8, '#4A5D4C', '#67805F', 12);
  mid += L.sprig(r, 408, 300, 0.7, '#4A5D4C', '#67805F', -16);
  mid += L.sprig(r, 262, 210, 0.55, '#435646', '#5D7357', 24);
  // fronds: varied width (sx), tilt, scale; several overlapping neighbours
  const fronds = [[52, 210, 1.0, -20, 1.15], [150, 140, 0.85, 8, 0.8], [238, 235, 1.1, -6, 1.3], [330, 130, 0.9, 16, 0.9], [428, 215, 1.05, -26, 1.1], [492, 120, 0.75, 30, 0.75], [96, 452, 0.95, 10, 1.0], [216, 428, 1.05, -16, 1.2], [352, 452, 0.9, 4, 0.85], [468, 470, 1.0, -10, 1.05], [24, 500, 0.8, 22, 0.9], [300, 330, 0.7, 44, 0.8]];
  for (const [x, y, s, rot, sx] of fronds) front += fern2(x, y, s, '#4E7A54', '#33543A', rot, sx);
  // a few drooping diagonal fronds to break the vertical
  front += fern2(180, 90, 0.66, '#446C4B', '#2C4A33', 58, 1.1);
  front += fern2(398, 520, 0.6, '#446C4B', '#2C4A33', -52, 1.0);
  save('foliage', L.doc(S, S, `<rect width="${S}" height="${S}" fill="#12251A"/>` + L.wrapped(S, () => back + mid + front), L.tileClip(S)));
}

/* ---------- Rug rev: selected A repairs (tile) ---------- */
{
  let m = `<rect width="${S}" height="${S}" fill="#A44A28"/>`;
  const dia = (x, y, s, stroke, fill, sw) =>
    `<g transform="translate(${x},${y}) scale(${s})"><path d="M0,-52 L40,0 L0,52 L-40,0 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/><path d="M0,-30 L23,0 L0,30 L-23,0 Z" fill="none" stroke="${stroke}" stroke-width="${sw * 0.8}"/><circle r="6" fill="${stroke}"/></g>`;
  m += L.wrapped(S, () =>
    dia(128, 128, 1, '#DCC49A', 'none', 3.2) + dia(384, 384, 1, '#DCC49A', 'none', 3.2) +
    dia(384, 128, 0.62, '#EAD9B8', '#C97A44', 3) + dia(128, 384, 0.62, '#EAD9B8', '#C97A44', 3) +
    dia(0, 256, 0.5, '#DCC49A', 'none', 3) + dia(256, 0, 0.5, '#DCC49A', 'none', 3) +
    dia(256, 256, 0.5, '#DCC49A', 'none', 3) + dia(512, 256, 0.5, '#DCC49A', 'none', 3) + dia(256, 512, 0.5, '#DCC49A', 'none', 3));
  m += L.weave(S, S, 11, '#000000', '#FFFFFF', 0.07);
  save('rug-tile', L.doc(S, S, m, L.tileClip(S)));
}
console.log('rev1 part 1 done');
