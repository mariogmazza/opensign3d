// Where the LEDs go in a 3D printed letter.
// Plain data and small helpers (no DOM, no three.js), shared by the
// geometry builder, the editor, the Simple shell and the tests.
//
// Sources for the numbers in the notes:
// - Halo gap: common sign-shop standoffs are 12-38 mm; a bigger gap gives a
//   wider, softer halo (Jixta sign support article on halo stand-off).
// - Strokes: sign shops ask for strokes of 38 mm or more on full-size
//   channel letters; reflective inside paint evens out hot spots
//   (Sign Media Canada, "LEDs: the challenges of illuminating channel letters").
// - Printed channels: walls about 1.2 mm (3 lines) to start, 4+ lines to
//   block light, 2 lines to let light through, 1-2 layer diffuser, PETG for
//   heat (All3DP, 3D printed neon sign guide).
// - LED neon flex commonly comes 6 x 12 mm (6 mm wide, 12 mm tall).

export const LIGHTING_MODES = ['front', 'halo', 'sides', 'all', 'neon', 'none'];
export const DEFAULT_LIGHTING = 'front';

// glow: parts that let light through (drawn glowing in the preview).
// face: build the front cover. solid: fill the letter. wireHole: put a
// wire hole in the back plate. led: LED strip length per mm of letter
// outline (1 = one run around every outline). depth / wall: what the
// editor suggests when someone picks the option.
export const LIGHTING = {
  front: {
    name: 'Glowing front', short: 'LEDs inside, the front cover glows',
    glow: ['face'], face: true, solid: false, wireHole: true, led: 1, depth: 35, wall: 2.4,
    when: 'Bold, wide letters you want to read from far away or at night. The classic shop sign.',
    needs: ['Depth 30–50 mm, deeper gives a smoother glow', 'Front cover 1–2 mm in natural or white PETG/PLA', 'Walls 4 lines thick in a solid colour so light does not leak out the sides', 'Paint or print the inside white for a brighter, even glow'],
    built: 'Built: walls, back plate with a 6 mm wire hole, see-through front cover.'
  },
  halo: {
    name: 'Halo glow', short: 'Light shines on the wall behind',
    glow: [], face: true, solid: false, wireHole: true, led: 1, depth: 25, wall: 2.4,
    when: 'Logos and bold letters on a light, smooth wall. A calm, upmarket look that reads well by day too.',
    needs: ['Front and walls in a solid colour, no light comes through them', 'Stick the strip to the back of the front cover, LEDs facing the wall', 'Print the back plate in clear PETG, or leave it off', 'Hang it 12–25 mm off the wall on spacers; a bigger gap gives a wider halo'],
    built: 'Built: solid front, walls and back plate (print it clear) with a wire hole. Wall spacers are not drawn yet.'
  },
  sides: {
    name: 'Glowing sides', short: 'The letter walls glow, the front stays solid',
    glow: ['shell'], face: true, solid: false, wireHole: true, led: 1, depth: 25, wall: 1.2,
    when: 'Desk and shelf signs, or letters people see from the side. Soft glow, solid colour front.',
    needs: ['Walls in natural or translucent filament, only 2–3 lines thick (1.2 mm)', 'Front cover in a solid colour', 'Lay the strip on the back plate'],
    built: 'Built: thin see-through walls, solid front cover, back plate with a wire hole.'
  },
  all: {
    name: 'Front and sides', short: 'The whole letter glows',
    glow: ['shell', 'face'], face: true, solid: false, wireHole: true, led: 1, depth: 30, wall: 1.2,
    when: 'Fun signs for a games room, bar or party where you want the most glow.',
    needs: ['Walls and front cover in natural or white filament', 'Walls 2–3 lines thick (1.2 mm) so they glow evenly', 'Brightest option, so a dimmer helps indoors'],
    built: 'Built: thin see-through walls and front cover, back plate with a wire hole.'
  },
  neon: {
    name: 'Neon-style strip', short: 'A neon LED strip sits inside the letter',
    glow: [], face: false, solid: false, wireHole: true, led: 0.5, depth: 15, wall: 2.4,
    when: 'Thin, script or handwritten words where a full channel is too narrow. Looks like a neon sign.',
    needs: ['LED neon flex, usually 6 mm wide and 12 mm tall', 'Channel 0.4 mm wider than the strip so it presses in (6.4 mm for a 6 mm strip)', 'Channel 12–15 mm deep, no front cover', 'Dark walls look best; PETG copes with the warmth'],
    built: 'Built: open-front letters with a shallow channel and a wire hole. The channel follows the letter outline, so it suits thin letters best.'
  },
  none: {
    name: 'No lights', short: 'Solid letters, no wiring',
    glow: [], face: false, solid: true, wireHole: false, led: 0, depth: 15, wall: 2.4,
    when: 'Name signs, house numbers, kids’ rooms and gifts. Cheapest and strongest.',
    needs: ['No LEDs or power supply', 'Print solid letters with 15–20% infill', 'Glue or screw the back plate to the letters'],
    built: 'Built: solid letters on a back plate, no front cover.'
  }
};

export const readLighting = v => (LIGHTING_MODES.includes(v) ? v : DEFAULT_LIGHTING);

function area(pts) {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; a += p.x * q.y - q.x * p.y; }
  return Math.abs(a) / 2;
}
function length(pts) {
  let l = 0;
  for (let i = 0, n = pts.length; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; l += Math.hypot(q.x - p.x, q.y - p.y); }
  return l;
}

// Typical stroke width of the letters, in mm: for a stroke of width w and
// length L the area is about w·L and the outline about 2·L, so w ≈ 2·area/outline.
export function strokeWidth(contours) {
  let a = 0, l = 0;
  for (const c of contours || []) {
    a += area(c.outer); l += length(c.outer);
    for (const h of c.holes || []) { a -= area(h); l += length(h); }
  }
  return l > 0 ? (2 * a) / l : 0;
}

// The room inside the letter for LEDs (between the walls).
export const innerWidth = (stroke, wall) => Math.max(0, stroke - 2 * wall);

export function suggestLighting(stroke, wall) {
  const inner = innerWidth(stroke, wall);
  if (inner >= 12) return 'front';
  if (inner >= 6.4) return 'neon';
  return 'none';
}

// Plain-words check of whether an LED strip fits this letter with this option.
// level: ok | tight | bad.
export function fitCheck(mode, stroke, wall) {
  const inner = innerWidth(stroke, wall), mm = Math.round(inner);
  const room = `About ${mm} mm of room inside your letters.`;
  if (mode === 'none') return { level: 'ok', text: 'Nothing to fit: no LEDs.' };
  if (mode === 'neon') {
    if (inner < 6.4) return { level: 'bad', text: `${room} A 6 mm neon strip needs 6.4 mm. Pick a bolder font, or make the letters bigger.` };
    if (inner > 12) return { level: 'tight', text: `${room} That is wider than a neon strip, so it will sit loose. Glowing front suits these letters better.` };
    return { level: 'ok', text: `${room} A ${inner >= 8.4 ? '8' : '6'} mm neon strip presses in.` };
  }
  if (mode === 'halo') {
    if (inner >= 9) return { level: 'ok', text: `${room} An 8 mm strip fits on the back of the front cover.` };
    if (inner >= 5) return { level: 'tight', text: `${room} Use a narrow 5 mm strip.` };
    return { level: 'bad', text: `${room} Too narrow for a strip. Make the letters bigger or pick a bolder font.` };
  }
  if (inner >= 12) return { level: 'ok', text: `${room} Lay an 8–10 mm strip flat on the back plate.` };
  if (inner >= 5) return { level: 'tight', text: `${room} Too narrow to lay the strip flat, so stick it to the inside wall on its edge.` };
  return { level: 'bad', text: `${room} Too narrow for a strip. Make the letters bigger, use a bolder font, or pick Neon-style strip.` };
}

// Filament colours that suit an option. Glowing parts go natural white;
// parts that must stay solid get the sign's main colour back.
const NATURAL = '#f5f7fa';
const isLight = hex => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.8; };
export function suggestColors(mode, colors) {
  const out = { ...colors };
  const accent = [colors.shell, colors.face].find(c => !isLight(c)) || '#2f6fed';
  const m = LIGHTING[readLighting(mode)];
  if (m.glow.includes('shell')) out.shell = NATURAL; else if (isLight(out.shell)) out.shell = accent;
  if (m.glow.includes('face')) out.face = NATURAL; else if (m.face && isLight(out.face)) out.face = accent;
  return out;
}
