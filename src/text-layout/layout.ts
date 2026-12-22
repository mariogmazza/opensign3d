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

export interface TextLayoutResult {
  /** All outline rings (outers and counters) in mm, y-up. */
  rings: Ring[];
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

/** Flatten one opentype path (in its own units, y-down) into rings. */
function flattenCommands(commands: opentype.PathCommand[]): RawRing[] {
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
      case 'C': {
        const steps = 14;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const mt = 1 - t;
          const x =
            mt * mt * mt * cx + 3 * mt * mt * t * cmd.x1 + 3 * mt * t * t * cmd.x2 + t * t * t * cmd.x;
          const y =
            mt * mt * mt * cy + 3 * mt * mt * t * cmd.y1 + 3 * mt * t * t * cmd.y2 + t * t * t * cmd.y;
          push(x, y);
        }
        break;
      }
      case 'Q': {
        const steps = 10;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const mt = 1 - t;
          const x = mt * mt * cx + 2 * mt * t * cmd.x1 + t * t * cmd.x;
          const y = mt * mt * cy + 2 * mt * t * cmd.y1 + t * t * cmd.y;
          push(x, y);
        }
        break;
      }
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
  let glyphCount = 0;
  let maxWidth = 0;

  lines.forEach((line, lineIndex) => {
    if (line.length === 0) return;
    const path = font.getPath(line, 0, 0, FONT_SIZE);
    glyphCount += font.stringToGlyphs(line).filter((g) => g.name !== 'space').length;
    const bb = path.getBoundingBox();
    maxWidth = Math.max(maxWidth, (bb.x2 - bb.x1) * scale);
    // y-down raw → y-up mm; lines stack downward in raw space, which is
    // upward-negative after the flip, so offset each line by its index.
    const yOffsetRaw = lineIndex * rawLineHeight * 1.15;
    for (const raw of flattenCommands(path.commands)) {
      const pts: Point[] = raw.pts.map(([x, y]) => [
        (x - pb.x1) * scale,
        (pb.y2 - (y + yOffsetRaw)) * scale, // flip y-down → y-up; later lines sit lower
      ]);
      allRings.push({ points: pts });
    }
  });

  if (allRings.length === 0) {
    return { rings: [], widthMm: 0, heightMm: 0, glyphCount: 0, lineHeightMm: letterHeightMm };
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
  return {
    rings: allRings,
    widthMm: maxX - minX,
    heightMm: maxY - minY,
    glyphCount,
    lineHeightMm: letterHeightMm,
  };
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
