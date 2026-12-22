import type { GlyphLayout, Ring } from '../text-layout/layout';
import { ringDepth } from '../text-layout/layout';

/**
 * splitting (TECH-PLAN §2 module 7 / ENG §2) — framework-free.
 *
 * Scope (ENG §2.1): splitting is PER LETTER. A wide sign prints letter by
 * letter; this planner only cuts within one glyph that outgrows the bed.
 *
 * Method: recursive axis-aligned subdivision of the glyph bbox. The
 * recursion/fit/volume machinery follows the spec; the CHOICE of each cut
 * is cost-based (ENG §2.2) instead of blind tile arithmetic:
 *
 *   cost = 100·curved + 60·faceCentre + 40·thinStroke + 25·ledPath
 *        + 15·seamLengthNorm − 30·cornerSnap − 20·straightRun
 *
 * Hard rejections (ENG §2.2): a candidate that crosses a counter, leaves
 * a sliver (< 12 mm or < 150 mm²), or starts within 12 mm of an edge is
 * discarded. ledPath is fed by the Phase 3 LED layout (the strip
 * centreline points per glyph): the fraction of the seam running within
 * shadow distance of the strip. It is 0 when no LED layout is supplied.
 * Phase 3 and will feed real crossings into the same cost function.
 *
 * Volumes are 2D-exact: piece area = glyph rings clipped to the piece
 * rectangle (even-odd), volume = area × depth. Σ pieces = source is
 * asserted by construction and reported on the plan (PR-11).
 */

export type ConnectorId =
  | 'bridge'
  | 'flush-key'
  | 'dowel'
  | 'plug'
  | 'tongue'
  | 'dovetail'
  | 'boss'
  | 'none';

export interface ConnectorSpec {
  id: ConnectorId;
  code: string; // assembly-map marker letter
  name: string;
  /** Spec dimensions, verbatim from ENG §2.3 — do not re-tune. */
  dims: string;
  minThicknessMm: number;
}

export const CONNECTORS: Record<ConnectorId, ConnectorSpec> = {
  bridge: {
    id: 'bridge',
    code: 'B',
    name: 'Rear glue bridge',
    dims: 'Plate 16 × 5 × 2 mm glued across the seam on the back; 1 mm edge clearance, witness-probed placement.',
    minThicknessMm: 0.5,
  },
  'flush-key': {
    id: 'flush-key',
    code: 'K',
    name: 'Flush glue key',
    dims: 'Key 16 × 5 × 1.3 mm; pockets 16.6 × 5.6 mm, 1.5 deep, 0.3 mm clearance per edge.',
    minThicknessMm: 2.7,
  },
  dowel: {
    id: 'dowel',
    code: 'D',
    name: 'Hidden seam dowel',
    dims: 'Pin Ø4 × 12 mm; blind bores Ø4.6 × 12.6 mm (0.3 mm radial clearance), 1.5 mm guard wall. Alignment, not structure.',
    minThicknessMm: 7.6,
  },
  plug: {
    id: 'plug',
    code: 'P',
    name: 'Plug & socket',
    dims: 'Tenon 6 deep × 5 wide × 3.2 high, 2 mm root; socket +0.3 mm clearance per edge. Slide direction = cut normal.',
    minThicknessMm: 9.8,
  },
  tongue: {
    id: 'tongue',
    code: 'T',
    name: 'Tongue & groove',
    dims: 'Tongue 3 mm wide × 2.5 proud; groove 3.6 wide × 2.8 deep (0.3 mm/side). Runs the seam; glue too.',
    minThicknessMm: 6.5,
  },
  dovetail: {
    id: 'dovetail',
    code: 'V',
    name: 'Dovetail slide key',
    dims: 'Trapezoid keyway across the seam on the back: neck 6 mm, flare 10 mm, 3 mm deep, up to 40 mm long; key 0.25 mm/side clearance, 1×45° entry chamfer. Slides in from the letter edge.',
    minThicknessMm: 5,
  },
  boss: {
    id: 'boss',
    code: 'J',
    name: 'Screw bosses + M3 heat-sets',
    dims: 'Boss Ø9 mm; insert pocket Ø5.0 × 5.5 deep; screw clearance Ø3.4. Hand-tight, ≤ 0.4 N·m. The reversible joint.',
    minThicknessMm: 6.0,
  },
  none: {
    id: 'none',
    code: '–',
    name: 'Glue only',
    dims: 'No connector fits this seam safely — glue-only joint, cured flat on the back plate.',
    minThicknessMm: 0,
  },
};

export interface ConnectorContext {
  environment: 'indoor' | 'sheltered' | 'exposed';
  flushMount: boolean;
  removable: boolean;
  /** Solid material thickness across the seam, mm (min stroke at the seam). */
  thicknessMm: number;
  /** Seam chord length, mm. */
  seamLengthMm: number;
  /** The letter is a hollow shell with a rear plate (bridge's home). */
  hollow: boolean;
}

/**
 * Connector auto-selection (ENG §2.3 matrix). Order matters — first match
 * wins. A connector that cannot be verified is never chosen; the fall-
 * through is glue-only + a warning, the planner's long-standing contract.
 *
 * Dovetail is deliberately NOT in this matrix: ENG §2.3 offers it as a
 * manual-mode alternative to plug/dowel on thick solids (slide travel is
 * too layout-dependent to choose blind). It reaches a cut only through a
 * ManualCut.connector override from the cut editor.
 */
export function chooseConnector(ctx: ConnectorContext): ConnectorId {
  if (ctx.environment !== 'indoor') {
    // Weather shell: bridge or tongue + sealant; never an unsealed plug.
    if (ctx.seamLengthMm >= 40 && ctx.thicknessMm >= CONNECTORS.tongue.minThicknessMm) {
      return 'tongue';
    }
    return 'bridge';
  }
  if (ctx.removable) {
    if (ctx.thicknessMm >= CONNECTORS.boss.minThicknessMm) return 'boss';
    if (ctx.thicknessMm >= CONNECTORS.dowel.minThicknessMm) return 'dowel';
    return 'none';
  }
  if (ctx.hollow && !ctx.flushMount) return 'bridge';
  if (ctx.flushMount && ctx.thicknessMm >= CONNECTORS['flush-key'].minThicknessMm) {
    return 'flush-key';
  }
  if (ctx.thicknessMm >= CONNECTORS.plug.minThicknessMm) return 'plug';
  if (ctx.thicknessMm >= CONNECTORS.dowel.minThicknessMm) return 'dowel';
  if (ctx.seamLengthMm >= 40 && ctx.thicknessMm >= CONNECTORS.tongue.minThicknessMm) {
    return 'tongue';
  }
  return 'none';
}

/* ---------------- geometry helpers (2D, even-odd) ---------------- */

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function clipRingToRect(ring: Ring, r: Rect): Ring {
  // Sutherland–Hodgman against the four half-planes.
  let pts = ring.points.slice();
  const edges: Array<(p: [number, number]) => number> = [
    (p) => p[0] - r.x0,
    (p) => r.x1 - p[0],
    (p) => p[1] - r.y0,
    (p) => r.y1 - p[1],
  ];
  for (const dist of edges) {
    if (pts.length === 0) break;
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i]!;
      const prev = pts[(i + pts.length - 1) % pts.length]!;
      const dc = dist(cur);
      const dp = dist(prev);
      const inter = (): [number, number] => {
        const t = dp / (dp - dc);
        return [prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t];
      };
      if (dc >= 0) {
        if (dp < 0) out.push(inter());
        out.push(cur);
      } else if (dp >= 0) {
        out.push(inter());
      }
    }
    pts = out;
  }
  return { points: pts };
}

function ringShoelace(ring: Ring): number {
  let a = 0;
  const pts = ring.points;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a / 2);
}

/** Solid area of the glyph inside a rectangle (even-odd over clipped rings). */
export function areaInRect(glyph: GlyphLayout, r: Rect): number {
  let total = 0;
  for (const ring of glyph.rings) {
    const clipped = clipRingToRect(ring, r);
    if (clipped.points.length < 3) continue;
    const sign = ringDepth(ring, glyph.rings) % 2 === 0 ? 1 : -1;
    total += sign * ringShoelace(clipped);
  }
  return Math.max(0, total);
}

/**
 * Where a straight seam line crosses the glyph's rings: sorted crossing
 * coordinates along the line. Paired crossings bound the solid intervals.
 */
export function seamCrossings(
  glyph: GlyphLayout,
  axis: 'x' | 'y',
  at: number,
): number[] {
  const out: number[] = [];
  for (const ring of glyph.rings) {
    const pts = ring.points;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]!;
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      const a1 = axis === 'x' ? x1 : y1;
      const a2 = axis === 'x' ? x2 : y2;
      if ((a1 <= at && a2 > at) || (a2 <= at && a1 > at)) {
        const t = (at - a1) / (a2 - a1);
        out.push(axis === 'x' ? y1 + (y2 - y1) * t : x1 + (x2 - x1) * t);
      }
    }
  }
  return out.sort((a, b) => a - b);
}

/** Solid intervals along a seam line (even-odd pairing of crossings). */
export function seamIntervals(
  glyph: GlyphLayout,
  axis: 'x' | 'y',
  at: number,
): Array<[number, number]> {
  const c = seamCrossings(glyph, axis, at);
  const intervals: Array<[number, number]> = [];
  for (let i = 0; i + 1 < c.length; i += 2) intervals.push([c[i]!, c[i + 1]!]);
  return intervals;
}

/* ---------------- seam scoring (ENG §2.2) ---------------- */

export interface SeamScore {
  cost: number;
  curved: number;
  faceCentre: number;
  thinStroke: number;
  /** Fraction of the seam within shadow distance of the LED path. */
  ledPath: number;
  cornerSnap: number;
  straightRun: number;
  /** Min solid interval along the seam (the stroke the connector lives in). */
  minStrokeMm: number;
  seamLengthMm: number;
}

const CONNECTOR_MIN_WIDTH = 5; // ENG §2.2: thin = stroke < 2× connector min width

/** A seam closer than this to the strip centreline shadows the light. */
const LED_SHADOW_MM = 6;

export function scoreSeam(
  glyph: GlyphLayout,
  axis: 'x' | 'y',
  at: number,
  /** LED centreline points for this glyph (Phase 3 layout), if any. */
  ledPoints?: Array<[number, number]>,
): SeamScore {
  const intervals = seamIntervals(glyph, axis, at);
  const seamLength = intervals.reduce((s, [a, b]) => s + (b - a), 0);
  const minStroke = intervals.length > 0 ? Math.min(...intervals.map(([a, b]) => b - a)) : 0;

  // curved: solid sample points whose nearest contour vertex bends > 45°.
  const sharpVertices: Array<[number, number]> = [];
  let straightSegs = 0;
  let totalSegs = 0;
  for (const ring of glyph.rings) {
    const pts = ring.points;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i + pts.length - 1) % pts.length]!;
      const cur = pts[i]!;
      const next = pts[(i + 1) % pts.length]!;
      const a1 = Math.atan2(cur[1] - prev[1], cur[0] - prev[0]);
      const a2 = Math.atan2(next[1] - cur[1], next[0] - cur[0]);
      let turn = Math.abs(a2 - a1);
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (turn > Math.PI / 4) sharpVertices.push(cur);
      const dx = Math.abs(next[0] - cur[0]);
      const dy = Math.abs(next[1] - cur[1]);
      if (Math.min(dx, dy) < 0.5 && Math.max(dx, dy) > 1) straightSegs += 1;
      totalSegs += 1;
    }
  }
  let curvedSamples = 0;
  let samples = 0;
  for (const [a, b] of intervals) {
    const n = Math.max(1, Math.floor((b - a) / 5));
    for (let i = 0; i <= n; i++) {
      const s = a + ((b - a) * i) / n;
      const px = axis === 'x' ? at : s;
      const py = axis === 'x' ? s : at;
      samples += 1;
      if (sharpVertices.some(([vx, vy]) => Math.hypot(vx - px, vy - py) < 3)) {
        curvedSamples += 1;
      }
    }
  }
  const curved = samples > 0 ? curvedSamples / samples : 0;

  // faceCentre: seam coordinate inside the central 40% of the glyph span.
  const span = axis === 'x' ? glyph.widthMm : glyph.heightMm;
  const origin = axis === 'x' ? glyph.minX : glyph.minY;
  const rel = span > 0 ? (at - origin) / span : 0.5;
  const faceCentre = rel >= 0.3 && rel <= 0.7 ? 1 : 0;

  const thinStroke = minStroke > 0 && minStroke < 2 * CONNECTOR_MIN_WIDTH ? 1 : 0;

  // cornerSnap: a contour vertex coordinate within 2 mm of the seam.
  let cornerSnap = 0;
  for (const ring of glyph.rings) {
    for (const [x, y] of ring.points) {
      if (Math.abs((axis === 'x' ? x : y) - at) <= 2) {
        cornerSnap = 1;
        break;
      }
    }
    if (cornerSnap) break;
  }

  const straightRun = totalSegs > 0 ? straightSegs / totalSegs : 0;
  const seamLengthNorm = span > 0 ? seamLength / span : 0;

  // ledPath (ENG §2.2): the fraction of seam sample points running
  // within shadow distance of the strip centreline. A seam UNDER the
  // strip prints a shadow line across the lit face; crossing the path
  // at one point is a brief perpendicular cross, which samples low.
  let ledPath = 0;
  if (ledPoints && ledPoints.length > 0) {
    let near = 0;
    let total = 0;
    for (const [a, b] of intervals) {
      const n = Math.max(1, Math.floor((b - a) / 5));
      for (let i = 0; i <= n; i++) {
        const t = a + ((b - a) * i) / n;
        const px = axis === 'x' ? at : t;
        const py = axis === 'x' ? t : at;
        total += 1;
        let best = Infinity;
        for (const [lx, ly] of ledPoints) {
          const d = Math.hypot(lx - px, ly - py);
          if (d < best) best = d;
        }
        if (best < LED_SHADOW_MM) near += 1;
      }
    }
    ledPath = total > 0 ? near / total : 0;
  }

  const cost =
    100 * curved +
    60 * faceCentre +
    40 * thinStroke +
    25 * ledPath +
    15 * seamLengthNorm -
    30 * cornerSnap -
    20 * straightRun;

  return { cost, curved, faceCentre, thinStroke, ledPath, cornerSnap, straightRun, minStrokeMm: minStroke, seamLengthMm: seamLength };
}

/** Hard rejections (ENG §2.2). Returns a reason or null when acceptable. */
export function seamRejection(
  glyph: GlyphLayout,
  axis: 'x' | 'y',
  at: number,
  depthMm: number,
  /** The seam segment's span on the OTHER axis (absolute mm) — a seam
      only crosses a counter if its segment actually reaches it. */
  segment?: [number, number],
): string | null {
  const x0 = axis === 'x' ? at : glyph.minX;
  const x1 = axis === 'x' ? at : glyph.minX + glyph.widthMm;
  const y0 = axis === 'y' ? at : glyph.minY;
  const y1 = axis === 'y' ? at : glyph.minY + glyph.heightMm;
  // Sliver: resulting piece thinner than 12 mm on the cut axis.
  const lo = axis === 'x' ? at - glyph.minX : at - glyph.minY;
  const hi = axis === 'x' ? glyph.minX + glyph.widthMm - at : glyph.minY + glyph.heightMm - at;
  if (lo < 12 || hi < 12) return 'sliver';
  // Sliver by area: either side under 150 mm².
  const left: Rect = { x0: glyph.minX, y0: glyph.minY, x1, y1: axis === 'y' ? at : glyph.minY + glyph.heightMm };
  const right: Rect = { x0, y0, x1: glyph.minX + glyph.widthMm, y1: glyph.minY + glyph.heightMm };
  if (axis === 'x') {
    left.x1 = at;
    right.x0 = at;
  } else {
    left.y1 = at;
    right.y0 = at;
  }
  void depthMm;
  if (areaInRect(glyph, left) < 150 || areaInRect(glyph, right) < 150) return 'sliver-area';
  // Counter crossing: the seam line must not pass through a counter's bbox.
  for (const ring of glyph.rings) {
    if (ringDepth(ring, glyph.rings) % 2 === 0) continue; // outers only beyond this
    let rx0 = Infinity;
    let ry0 = Infinity;
    let rx1 = -Infinity;
    let ry1 = -Infinity;
    for (const [x, y] of ring.points) {
      rx0 = Math.min(rx0, x);
      ry0 = Math.min(ry0, y);
      rx1 = Math.max(rx1, x);
      ry1 = Math.max(ry1, y);
    }
    const inCounter =
      axis === 'x' ? at > rx0 + 0.5 && at < rx1 - 0.5 : at > ry0 + 0.5 && at < ry1 - 0.5;
    if (!inCounter) continue;
    if (segment) {
      const [s0, s1] = segment;
      const [c0, c1] = axis === 'x' ? [ry0, ry1] : [rx0, rx1];
      if (!(s0 < c1 - 0.5 && s1 > c0 + 0.5)) continue; // segment never reaches it
    }
    return 'counter';
  }
  return null;
}

/* ---------------- the planner ---------------- */

export interface ManualCut {
  glyphIndex: number;
  axis: 'x' | 'y';
  /** mm from the glyph's own min corner on that axis. */
  atMm: number;
  /** Manual-mode connector override (ENG §2.3) — the only route to
   *  'dovetail', and the way to force 'boss'/'tongue'/'plug'/'dowel'
   *  where the matrix would pick something else. Absent = matrix pick. */
  connector?: ConnectorId;
}

export interface Cut {
  id: number;
  glyphIndex: number;
  axis: 'x' | 'y';
  /** Absolute sign-space coordinate of the seam, mm. */
  atMm: number;
  connector: ConnectorId;
  manual: boolean;
  score: SeamScore;
}

export interface Piece {
  /** Global print number, 1-based. Piece 1 is always the fit-test piece. */
  number: number;
  glyphIndex: number;
  char: string;
  /** Glyph-local rect (mm from the glyph's min corner). */
  rect: { x0: number; y0: number; x1: number; y1: number };
  widthMm: number;
  heightMm: number;
  areaMm2: number;
  volumeMm3: number;
  rotated: boolean;
  isFitTest: boolean;
}

export interface SplitPlan {
  pieces: Piece[];
  cuts: Cut[];
  warnings: string[];
  oversize: boolean;
  /** Σ piece volumes vs glyph volumes (PR-11), as a signed % error. */
  volumeErrorPct: number;
  sourceVolumeMm3: number;
  piecesVolumeMm3: number;
  /** Fingerprint of the inputs — a different key means this plan is stale. */
  planKey: string;
}

export function planKeyFor(parts: {
  text: string;
  fontId: string;
  letterHeightMm: number;
  depthMm: number;
  printerId: string;
  customBedKey: string;
  material: string;
  manualCuts: ManualCut[];
  /** Phase 3 inputs the plan now depends on (LED path crossings). */
  ledKey?: string;
}): string {
  const cuts = parts.manualCuts
    .map((c) => `${c.glyphIndex}${c.axis}${Math.round(c.atMm * 10)}${c.connector ? `:${c.connector}` : ''}`)
    .join(',');
  return [
    parts.text,
    parts.fontId,
    parts.letterHeightMm,
    parts.depthMm,
    parts.printerId,
    parts.customBedKey,
    parts.material,
    cuts,
    parts.ledKey ?? '',
  ].join('|');
}

interface PlanOptions {
  usable: { x: number; y: number };
  depthMm: number;
  environment: 'indoor' | 'sheltered' | 'exposed';
  flushMount: boolean;
  manualCuts: ManualCut[];
  planKey: string;
  /** Phase 3: LED centreline points per glyph index (ledPath cost). */
  ledPaths?: Map<number, Array<[number, number]>>;
  /** Phase 4: letters are hollow channel letters now (kernel builds
   *  shell/base/face), so the connector matrix takes its hollow branch —
   *  the rear bridge is the default, per ENG §2.3. */
  hollow?: boolean;
}

interface Node {
  rect: Rect; // glyph-local
}

export function planSplits(glyphs: GlyphLayout[], opts: PlanOptions): SplitPlan {
  const pieces: Piece[] = [];
  const cuts: Cut[] = [];
  const warnings: string[] = [];
  let cutId = 1;
  let oversize = false;
  let sourceVolume = 0;
  let piecesVolume = 0;

  const fits = (w: number, h: number): { ok: boolean; rotated: boolean } => {
    if (w <= opts.usable.x + 1e-9 && h <= opts.usable.y + 1e-9) return { ok: true, rotated: false };
    if (h <= opts.usable.x + 1e-9 && w <= opts.usable.y + 1e-9) return { ok: true, rotated: true };
    return { ok: false, rotated: false };
  };

  glyphs.forEach((glyph, glyphIndex) => {
    sourceVolume += glyph.areaMm2 * opts.depthMm;
    const root: Rect = { x0: 0, y0: 0, x1: glyph.widthMm, y1: glyph.heightMm };
    const manual = opts.manualCuts.filter((c) => c.glyphIndex === glyphIndex);

    // Manual cuts are honoured first: they pre-split the root rect.
    let nodes: Node[] = [{ rect: root }];
    for (const mc of manual) {
      const next: Node[] = [];
      for (const node of nodes) {
        const lo = mc.axis === 'x' ? node.rect.x0 : node.rect.y0;
        const hi = mc.axis === 'x' ? node.rect.x1 : node.rect.y1;
        const atLocal = mc.atMm;
        if (atLocal <= lo || atLocal >= hi) {
          next.push(node);
          continue;
        }
        const a: Rect = { ...node.rect };
        const b: Rect = { ...node.rect };
        if (mc.axis === 'x') {
          a.x1 = atLocal;
          b.x0 = atLocal;
        } else {
          a.y1 = atLocal;
          b.y0 = atLocal;
        }
        next.push({ rect: a }, { rect: b });
        const score = scoreSeam(glyph, mc.axis, (mc.axis === 'x' ? glyph.minX : glyph.minY) + atLocal, opts.ledPaths?.get(glyphIndex));
        cuts.push({
          id: cutId++,
          glyphIndex,
          axis: mc.axis,
          atMm: (mc.axis === 'x' ? glyph.minX : glyph.minY) + atLocal,
          connector:
            mc.connector ??
            chooseConnector({
              environment: opts.environment,
              flushMount: opts.flushMount,
              removable: false,
              thicknessMm: score.minStrokeMm,
              seamLengthMm: score.seamLengthMm,
              hollow: opts.hollow ?? false,
            }),
          manual: true,
          score,
        });
      }
      nodes = next;
    }

    // Recursive cost-based subdivision until every node fits the bed.
    const queue: Node[] = [...nodes];
    const leaves: Node[] = [];
    let guard = 0;
    while (queue.length > 0) {
      guard += 1;
      if (guard > 63) {
        warnings.push(`Letter ${glyph.char}: too many pieces needed — try a bigger printer or smaller letters.`);
        leaves.push(...queue);
        break;
      }
      const node = queue.shift()!;
      const w = node.rect.x1 - node.rect.x0;
      const h = node.rect.y1 - node.rect.y0;
      const fit = fits(w, h);
      if (fit.ok) {
        leaves.push(node);
        continue;
      }
      oversize = true;
      // Candidate axes: any axis that exceeds the bed in both orientations.
      const axes: Array<'x' | 'y'> = [];
      if (w > opts.usable.x && w > opts.usable.y) axes.push('x');
      if (h > opts.usable.x && h > opts.usable.y) axes.push('y');
      if (axes.length === 0) axes.push(w >= h ? 'x' : 'y');

      let best: { axis: 'x' | 'y'; atLocal: number; score: SeamScore } | null = null;
      // Two windows: the middle third first (ENG §2.2); if every candidate
      // there is hard-rejected (e.g. a counter fills the middle), scan the
      // whole span before ever falling back to a warned middle cut.
      for (const windowFrac of [1 / 6, 0.5]) {
        if (best) break;
        for (const axis of axes) {
          const span = axis === 'x' ? w : h;
          const start = axis === 'x' ? node.rect.x0 : node.rect.y0;
          const mid = start + span / 2;
          const candidates = new Set<number>();
          candidates.add(mid);
          for (let d = -span * windowFrac; d <= span * windowFrac; d += 5) {
            candidates.add(mid + d);
          }
          // Snap to glyph vertices inside the window (cornerSnap candidates).
          for (const ring of glyph.rings) {
            for (const [x, y] of ring.points) {
              const v = (axis === 'x' ? x - glyph.minX : y - glyph.minY);
              if (Math.abs(v - mid) <= span * windowFrac) candidates.add(v);
            }
          }
          const segment: [number, number] =
            axis === 'x'
              ? [glyph.minY + node.rect.y0, glyph.minY + node.rect.y1]
              : [glyph.minX + node.rect.x0, glyph.minX + node.rect.x1];
          for (const atLocal of candidates) {
            if (atLocal <= start || atLocal >= start + span) continue;
            const atAbs = (axis === 'x' ? glyph.minX : glyph.minY) + atLocal;
            if (seamRejection(glyph, axis, atAbs, opts.depthMm, segment)) continue;
            const score = scoreSeam(glyph, axis, atAbs, opts.ledPaths?.get(glyphIndex));
            if (!best || score.cost < best.score.cost) best = { axis, atLocal, score };
          }
        }
      }
      if (!best) {
        // No clean seam: fall back to the middle cut and say so (ENG §2.2
        // contract — a warning, never a silent bad seam).
        const axis = axes[0]!;
        const start = axis === 'x' ? node.rect.x0 : node.rect.y0;
        const span = axis === 'x' ? w : h;
        best = {
          axis,
          atLocal: start + span / 2,
          score: scoreSeam(glyph, axis, (axis === 'x' ? glyph.minX : glyph.minY) + start + span / 2, opts.ledPaths?.get(glyphIndex)),
        };
        warnings.push(
          `Letter ${glyph.char}: no perfect seam — the cut at ${Math.round(best.atLocal)} mm was the least-bad spot. Check it in the cut editor.`,
        );
      }
      const a: Rect = { ...node.rect };
      const b: Rect = { ...node.rect };
      if (best.axis === 'x') {
        a.x1 = best.atLocal;
        b.x0 = best.atLocal;
      } else {
        a.y1 = best.atLocal;
        b.y0 = best.atLocal;
      }
      queue.push({ rect: a }, { rect: b });
      const connector = chooseConnector({
        environment: opts.environment,
        flushMount: opts.flushMount,
        removable: false,
        thicknessMm: best.score.minStrokeMm,
        seamLengthMm: best.score.seamLengthMm,
        hollow: opts.hollow ?? false,
      });
      if (connector === 'none') {
        warnings.push(
          `Letter ${glyph.char}: one seam is glue-only — no connector fits it safely. Cure it flat on the back plate.`,
        );
      }
      cuts.push({
        id: cutId++,
        glyphIndex,
        axis: best.axis,
        atMm: (best.axis === 'x' ? glyph.minX : glyph.minY) + best.atLocal,
        connector,
        manual: false,
        score: best.score,
      });
    }

    for (const leaf of leaves) {
      const w = leaf.rect.x1 - leaf.rect.x0;
      const h = leaf.rect.y1 - leaf.rect.y0;
      const fit = fits(w, h);
      const area = areaInRect(glyph, {
        x0: glyph.minX + leaf.rect.x0,
        y0: glyph.minY + leaf.rect.y0,
        x1: glyph.minX + leaf.rect.x1,
        y1: glyph.minY + leaf.rect.y1,
      });
      const volume = area * opts.depthMm;
      piecesVolume += volume;
      pieces.push({
        number: pieces.length + 1,
        glyphIndex,
        char: glyph.char,
        rect: leaf.rect,
        widthMm: w,
        heightMm: h,
        areaMm2: area,
        volumeMm3: volume,
        rotated: fit.rotated,
        isFitTest: false,
      });
    }
  });

  // Print order (R20): fit-test piece first, then largest first. The
  // fit-test piece is a real piece of the sign (the smallest, cheapest to
  // reprint) — plate #1 always carries a joint + strip fit test (R19).
  const order = [...pieces].sort((a, b) => b.areaMm2 - a.areaMm2);
  const fitTest = [...pieces].sort((a, b) => a.areaMm2 - b.areaMm2)[0];
  const ordered: Piece[] = [];
  if (fitTest) ordered.push(fitTest);
  for (const piece of order) if (piece !== fitTest) ordered.push(piece);
  ordered.forEach((piece, i) => {
    piece.number = i + 1;
    piece.isFitTest = i === 0;
  });

  const volumeErrorPct =
    sourceVolume > 0 ? ((piecesVolume - sourceVolume) / sourceVolume) * 100 : 0;

  return {
    pieces: ordered,
    cuts,
    warnings,
    oversize,
    volumeErrorPct,
    sourceVolumeMm3: sourceVolume,
    piecesVolumeMm3: piecesVolume,
    planKey: opts.planKey,
  };
}
