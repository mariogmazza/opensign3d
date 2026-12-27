// Study generator: two distinct proposals per asset family (flat-graphic route).
import { writeFileSync } from 'node:fs';
import * as L from './lib.mjs';
const S = 512, OUT = new URL('../studies/', import.meta.url).pathname;
const save = (name, svg) => writeFileSync(OUT + name + '.svg', svg);

/* ---------- 1. Dark floral wallpaper ---------- */
// A: ordered damask cluster on a half-drop grid, deep green-charcoal ground.
{
  const r = L.rng(11);
  const cluster = (x, y, s) => {
    let g = `<g transform="translate(${x},${y}) scale(${s})">`;
    g += L.bloom(r, 0, -18, 1.15, '#C08552', '#8F5E36', '#E3B77E', 6);
    g += L.bloom(r, -64, 34, 0.72, '#A9718B', '#6E4258', '#D3A7BC', -14);
    g += L.bloom(r, 64, 34, 0.72, '#B98A5E', '#7D5A38', '#E0BE8F', 18);
    g += L.sprig(r, -96, 66, 0.62, '#5E7263', '#7E947F', -24);
    g += L.sprig(r, 96, 66, 0.62, '#5E7263', '#7E947F', 24);
    g += L.leaf(r, -40, 62, 1, 44, 15, '#54685A', '#82977F', -38);
    g += L.leaf(r, 40, 62, 1, 44, 15, '#54685A', '#82977F', 38);
    for (const [bx, by] of [[-88, -52], [88, -52], [0, 74]])
      g += `<circle cx="${bx}" cy="${by}" r="5" fill="#D9B36A"/><circle cx="${bx + 13}" cy="${by + 7}" r="3.6" fill="#C79F52"/>`;
    return g + '</g>';
  };
  let body = `<rect width="${S}" height="${S}" fill="#1C2620"/>`;
  body += L.wrapped(S, () => cluster(128, 150, 0.92) + cluster(384, 406, 0.92));
  body += L.wrapped(S, () => L.sprig(L.rng(5), 384, 128, 0.4, '#4A5D50', '#667C68', 12) + L.sprig(L.rng(6), 128, 384, 0.4, '#4A5D50', '#667C68', -10));
  save('wallpaper-A', L.doc(S, S, body, L.tileClip(S)));
}
// B: scattered night botanicals, near-black plum ground, varied scales.
{
  const r = L.rng(23);
  let motifs = '';
  const spots = [[70, 90, 1.05, '#B98A5E'], [300, 60, 0.8, '#A9718B'], [450, 170, 1.2, '#C08552'], [160, 260, 0.85, '#A9718B'], [380, 330, 0.95, '#B98A5E'], [60, 420, 0.9, '#C08552'], [250, 460, 1.1, '#A9718B'], [480, 470, 0.7, '#B98A5E']];
  for (const [x, y, s, c] of spots) {
    const dark = c === '#A9718B' ? '#6E4258' : '#7D5A38';
    const light = c === '#A9718B' ? '#D3A7BC' : '#E3B77E';
    motifs += L.bloom(r, x, y, s, c, dark, light, L.R(r, -25, 25));
    motifs += L.leaf(r, x + 34 * s, y + 26 * s, s, 46, 15, '#4E6252', '#75886F', L.R(r, 15, 55));
    motifs += L.leaf(r, x - 36 * s, y + 20 * s, s, 40, 13, '#435646', '#6B7F66', L.R(r, -55, -15));
  }
  motifs += L.sprig(r, 210, 150, 0.66, '#54624F', '#71836B', 16);
  motifs += L.sprig(r, 430, 420, 0.55, '#54624F', '#71836B', -20);
  motifs += L.fern(r, 96, 330, 0.6, '#55684F', '#3E4F3C', -12);
  for (let i = 0; i < 26; i++)
    motifs += `<circle cx="${L.R(r, 8, 504)}" cy="${L.R(r, 8, 504)}" r="${L.R(r, 2, 3.6)}" fill="#D9C08A" opacity="0.8"/>`;
  save('wallpaper-B', L.doc(S, S, `<rect width="${S}" height="${S}" fill="#181119"/>` + L.wrapped(S, () => motifs), L.tileClip(S)));
}

/* ---------- 2. Foliage / greenery wall ---------- */
// A: dense tropical - monstera + palm, deep green, layered overlap.
{
  const r = L.rng(31);
  let m = '';
  m += L.palm(r, 40, 130, 1.15, '#2E5D3A', '#1E4028', -14) + L.palm(r, 470, 90, 1.05, '#2E5D3A', '#1E4028', 168, -1);
  m += L.monstera(r, 140, 210, 1.05, '#2A5233', '#17301D', -12);
  m += L.monstera(r, 380, 260, 1.2, '#33603B', '#1B3520', 14);
  m += L.monstera(r, 250, 440, 0.95, '#2A5233', '#17301D', 4);
  m += L.monstera(r, 480, 470, 0.9, '#2E5D3A', '#1E4028', -20);
  m += L.monstera(r, 60, 480, 0.85, '#33603B', '#1B3520', 18);
  m += L.palm(r, 210, 330, 0.9, '#3A6B44', '#22452C', 22) + L.palm(r, 330, 120, 0.85, '#3A6B44', '#22452C', 196, -1);
  m += L.monstera(r, 300, 90, 0.8, '#3F7350', '#22452C', -6);
  save('foliage-A', L.doc(S, S, `<rect width="${S}" height="${S}" fill="#10231A"/>` + L.wrapped(S, () => m), L.tileClip(S)));
}
// B: trailing fern + eucalyptus, airier, sage tones over deep ground.
{
  const r = L.rng(47);
  let m = '';
  const ferns = [[60, 190, 1.0, -16], [210, 120, 0.85, 10], [360, 210, 1.05, -6], [480, 130, 0.8, 18], [130, 420, 0.95, 6], [300, 400, 1.0, -14], [450, 430, 0.9, 12], [40, 60, 0.7, -24]];
  for (const [x, y, s, rot] of ferns) m += L.fern(r, x, y, s, '#4E7A54', '#33543A', rot);
  const sprigs = [[150, 300, 0.8, 14], [400, 320, 0.72, -18], [250, 230, 0.6, 26], [490, 260, 0.66, -8], [80, 500, 0.7, 4]];
  for (const [x, y, s, rot] of sprigs) m += L.sprig(r, x, y, s, '#5F7263', '#87A186', rot);
  save('foliage-B', L.doc(S, S, `<rect width="${S}" height="${S}" fill="#16281D"/>` + L.wrapped(S, () => m), L.tileClip(S)));
}

/* ---------- 3. Woven rug (seamless all-over) ---------- */
// A: terracotta diamond lattice with small motifs + weave grain.
{
  const r = L.rng(53);
  let m = `<rect width="${S}" height="${S}" fill="#A44A28"/>`;
  const dia = (x, y, s, stroke, fill) =>
    `<g transform="translate(${x},${y}) scale(${s})"><path d="M0,-52 L40,0 L0,52 L-40,0 Z" fill="${fill}" stroke="${stroke}" stroke-width="5"/><path d="M0,-30 L23,0 L0,30 L-23,0 Z" fill="none" stroke="${stroke}" stroke-width="3.4"/><circle r="6.5" fill="${stroke}"/></g>`;
  m += L.wrapped(S, () =>
    dia(128, 128, 1, '#EAD9B8', 'none') + dia(384, 384, 1, '#EAD9B8', 'none') +
    dia(384, 128, 0.62, '#7E3418', '#C97A44') + dia(128, 384, 0.62, '#7E3418', '#C97A44') +
    dia(0, 256, 0.5, '#EAD9B8', 'none') + dia(256, 0, 0.5, '#EAD9B8', 'none') +
    dia(256, 256, 0.5, '#EAD9B8', 'none') + dia(512, 256, 0.5, '#EAD9B8', 'none') + dia(256, 512, 0.5, '#EAD9B8', 'none'));
  m += L.weave(S, S, 8, '#000000', '#FFFFFF', 0.07);
  save('rug-A', L.doc(S, S, m, L.tileClip(S)));
}
// B: sage flatweave bands with a diamond row, woven grain.
{
  let m = '';
  const bands = [[0, 64, '#7C8B6F'], [64, 22, '#E7DCC2'], [86, 10, '#B4552F'], [96, 120, '#66755C'], [216, 18, '#E7DCC2'], [234, 44, '#7C8B6F'], [278, 120, '#5B6B52'], [398, 18, '#E7DCC2'], [416, 10, '#B4552F'], [426, 86, '#7C8B6F']];
  for (const [y, h, c] of bands) m += `<rect y="${y}" width="${S}" height="${h}" fill="${c}"/>`;
  let diaRow = '';
  for (let i = 0; i < 4; i++) {
    const x = 64 + i * 128;
    diaRow += `<g transform="translate(${x},156)"><path d="M0,-34 L27,0 L0,34 L-27,0 Z" fill="#E7DCC2"/><path d="M0,-19 L15,0 L0,19 L-15,0 Z" fill="#B4552F"/></g>`;
    diaRow += `<g transform="translate(${x},338)"><path d="M0,-34 L27,0 L0,34 L-27,0 Z" fill="#E7DCC2"/><path d="M0,-19 L15,0 L0,19 L-15,0 Z" fill="#66755C"/></g>`;
  }
  m += diaRow + L.weave(S, S, 8, '#000000', '#FFFFFF', 0.08);
  save('rug-B', L.doc(S, S, m, L.tileClip(S)));
}
