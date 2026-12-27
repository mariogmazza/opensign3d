// Studies part 2: framed print sets + bakery window pieces.
import { writeFileSync } from 'node:fs';
import * as L from './lib.mjs';
const OUT = new URL('../studies/', import.meta.url).pathname;
const save = (name, svg) => writeFileSync(OUT + name + '.svg', svg);
const PW = 384, PH = 512;

/* ---------- 4. Framed print sets (4 prints each, 384x512) ---------- */
// A: botanical studies on warm cream paper - ink line + soft wash shapes.
{
  const r = L.rng(67);
  const paper = `<rect width="${PW}" height="${PH}" fill="#F4ECDA"/>`;
  const cap = (t) => `<text x="192" y="478" text-anchor="middle" font-family="Noto Serif" font-size="17" letter-spacing="3" fill="#5A5142">${t}</text>`;
  // A1 leaf sprig
  save('prints-A1', L.doc(PW, PH, paper +
    `<g transform="translate(192,400)">${L.sprig(r, 0, 0, 1.55, '#44543F', '#7E947F', 3)}</g>` +
    `<path d="M60,404 L324,404" stroke="#B9A87F" stroke-width="1.6"/>` + cap('EUCALYPTUS')));
  // A2 flower head
  save('prints-A2', L.doc(PW, PH, paper +
    L.bloom(r, 192, 205, 2.5, '#C08552', '#8F5E36', '#E3B77E', 8) +
    L.leaf(r, 150, 330, 1.2, 58, 19, '#7E947F', '#A9BFA4', -30) +
    L.leaf(r, 234, 330, 1.2, 58, 19, '#7E947F', '#A9BFA4', 30) +
    `<path d="M192,268 C 188,310 196,340 192,368" fill="none" stroke="#44543F" stroke-width="4"/>` +
    `<path d="M60,404 L324,404" stroke="#B9A87F" stroke-width="1.6"/>` + cap('PEONY')));
  // A3 citrus branch: circles + leaves
  let cit = '';
  cit += `<path d="M110,380 C 150,300 210,220 268,120" fill="none" stroke="#6B4A2C" stroke-width="6" stroke-linecap="round"/>`;
  for (const [x, y, rr] of [[238, 190, 40], [168, 268, 34], [272, 286, 30]])
    cit += `<circle cx="${x}" cy="${y}" r="${rr}" fill="#DFA53F"/><circle cx="${x - rr * 0.3}" cy="${y - rr * 0.32}" r="${rr * 0.34}" fill="#EFC26A"/>`;
  for (const [x, y, rot] of [[140, 190, -52], [250, 120, 24], [300, 220, 58], [120, 300, -70], [215, 330, 130]])
    cit += L.leaf(r, x, y, 1.05, 56, 19, '#5E7263', '#8AA184', rot);
  save('prints-A3', L.doc(PW, PH, paper + cit +
    `<path d="M60,404 L324,404" stroke="#B9A87F" stroke-width="1.6"/>` + cap('CITRUS')));
  // A4 fern
  save('prints-A4', L.doc(PW, PH, paper +
    `<g transform="translate(150,430)">${L.fern(r, 0, 0, 1.5, '#5E7263', '#44543F', -7)}</g>` +
    `<g transform="translate(238,436)">${L.fern(r, 0, 0, 1.28, '#7E947F', '#55684F', 9)}</g>` +
    `<path d="M60,404 L324,404" stroke="#B9A87F" stroke-width="1.6"/>` + cap('FERN')));
}
// B: warm abstract arches - cut-shape compositions, terracotta/sage/blush.
{
  const sets = [
    ['#E9DFCB', '#C96F4A', '#7C8B6F', '#E4B04A'],
    ['#EFE6D2', '#7C8B6F', '#C96F4A', '#44543F'],
    ['#E9DFCB', '#D9A441', '#A9718B', '#7C8B6F'],
    ['#EFE6D2', '#44543F', '#D9A441', '#C96F4A'],
  ];
  sets.forEach(([bg, a, b, c], i) => {
    let g = `<rect width="${PW}" height="${PH}" fill="${bg}"/>`;
    g += `<path d="M92,430 L92,210 A100,100 0 0,1 292,210 L292,430 Z" fill="${a}"/>`;
    g += `<circle cx="192" cy="176" r="52" fill="${c}"/>`;
    g += `<path d="M40,430 L344,430 L344,386 L40,386 Z" fill="${b}"/>`;
    if (i % 2) g += `<path d="M292,430 L292,262 A62,62 0 0,1 354,200 L354,430 Z" fill="${b}" opacity="0.75"/>`;
    else g += `<circle cx="86" cy="330" r="30" fill="${b}"/>`;
    save('prints-B' + (i + 1), L.doc(PW, PH, g));
  });
}

/* ---------- 5. Bakery window pieces (512x640) ---------- */
const BW = 512, BH = 640;
// A: chalkboard menu - dark board, cream lettering, croissant drawing.
{
  let g = `<rect width="${BW}" height="${BH}" fill="#26241F"/>`;
  g += `<rect x="20" y="20" width="${BW - 40}" height="${BH - 40}" fill="none" stroke="#8A7A5C" stroke-width="2.5"/>`;
  g += `<text x="256" y="96" text-anchor="middle" font-family="Great Vibes" font-size="64" fill="#F2E4C4">Fresh Daily</text>`;
  g += `<path d="M116,122 L396,122" stroke="#B4552F" stroke-width="3"/>`;
  const items = [['Butter Croissant', '4.50'], ['Sourdough Loaf', '6.00'], ['Baguette', '3.75'], ['Cinnamon Roll', '4.25'], ['Almond Danish', '4.75'], ['Coffee of the Day', '3.50']];
  items.forEach(([n, p], i) => {
    const y = 188 + i * 52;
    g += `<text x="84" y="${y}" font-family="Noto Serif" font-size="27" fill="#EFE6D0">${n}</text>`;
    g += `<text x="428" y="${y}" text-anchor="end" font-family="Noto Serif" font-size="27" fill="#E8C87E">${p}</text>`;
    g += `<path d="M84,${y + 14} L428,${y + 14}" stroke="#5A5344" stroke-width="1.4" stroke-dasharray="2 6"/>`;
  });
  g += L.croissant(256, 556, 1.15, -4);
  save('bakery-A', L.doc(BW, BH, g));
}
// B: cream poster - big serif headline, croissant hero, awning-red accents.
{
  let g = `<rect width="${BW}" height="${BH}" fill="#F6EDD8"/>`;
  g += `<rect width="${BW}" height="26" fill="#B33A26"/><rect y="${BH - 26}" width="${BW}" height="26" fill="#B33A26"/>`;
  g += `<text x="256" y="92" text-anchor="middle" font-family="Noto Serif" font-size="25" letter-spacing="7" fill="#8A5A2B">EST. MORNING · EVERY MORNING</text>`;
  g += `<text x="256" y="168" text-anchor="middle" font-family="Noto Serif" font-weight="bold" font-size="62" fill="#33302A">FRESH FROM</text>`;
  g += `<text x="256" y="238" text-anchor="middle" font-family="Noto Serif" font-weight="bold" font-size="62" fill="#33302A">THE OVEN</text>`;
  g += L.croissant(256, 372, 2.5, -3);
  g += `<path d="M96,486 L416,486" stroke="#B33A26" stroke-width="3.4"/>`;
  g += `<text x="256" y="540" text-anchor="middle" font-family="Great Vibes" font-size="54" fill="#B33A26">baked at sunrise</text>`;
  g += `<text x="256" y="586" text-anchor="middle" font-family="Noto Serif" font-size="20" letter-spacing="4" fill="#8A5A2B">CROISSANTS · SOURDOUGH · BAGUETTES</text>`;
  save('bakery-B', L.doc(BW, BH, g));
}
console.log('studies part 2 written');
