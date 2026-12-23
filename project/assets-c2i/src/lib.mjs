// Shared native-SVG drawing helpers for the Wave 10 texture assets.
// Seeded RNG so every render is reproducible; wrap-draw for seamless tiles.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export const R = (r, a, b) => a + r() * (b - a);
export const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

export function doc(w, h, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
}
// Draw fn(x,y) at all 9 wrap offsets so motifs crossing an edge tile seamlessly.
export function wrapped(size, fn) {
  let out = '';
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size])
    out += `<g transform="translate(${dx},${dy})">${fn()}</g>`;
  return `<g clip-path="url(#tileclip)">${out}</g>`;
}
export const tileClip = (s) =>
  `<clipPath id="tileclip"><rect width="${s}" height="${s}"/></clipPath>`;

// A petal: pointed-oval path centred at origin, pointing up, length L, width W.
export function petal(L, W, fill, extra = '') {
  return `<path d="M0,0 C ${W * 0.55},${-L * 0.3} ${W * 0.42},${-L * 0.8} 0,${-L} C ${-W * 0.42},${-L * 0.8} ${-W * 0.55},${-L * 0.3} 0,0 Z" fill="${fill}" ${extra}/>`;
}
// Layered open rose/peony: rings of petals around a centre, shade half darker.
export function bloom(r, x, y, s, cMain, cDark, cLight, rot = 0) {
  let g = `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">`;
  const ring = (n, L, W, fill, off) => {
    let p = '';
    for (let i = 0; i < n; i++)
      p += `<g transform="rotate(${(360 / n) * i + off})">${petal(L, W, fill)}</g>`;
    return p;
  };
  g += ring(7, 46, 30, cDark, 8);
  g += ring(6, 36, 26, cMain, 30);
  g += ring(5, 24, 19, cLight, 12);
  // inner cup: arcs suggesting the spiral heart
  g += `<circle r="9.5" fill="${cDark}"/><path d="M-7,-2 A7.5,7.5 0 1,1 6,4 A5,5 0 1,0 -2,-5" fill="none" stroke="${cLight}" stroke-width="2.4" stroke-linecap="round"/>`;
  return g + '</g>';
}
// A simple leaf with centre vein, pointing up from origin.
export function leaf(r, x, y, s, len, wid, fill, vein, rot) {
  const bend = R(r, -14, 14);
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">
    <path d="M0,0 C ${wid + bend},${-len * 0.35} ${wid * 0.6},${-len * 0.85} 0,${-len} C ${-wid * 0.6},${-len * 0.85} ${-wid - bend},${-len * 0.35} 0,0 Z" fill="${fill}"/>
    <path d="M0,-4 C ${bend * 0.4},${-len * 0.4} ${bend * 0.5},${-len * 0.7} 0,${-len + 5}" fill="none" stroke="${vein}" stroke-width="2.2" opacity="0.65"/></g>`;
}
// Eucalyptus-style sprig: stem with paired round leaves.
export function sprig(r, x, y, s, stem, leafFill, rot) {
  let g = `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">`;
  g += `<path d="M0,0 C 6,-60 -6,-120 2,-176" fill="none" stroke="${stem}" stroke-width="3.4"/>`;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), cy = -18 - t * 150, rad = 15 - t * 6.5;
    const sway = Math.sin(t * 5) * 7;
    g += `<circle cx="${-rad - 3 + sway}" cy="${cy}" r="${rad}" fill="${leafFill}"/>`;
    g += `<circle cx="${rad + 3 + sway}" cy="${cy - 9}" r="${rad * 0.92}" fill="${leafFill}"/>`;
  }
  g += `<circle cx="2" cy="-182" r="8" fill="${leafFill}"/></g>`;
  return g;
}
// Fern frond: stem with tapering leaflets.
export function fern(r, x, y, s, main, dark, rot) {
  let g = `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">`;
  const H = 210;
  g += `<path d="M0,0 C 10,${-H * 0.4} -8,${-H * 0.75} 0,${-H}" fill="none" stroke="${dark}" stroke-width="3.6"/>`;
  for (let i = 0; i < 15; i++) {
    const t = i / 14, cy = -14 - t * (H - 26), ll = 58 * (1 - t * 0.78);
    g += `<path d="M0,${cy} q ${-ll * 0.55},${-ll * 0.28} ${-ll},${-ll * 0.16}" fill="none" stroke="${main}" stroke-width="5.2" stroke-linecap="round"/>`;
    g += `<path d="M0,${cy - 5} q ${ll * 0.55},${-ll * 0.28} ${ll},${-ll * 0.16}" fill="none" stroke="${main}" stroke-width="5.2" stroke-linecap="round"/>`;
  }
  return g + '</g>';
}
// Monstera-ish leaf: broad heart leaf with notch cuts (drawn as ground-colour wedges by caller via mask is overkill; use slits as darker lines + edge notches).
export function monstera(r, x, y, s, fill, dark, rot) {
  let g = `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">`;
  g += `<path d="M0,0 C 52,-18 74,-66 66,-118 C 59,-162 28,-186 0,-190 C -28,-186 -59,-162 -66,-118 C -74,-66 -52,-18 0,0 Z" fill="${fill}"/>`;
  // slits from the edge toward the vein
  for (const [sy, len, ang] of [[-52, 40, -32], [-88, 48, -24], [-124, 44, -18], [-52, 40, 32], [-88, 48, 24], [-124, 44, 18]]) {
    const sx = ang < 0 ? -34 : 34;
    g += `<path d="M${sx},${sy} L${sx - Math.sin(ang * Math.PI / 180) * -len * 0.4},${sy + 12}" stroke="${dark}" stroke-width="5" stroke-linecap="round" opacity="0.55"/>`;
  }
  g += `<path d="M0,-8 L0,-182" stroke="${dark}" stroke-width="3.4" opacity="0.6"/></g>`;
  return g;
}
// Palm frond: arcing stem with many thin leaflets.
export function palm(r, x, y, s, main, dark, rot, flip = 1) {
  let g = `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s * flip},${s})">`;
  const L = 240;
  g += `<path d="M0,0 Q 90,-38 ${L},-96" fill="none" stroke="${dark}" stroke-width="4"/>`;
  for (let i = 0; i < 17; i++) {
    const t = i / 16, px = 14 + t * (L - 30), py = -6 - Math.sin(t * 1.25) * 74, ll = 74 * (1 - t * 0.45);
    g += `<path d="M${px},${py} q ${ll * 0.3},${ll * 0.62} ${ll * 0.12},${ll}" fill="none" stroke="${main}" stroke-width="4.6" stroke-linecap="round"/>`;
  }
  return g + '</g>';
}
// Croissant: overlapping crescent segments.
export function croissant(x, y, s, rot, body = '#D99A4E', shade = '#B97A34', light = '#EFC07C') {
  let g = `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">`;
  const seg = (cx, cy, w, h, fill) =>
    `<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}" fill="${fill}"/>`;
  g += seg(-52, 6, 20, 13, shade) + seg(52, 6, 20, 13, shade);
  g += seg(-34, -2, 24, 17, body) + seg(34, -2, 24, 17, body);
  g += seg(-15, -8, 25, 20, body) + seg(15, -8, 25, 20, body);
  g += seg(0, -11, 26, 22, light);
  g += `<path d="M-58,10 Q0,26 58,10" fill="none" stroke="${shade}" stroke-width="3" opacity="0.7"/>`;
  return g + '</g>';
}
// Woven micro-texture overlay: alternating warp/weft dashes at low opacity.
export function weave(w, h, step, colA, colB, op = 0.10) {
  let g = `<g opacity="${op}">`;
  for (let y = 0, row = 0; y < h; y += step, row++)
    for (let x = row % 2 ? step / 2 : 0; x < w; x += step)
      g += `<rect x="${x}" y="${y}" width="${step / 2}" height="${step / 2}" fill="${(row + x / step) % 2 ? colA : colB}"/>`;
  return g + '</g>';
}
