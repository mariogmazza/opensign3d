import opentype from 'opentype.js';

/**
 * text-layout (TECH-PLAN §2, module 1) — framework-free, no DOM.
 * Turns project text + a parsed font into glyph outline contours in
 * millimetres, y-up, with the whole block normalised so its bounding box
 * starts at (0, 0). Contours keep counters (the hole in an "O") as their
 * own rings; consumers use the even-odd rule to interpret them.
 */

export type Point = [number, number];
export interface Ring {
  points: Point[];
}

export interface GlyphLayout {
  char: string;
  /** This glyph's rings (outer + counters), mm, y-up, sign space. */
  rings: Ring[];
  minX: number;
  minY: number;
  widthMm: number;
  heightMm: number;
  /** Solid area (outers minus counters), mm². */
  areaMm2: number;
}

export interface TextLayoutResult {
  /** All outline rings (outers and counters) in mm, y-up. */
  rings: Ring[];
  /** Per-glyph outlines — the splitting planner works one letter at a time
      (ENG §2.1 scope note: splitting is per letter). */
  glyphs: GlyphLayout[];
  widthMm: number;
  heightMm: number;
  /** Number of glyphs laid out (spaces excluded). */
  glyphCount: number;
  /** Height of one line in mm (the requested letter height). */
  lineHeightMm: number;
}

export function parseFont(buffer: ArrayBuffer): opentype.Font {
  return opentype.parse(buffer);
}

interface RawRing {
  pts: Point[];
}

// Target maximum physical deviation from the original font curve (mm).
// Keep a subdivision cap for pathological imported fonts.
const CURVE_TOLERANCE_MM = 0.04;
const MAX_CURVE_DEPTH = 9;

function midpoint(a: Point, b: Point): Point {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Distance to a finite chord: using a segment (not an infinite line)
 * also detects collinear controls that overshoot the endpoints. */
function chordDistance(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0
    ? 0
    : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** Adaptive de Casteljau subdivision, with immutable control points.
 * Every Bézier lies in its control polygon, so once the intermediate
 * controls are close to the chord the whole curve is too. */
function flattenCurve(points: Point[], tolerance: number, emit: (x: number, y: number) => void, depth = 0): void {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (depth >= MAX_CURVE_DEPTH || points.slice(1, -1).every(p => chordDistance(p, first, last) <= tolerance)) {
    emit(...last);
    return;
  }
  const left = [first];
  const right = [last];
  let row = points;
  while (row.length > 1) {
    row = row.slice(1).map((p, i) => midpoint(row[i]!, p));
    left.push(row[0]!);
    right.push(row[row.length - 1]!);
  }
  flattenCurve(left, tolerance, emit, depth + 1);
  flattenCurve(right.reverse(), tolerance, emit, depth + 1);
}

/** Flatten one opentype path (in its own units, y-down) into rings. */
function flattenCommands(commands: opentype.PathCommand[], tolerance: number): RawRing[] {
  const rings: RawRing[] = [];
  let current: RawRing | null = null;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const push = (x: number, y: number) => {
    if (!current) {
      current = { pts: [] };
      rings.push(current);
    }
    current.pts.push([x, y]);
    cx = x;
    cy = y;
  };

  for (const cmd of commands) {
    switch (cmd.type) {
      case 'M':
        current = { pts: [[cmd.x, cmd.y]] };
        rings.push(current);
        cx = sx = cmd.x;
        cy = sy = cmd.y;
        break;
      case 'L':
        push(cmd.x, cmd.y);
        break;
      case 'C':
        flattenCurve([[cx, cy], [cmd.x1, cmd.y1], [cmd.x2, cmd.y2], [cmd.x, cmd.y]], tolerance, push);
        break;
      case 'Q':
        flattenCurve([[cx, cy], [cmd.x1, cmd.y1], [cmd.x, cmd.y]], tolerance, push);
        break;
      case 'Z':
        if (current && current.pts.length > 0) {
          const [fx, fy] = current.pts[0]!;
          const [lx, ly] = current.pts[current.pts.length - 1]!;
          if (Math.abs(fx - lx) > 1e-9 || Math.abs(fy - ly) > 1e-9) {
            current.pts.push([sx, sy]);
          }
        }
        cx = sx;
        cy = sy;
        break;
      default:
        break;
    }
  }
  return rings.filter((r) => r.pts.length >= 3);
}

/**
 * Lay out `text` so one line is `letterHeightMm` tall (bounding-box height
 * of a line). Multi-line text (\n) stacks lines at 1.15× line height.
 */
export function layoutText(
  font: opentype.Font,
  text: string,
  letterHeightMm: number,
): TextLayoutResult {
  const lines = (text.length > 0 ? text : ' ').split('\n');
  const FONT_SIZE = 1000; // opentype units for the raw path pass

  // First pass: measure one line's raw height so the scale is uniform.
  const probeText = lines.find((l) => l.trim().length > 0) ?? ' ';
  const probe = font.getPath(probeText, 0, 0, FONT_SIZE);
  const pb = probe.getBoundingBox();
  const rawLineHeight = Math.max(1, pb.y2 - pb.y1);
  const scale = letterHeightMm / rawLineHeight;

  const allRings: Ring[] = [];
  const glyphs: GlyphLayout[] = [];
  let glyphCount = 0;
  let maxWidth = 0;

  lines.forEach((line, lineIndex) => {
    if (line.length === 0) return;
    const path = font.getPath(line, 0, 0, FONT_SIZE);
    const bb = path.getBoundingBox();
    maxWidth = Math.max(maxWidth, (bb.x2 - bb.x1) * scale);
    // y-down raw → y-up mm; lines stack downward in raw space, which is
    // upward-negative after the flip, so offset each line by its index.
    const yOffsetRaw = lineIndex * rawLineHeight * 1.15;
    const toMm = ([x, y]: Point): Point => [
      (x - pb.x1) * scale,
      (pb.y2 - (y + yOffsetRaw)) * scale,
    ];

    // Per-glyph pass (pen advance + kerning, same scale as the line pass)
    // so the splitting planner can work one letter at a time.
    const glyphObjs = font.stringToGlyphs(line);
    let penX = 0;
    glyphObjs.forEach((glyph, gi) => {
      if (gi > 0) {
        penX += font.getKerningValue(glyphObjs[gi - 1]!, glyph) * (FONT_SIZE / font.unitsPerEm);
      }
      const advance = (glyph.advanceWidth ?? 0) * (FONT_SIZE / font.unitsPerEm);
      if (glyph.name !== 'space') {
        glyphCount += 1;
        const gPath = glyph.getPath(penX, 0, FONT_SIZE);
        const rings: Ring[] = flattenCommands(gPath.commands, CURVE_TOLERANCE_MM / Math.abs(scale)).map((raw) => ({
          points: raw.pts.map(toMm),
        }));
        if (rings.length > 0) {
          glyphs.push({
            char: line[gi] ?? glyph.name ?? '?',
            rings,
            minX: 0,
            minY: 0,
            widthMm: 0,
            heightMm: 0,
            areaMm2: 0,
          });
          for (const r of rings) allRings.push(r);
        }
      }
      penX += advance;
    });
  });

  if (allRings.length === 0) {
    return { rings: [], glyphs: [], widthMm: 0, heightMm: 0, glyphCount: 0, lineHeightMm: letterHeightMm };
  }

  // Normalise: shift so min = (0,0); measure the true block size.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of allRings) {
    for (const [x, y] of ring.points) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  for (const ring of allRings) {
    ring.points = ring.points.map(([x, y]) => [x - minX, y - minY] as Point);
  }
  for (const g of glyphs) {
    let gx0 = Infinity;
    let gy0 = Infinity;
    let gx1 = -Infinity;
    let gy1 = -Infinity;
    for (const ring of g.rings) {
      for (const [x, y] of ring.points) {
        gx0 = Math.min(gx0, x);
        gy0 = Math.min(gy0, y);
        gx1 = Math.max(gx1, x);
        gy1 = Math.max(gy1, y);
      }
    }
    g.minX = gx0;
    g.minY = gy0;
    g.widthMm = gx1 - gx0;
    g.heightMm = gy1 - gy0;
    g.areaMm2 = ringsArea(g.rings);
  }
  return {
    rings: allRings,
    glyphs,
    widthMm: maxX - minX,
    heightMm: maxY - minY,
    glyphCount,
    lineHeightMm: letterHeightMm,
  };
}

/** Signed shoelace area of one ring (sign follows winding). */
export function ringArea(ring: Ring): number {
  let a = 0;
  const pts = ring.points;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function pointInRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  const pts = ring.points;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Nesting depth of a ring: how many other rings contain its first point. */
export function ringDepth(ring: Ring, all: Ring[]): number {
  const [fx, fy] = ring.points[0]!;
  let depth = 0;
  for (const other of all) {
    if (other !== ring && pointInRing(fx, fy, other)) depth += 1;
  }
  return depth;
}

/**
 * Solid area of a ring set under the even-odd rule: outers add, counters
 * subtract, islands inside counters add again.
 */
export function ringsArea(rings: Ring[]): number {
  let total = 0;
  for (const ring of rings) {
    const sign = ringDepth(ring, rings) % 2 === 0 ? 1 : -1;
    total += sign * Math.abs(ringArea(ring));
  }
  return Math.max(0, total);
}

/** Build an SVG path string (y-down for screen) from layout rings. */
export function ringsToSvgPath(rings: Ring[], heightMm: number): string {
  let d = '';
  for (const ring of rings) {
    ring.points.forEach(([x, y], i) => {
      const sy = heightMm - y; // layout is y-up; SVG is y-down
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${sy.toFixed(2)}`;
    });
    d += 'Z';
  }
  return d;
}
