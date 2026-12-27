/**
 * led/layout — the LED layout engine (TECH-PLAN §2 module 5, ENG §3.2).
 * Framework-free, no DOM.
 *
 * How it works, honestly: the v2 kernel currently extrudes SOLID letter
 * prisms (the hollow shell — walls, face ledge, counter walls — arrives
 * with the printability/kernel phase). The LED engine therefore never
 * touches the mesh. It works on the glyph's 2D interior, exactly as
 * ENG §3.2 prescribes: a clearance grid over the glyph outline (points
 * inside the solid, each with its exact distance-to-wall d), thinned to
 * the stroke centreline (the ridge of d). The strip is laid along that
 * centreline of the FUTURE channel: the channel's clear width at any
 * stroke is the stroke width minus two printed walls, so every fit
 * number here is computed against (stroke − 2·wall), not against the
 * solid. When the hollow shell lands, it is built to these same numbers.
 */
import type { GlyphLayout, Point, Ring } from '../text-layout/layout';
import { seamIntervals } from '../splitting/planner';
import {
  ledPitchMm,
  psuPlan,
  estimateDrop,
  injectionIntervalMm,
  type LedProduct,
  type PsuPlan,
  type DropEstimate,
} from './products';

export interface LedRun {
  /** Centreline length of this connected channel region, mm. */
  lengthMm: number;
  /** What actually gets fitted: length snapped DOWN to cut points. */
  fittedMm: number;
  /** Remainder that can't be used (reported, ENG §3.2.2). */
  offcutMm: number;
  /** True when the run is shorter than one cut interval. */
  shortRun: boolean;
  /** Modules only: how many modules this run takes. */
  moduleCount: number;
}

export interface GlyphSection {
  /** Scan height (sign space, mm) the section is taken at. */
  yMm: number;
  /** Solid intervals along that scan (sign space x, mm). */
  intervals: Array<[number, number]>;
  /** The widest interval — where the section drawing sits. */
  widest: [number, number];
  /** Centre of the widest interval (sign space x, mm). */
  centreX: number;
}

export interface GlyphLedLayout {
  glyphIndex: number;
  char: string;
  runs: LedRun[];
  totalLengthMm: number;
  fittedLengthMm: number;
  offcutMm: number;
  watts: number;
  moduleCount: number;
  /** Narrowest sustained stroke along the path (25th pct of 2·d), mm. */
  narrowestStrokeMm: number;
  /** Clear inside width at that stroke: stroke − 2·wall, mm. */
  minClearWidthMm: number;
  /** Clear width at the roomiest point (where the wire hole goes), mm. */
  maxClearWidthMm: number;
  /** Letter interior bounding box: glyph bbox minus two walls, mm.
   *  The PSU physical-fit witness (EL-05). */
  innerWidthMm: number;
  innerHeightMm: number;
  /** Wire-hole plan (ENG §3.5): centre + diameter, or null when no
   *  point in the letter can take a hole (EL-06). */
  wireHole: { x: number; y: number; diameterMm: number } | null;
  /** Estimated fold/solder joints: branches + sharp turns (ENG §3.2.3). */
  joints: number;
  /** Centreline sample points (sign space) — the split planner's
   *  ledPath cost input, and the preview's drawing data. */
  pathPoints: Point[];
  section: GlyphSection | null;
}

export type DiffusionVerdict = 'even' | 'scallop' | 'dots';

export interface LedLayoutResult {
  glyphs: GlyphLedLayout[];
  totalLengthMm: number;
  fittedLengthMm: number;
  offcutMm: number;
  totalWatts: number;
  moduleCount: number;
  /** Longest single feed: letters chained in reading order (ENG §3.2.4). */
  longestFeedMm: number;
  diffusion: {
    /** LED plane to diffuser inner face, mm (ENG §3.3). */
    dMm: number;
    /** LED pitch, mm. */
    pMm: number;
    ratio: number;
    verdict: DiffusionVerdict;
  };
  psu: PsuPlan;
  drop: DropEstimate;
  /** The narrowest letter — the one the rules are checked against. */
  narrowest: { glyphIndex: number; strokeMm: number; clearMm: number } | null;
}

/* ---------------- geometry helpers ---------------- */

function pointInRings(x: number, y: number, rings: Ring[]): boolean {
  let inside = false;
  for (const ring of rings) {
    const pts = ring.points;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]!;
      const [xj, yj] = pts[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Segments bucketed on a coarse grid so distance queries stay exact
 *  without an O(cells × segments) blow-up. */
class DistanceField {
  private buckets = new Map<string, Seg[]>();
  private cell = 15;
  constructor(rings: Ring[]) {
    for (const ring of rings) {
      const pts = ring.points;
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i]!;
        const [x2, y2] = pts[(i + 1) % pts.length]!;
        const seg: Seg = { x1, y1, x2, y2 };
        const bx0 = Math.floor(Math.min(x1, x2) / this.cell);
        const bx1 = Math.floor(Math.max(x1, x2) / this.cell);
        const by0 = Math.floor(Math.min(y1, y2) / this.cell);
        const by1 = Math.floor(Math.max(y1, y2) / this.cell);
        for (let bx = bx0; bx <= bx1; bx++) {
          for (let by = by0; by <= by1; by++) {
            const key = `${bx},${by}`;
            let arr = this.buckets.get(key);
            if (!arr) {
              arr = [];
              this.buckets.set(key, arr);
            }
            arr.push(seg);
          }
        }
      }
    }
  }

  private segDist(px: number, py: number, s: Seg): number {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - s.x1) * dx + (py - s.y1) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + t * dx;
    const cy = s.y1 + t * dy;
    return Math.hypot(px - cx, py - cy);
  }

  /** Exact distance from (x, y) to the nearest ring segment. */
  distance(x: number, y: number): number {
    const bx = Math.floor(x / this.cell);
    const by = Math.floor(y / this.cell);
    let best = Infinity;
    // Expand bucket rings until the ring's closest possible distance
    // exceeds the best found — then the answer is exact.
    for (let r = 0; r <= 40; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const arr = this.buckets.get(`${bx + dx},${by + dy}`);
          if (!arr) continue;
          for (const s of arr) {
            const d = this.segDist(x, y, s);
            if (d < best) best = d;
          }
        }
      }
      if (best <= r * this.cell) break;
    }
    return best;
  }
}

/* ---------------- thinning (Zhang–Suen) ---------------- */

function thin(bitmap: Uint8Array, nx: number, ny: number): Uint8Array {
  const img = Uint8Array.from(bitmap);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= nx || y >= ny ? 0 : img[y * nx + x]!);
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 200) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const remove: number[] = [];
      // Full range, not 1..n-2: glyphs touch the grid border (their
      // bbox IS the grid), and border cells must be allowed to erode —
      // at() already reads out-of-range as background.
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          if (!at(x, y)) continue;
          const p2 = at(x, y - 1);
          const p3 = at(x + 1, y - 1);
          const p4 = at(x + 1, y);
          const p5 = at(x + 1, y + 1);
          const p6 = at(x, y + 1);
          const p7 = at(x - 1, y + 1);
          const p8 = at(x - 1, y);
          const p9 = at(x - 1, y - 1);
          const seq = [p2, p3, p4, p5, p6, p7, p8, p9];
          const b = seq.reduce((s, v) => s + v, 0);
          if (b < 2 || b > 6) continue;
          let a = 0;
          for (let i = 0; i < 8; i++) if (seq[i] === 0 && seq[(i + 1) % 8] === 1) a += 1;
          if (a !== 1) continue;
          if (pass === 0) {
            if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue;
          } else {
            if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) continue;
          }
          remove.push(y * nx + x);
        }
      }
      if (remove.length > 0) {
        changed = true;
        for (const idx of remove) img[idx] = 0;
      }
    }
  }
  return img;
}

/* ---------------- per-glyph layout ---------------- */

export interface LayoutOptions {
  product: LedProduct;
  /** Printed wall thickness — the channel is the stroke minus 2 walls. */
  wallMm: number;
  /** Back-plate thickness (diffusion distance input, ENG §3.3). */
  baseMm: number;
  depthMm: number;
  psuOverrideW?: number;
}

function layoutGlyph(
  glyph: GlyphLayout,
  glyphIndex: number,
  opts: LayoutOptions,
): GlyphLedLayout {
  const { product, wallMm } = opts;
  const empty: GlyphLedLayout = {
    glyphIndex,
    char: glyph.char,
    runs: [],
    totalLengthMm: 0,
    fittedLengthMm: 0,
    offcutMm: 0,
    watts: 0,
    moduleCount: 0,
    narrowestStrokeMm: 0,
    minClearWidthMm: 0,
    maxClearWidthMm: 0,
    innerWidthMm: Math.max(0, glyph.widthMm - 2 * wallMm),
    innerHeightMm: Math.max(0, glyph.heightMm - 2 * wallMm),
    wireHole: null,
    joints: 0,
    pathPoints: [],
    section: null,
  };
  const w = glyph.widthMm;
  const h = glyph.heightMm;
  if (w < 4 || h < 4 || glyph.rings.length === 0) return empty;

  const step = Math.min(3, Math.max(1, Math.max(w, h) / 140));
  const nx = Math.max(2, Math.floor(w / step) + 1);
  const ny = Math.max(2, Math.floor(h / step) + 1);
  const field = new DistanceField(glyph.rings);
  const bitmap = new Uint8Array(nx * ny);
  const dist = new Float32Array(nx * ny);
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = glyph.minX + ix * step;
      const y = glyph.minY + iy * step;
      if (pointInRings(x, y, glyph.rings)) {
        bitmap[iy * nx + ix] = 1;
        dist[iy * nx + ix] = field.distance(x, y);
      }
    }
  }

  const skeleton = thin(bitmap, nx, ny);
  const skelIdx: number[] = [];
  for (let i = 0; i < skeleton.length; i++) if (skeleton[i]) skelIdx.push(i);
  if (skelIdx.length === 0) return empty;

  const neighbours = (idx: number): number[] => {
    const x = idx % nx;
    const y = Math.floor(idx / nx);
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const px = x + dx;
        const py = y + dy;
        if (px < 0 || py < 0 || px >= nx || py >= ny) continue;
        const n = py * nx + px;
        if (skeleton[n]) out.push(n);
      }
    }
    return out;
  };

  // Spur pruning: rasterised outlines leave short dead-end spurs on
  // the skeleton (staircase noise, serif ticks). A spur shorter than
  // ~6 mm ending at a branch is noise, not light path — remove it
  // before measuring joints (it never carried strip).
  const pruneCells = Math.max(3, Math.round(6 / step));
  for (let round = 0; round < 8; round++) {
    const endpoints = skelIdx.filter((i) => skeleton[i] && neighbours(i).length === 1);
    let removedAny = false;
    for (const ep of endpoints) {
      if (!skeleton[ep]) continue;
      const walked: number[] = [ep];
      let prev = -1;
      let cur = ep;
      let hitBranch = false;
      for (let k = 0; k < pruneCells; k++) {
        const ns = neighbours(cur).filter((n) => n !== prev);
        if (ns.length === 0) break;
        if (neighbours(cur).length >= 3 && cur !== ep) {
          hitBranch = true;
          break;
        }
        prev = cur;
        cur = ns[0]!;
        walked.push(cur);
        if (neighbours(cur).length >= 3) {
          hitBranch = true;
          break;
        }
      }
      if (hitBranch) {
        for (const idx of walked.slice(0, -1)) {
          if (skeleton[idx]) {
            skeleton[idx] = 0;
            removedAny = true;
          }
        }
      }
    }
    if (!removedAny) break;
  }
  const liveCells = skelIdx.filter((i) => skeleton[i]);

  // Components (counters get their own run, ENG §3.2.1) + lengths.
  const compOf = new Int32Array(skeleton.length).fill(-1);
  const compCells: number[][] = [];
  for (const start of skelIdx) {
    if (compOf[start] !== -1) continue;
    const id = compCells.length;
    const cells: number[] = [];
    const queue = [start];
    compOf[start] = id;
    while (queue.length > 0) {
      const cur = queue.pop()!;
      cells.push(cur);
      for (const n of neighbours(cur)) {
        if (compOf[n] === -1) {
          compOf[n] = id;
          queue.push(n);
        }
      }
    }
    compCells.push(cells);
  }
  const runs: LedRun[] = compCells.map((cells) => {
    const inComp = new Set(cells);
    let length = 0;
    for (const idx of cells) {
      const x = idx % nx;
      const y = Math.floor(idx / nx);
      // Count each adjacency once: right, down, down-right, down-left.
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [-1, 1],
      ] as const) {
        const px = x + dx;
        const py = y + dy;
        if (px < 0 || py < 0 || px >= nx || py >= ny) continue;
        const n = py * nx + px;
        if (inComp.has(n)) length += step * (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1);
      }
    }
    const shortRun = length < product.cutEveryMm - 1e-9;
    const fitted =
      product.kind === 'module'
        ? length
        : shortRun
          ? length
          : Math.floor(length / product.cutEveryMm) * product.cutEveryMm;
    return {
      lengthMm: length,
      fittedMm: fitted,
      offcutMm: Math.max(0, length - fitted),
      shortRun: product.kind === 'module' ? false : shortRun,
      moduleCount:
        product.kind === 'module'
          ? Math.max(1, Math.floor(length / (product.modulePitchMm ?? 110)))
          : 0,
    };
  });

  // Stroke widths along the path: 2·d at skeleton cells. The reported
  // "narrowest" is the 25th percentile — the narrowest SUSTAINED stroke.
  // The raw minimum is a medial-axis artifact: the centreline dips
  // toward concave corners, where the strip bends around the corner
  // rather than passing through a narrower gap.
  const widths = liveCells.map((i) => 2 * dist[i]!).sort((a, b) => a - b);
  const p5 = widths[Math.min(widths.length - 1, Math.floor(widths.length * 0.25))] ?? 0;
  const maxWidth = widths[widths.length - 1] ?? 0;

  // Wire hole at the roomiest point (ENG §3.5 findWireHole equivalent).
  let holeIdx = liveCells[0]!;
  for (const i of liveCells) if (dist[i]! > dist[holeIdx]!) holeIdx = i;
  const holeDiameter = product.kind === 'neon' ? 5 : Math.max(5, product.cableMm + 1.5);
  const holeFits = 2 * dist[holeIdx]! >= holeDiameter + 2; // 1 mm wall margin a side
  const wireHole = holeFits
    ? {
        x: glyph.minX + (holeIdx % nx) * step,
        y: glyph.minY + Math.floor(holeIdx / nx) * step,
        diameterMm: holeDiameter,
      }
    : null;

  // Joints (ENG §3.2.3): branch points, plus turns too sharp for the
  // strip's bend radius. Turns are measured over a ±8 mm baseline —
  // adjacent-pixel directions are pure staircase noise. Counted on the
  // pruned skeleton; candidates cluster within ~8 mm count once.
  let joints = 0;
  const jointAt: number[] = [];
  const tooClose = (idx: number) => {
    const x = idx % nx;
    const y = Math.floor(idx / nx);
    return jointAt.some((j) => {
      const jx = j % nx;
      const jy = Math.floor(j / nx);
      return Math.max(Math.abs(jx - x), Math.abs(jy - y)) * step < 8;
    });
  };
  const walkDir = (from: number, first: number, maxCells: number): number => {
    let prev = from;
    let cur = first;
    for (let k = 1; k < maxCells; k++) {
      const ns = neighbours(cur).filter((n) => n !== prev);
      if (ns.length !== 1) break;
      prev = cur;
      cur = ns[0]!;
    }
    return cur;
  };
  if (product.minBendRadiusMm > 0) {
    const look = Math.max(3, Math.round(8 / step));
    for (const idx of liveCells) {
      const ns = neighbours(idx);
      if (ns.length >= 3) {
        if (!tooClose(idx)) {
          joints += 1;
          jointAt.push(idx);
        }
        continue;
      }
      if (ns.length !== 2) continue;
      const endA = walkDir(idx, ns[0]!, look);
      const endB = walkDir(idx, ns[1]!, look);
      const x = idx % nx;
      const y = Math.floor(idx / nx);
      const ax = (endA % nx) - x;
      const ay = Math.floor(endA / nx) - y;
      const bx = (endB % nx) - x;
      const by = Math.floor(endB / nx) - y;
      const ma = Math.hypot(ax, ay);
      const mb = Math.hypot(bx, by);
      if (ma < 2 || mb < 2) continue;
      const cos = (ax * bx + ay * by) / (ma * mb);
      if (cos > -0.5) {
        // Path direction reverses by more than 60° across the cell.
        if (!tooClose(idx)) {
          joints += 1;
          jointAt.push(idx);
        }
      }
    }
  }

  // Section: the scan row with the widest solid interval.
  let section: GlyphSection | null = null;
  for (let iy = 0; iy < ny; iy++) {
    const yAbs = glyph.minY + iy * step;
    const intervals = seamIntervals(glyph, 'y', yAbs);
    for (const iv of intervals) {
      if (!section || iv[1] - iv[0] > section.widest[1] - section.widest[0]) {
        section = {
          yMm: yAbs,
          intervals,
          widest: iv,
          centreX: (iv[0] + iv[1]) / 2,
        };
      }
    }
  }

  const totalLength = runs.reduce((s, r) => s + r.lengthMm, 0);
  const fittedLength = runs.reduce((s, r) => s + r.fittedMm, 0);
  const moduleCount = runs.reduce((s, r) => s + r.moduleCount, 0);
  const watts =
    product.kind === 'module'
      ? moduleCount * (product.wattsPerModule ?? 0)
      : (fittedLength / 1000) * (product.wattsPerM ?? 0);

  // Path points for the seam cost + previews (stride-capped).
  const stride = Math.max(1, Math.floor(liveCells.length / 3000));
  const pathPoints: Point[] = [];
  liveCells.forEach((idx, i) => {
    if (i % stride === 0) {
      pathPoints.push([glyph.minX + (idx % nx) * step, glyph.minY + Math.floor(idx / nx) * step]);
    }
  });

  return {
    glyphIndex,
    char: glyph.char,
    runs,
    totalLengthMm: totalLength,
    fittedLengthMm: fittedLength,
    offcutMm: runs.reduce((s, r) => s + r.offcutMm, 0),
    watts,
    moduleCount,
    narrowestStrokeMm: p5,
    minClearWidthMm: Math.max(0, p5 - 2 * wallMm),
    maxClearWidthMm: Math.max(0, maxWidth - 2 * wallMm),
    innerWidthMm: Math.max(0, w - 2 * wallMm),
    innerHeightMm: Math.max(0, h - 2 * wallMm),
    wireHole,
    joints,
    pathPoints,
    section,
  };
}

/* ---------------- sign-level layout ---------------- */

export function diffusionVerdict(ratio: number): DiffusionVerdict {
  if (ratio >= 1.5) return 'even';
  if (ratio >= 1.0) return 'scallop';
  return 'dots';
}

export function layoutLeds(
  glyphs: GlyphLayout[],
  opts: LayoutOptions & { lit: boolean },
): LedLayoutResult {
  const { product, baseMm, depthMm } = opts;
  const perGlyph = opts.lit
    ? glyphs.map((g, i) => layoutGlyph(g, i, opts))
    : glyphs.map((g, i) => layoutGlyphEmpty(g, i, opts.wallMm));

  const totalLength = perGlyph.reduce((s, g) => s + g.totalLengthMm, 0);
  const fittedLength = perGlyph.reduce((s, g) => s + g.fittedLengthMm, 0);
  const totalWatts = perGlyph.reduce((s, g) => s + g.watts, 0);
  const moduleCount = perGlyph.reduce((s, g) => s + g.moduleCount, 0);

  // Longest feed: the series chain through the letters in reading order,
  // plus the physical gaps the wire jumps between letters.
  let longestFeed = totalLength;
  for (let i = 1; i < glyphs.length; i++) {
    const prev = glyphs[i - 1]!;
    const next = glyphs[i]!;
    longestFeed += Math.max(0, next.minX - (prev.minX + prev.widthMm));
  }

  // Diffusion (ENG §3.3): D = depth − base − emitter height; neon's tube
  // is its own diffuser, so it is even by construction.
  const dMm = Math.max(0, depthMm - baseMm - product.heightMm);
  const pMm = ledPitchMm(product);
  const ratio = pMm > 0 ? dMm / pMm : Infinity;
  const verdict: DiffusionVerdict =
    product.kind === 'neon' ? 'even' : diffusionVerdict(ratio);

  let narrowest: LedLayoutResult['narrowest'] = null;
  for (const g of perGlyph) {
    if (g.totalLengthMm <= 0) continue;
    if (!narrowest || g.minClearWidthMm < narrowest.clearMm) {
      narrowest = { glyphIndex: g.glyphIndex, strokeMm: g.narrowestStrokeMm, clearMm: g.minClearWidthMm };
    }
  }

  return {
    glyphs: perGlyph,
    totalLengthMm: totalLength,
    fittedLengthMm: fittedLength,
    offcutMm: perGlyph.reduce((s, g) => s + g.offcutMm, 0),
    totalWatts,
    moduleCount,
    longestFeedMm: longestFeed,
    diffusion: { dMm, pMm, ratio, verdict },
    psu: psuPlan(totalWatts, opts.psuOverrideW),
    drop: estimateDrop(totalWatts, product.voltage, longestFeed, injectionIntervalMm(product)),
    narrowest,
  };
}

function layoutGlyphEmpty(glyph: GlyphLayout, glyphIndex: number, wallMm: number): GlyphLedLayout {
  return {
    glyphIndex,
    char: glyph.char,
    runs: [],
    totalLengthMm: 0,
    fittedLengthMm: 0,
    offcutMm: 0,
    watts: 0,
    moduleCount: 0,
    narrowestStrokeMm: 0,
    minClearWidthMm: 0,
    maxClearWidthMm: 0,
    innerWidthMm: Math.max(0, glyph.widthMm - 2 * wallMm),
    innerHeightMm: Math.max(0, glyph.heightMm - 2 * wallMm),
    wireHole: null,
    joints: 0,
    pathPoints: [],
    section: null,
  };
}
