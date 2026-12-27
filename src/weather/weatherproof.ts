/**
 * weatherproof (TECH-PLAN §2 module 8 / ENG §4) — profiles as parameters,
 * framework-free, no DOM.
 *
 * Every weather delta in the app is a number from this table — there is
 * no scattered `if (outdoor)` in geometry code. The kernel consumes the
 * resolved plan (drains / gland / gasket / screws per glyph); the checks
 * (WP-01…06) consume the same plan plus the kernel's witness outcomes.
 *
 * Honesty constraint (ENG §4): profiles target a *design intent*
 * comparable to IP54 (sheltered) / IP65 (exposed) practice. Nothing in
 * this module — or anywhere in the app — claims a certified IP rating
 * for the finished sign.
 */
import type { GlyphLayout, Ring } from '../text-layout/layout';
import { lineWidthMm, quantiseWallMm, type Material } from '../data/materials';

export type Environment = 'indoor' | 'sheltered' | 'exposed';

export interface WeatherProfile {
  id: Environment;
  /** Weep holes per letter (ENG §4.1). Exposed adds 1 per 300 mm width. */
  drainHoles: number;
  drainDiaMm: number;
  /** Cable gland boss at the sign exit (ENG §4.2). */
  glandBoss: boolean;
  /** Face gasket groove + cord, screw-fastened face (ENG §4.2). */
  faceGasket: boolean;
  seamSeal: 'none' | 'rear-only' | 'full';
  vents: 'open' | 'none' | 'membrane';
  /** Wall floor in whole extrusion lines (ENG §4.1) — water wicks
   *  along layer lines below it, so outdoors this floor is a block. */
  minWallLines: number;
  /** Drains only work with a gap behind the sign (ENG §4.2 mounting). */
  standoffMinMm: number;
}

export const WEATHER_PROFILES: Record<Environment, WeatherProfile> = {
  indoor: {
    id: 'indoor',
    drainHoles: 0,
    drainDiaMm: 0,
    glandBoss: false,
    faceGasket: false,
    seamSeal: 'none',
    vents: 'open',
    minWallLines: 4,
    standoffMinMm: 0,
  },
  sheltered: {
    id: 'sheltered',
    drainHoles: 1,
    drainDiaMm: 3,
    glandBoss: true,
    faceGasket: true,
    seamSeal: 'rear-only',
    vents: 'none',
    minWallLines: 5,
    standoffMinMm: 10,
  },
  exposed: {
    id: 'exposed',
    drainHoles: 2,
    drainDiaMm: 4,
    glandBoss: true,
    faceGasket: true,
    seamSeal: 'full',
    vents: 'membrane',
    minWallLines: 6,
    standoffMinMm: 10,
  },
};

export function weatherProfile(env: Environment): WeatherProfile {
  return WEATHER_PROFILES[env] ?? WEATHER_PROFILES.indoor;
}

/** Gland boss dimensions (ENG §4.2): OD 20 mm, 6 mm proud of the base's
 *  outer face, through-hole Ø12.5 for a PG7 gland (PG7 ≠ M12×1.5 — one standard, dossier R11). */
export const GLAND = { odMm: 20, heightMm: 6, holeMm: 12.5, solidRingMm: 3 } as const;

/** Gasket groove (ENG §4.2): 3.2 wide × 1.6 deep in the shell rim. The
 *  groove plus a land each side needs a 4 mm wall — so a gasket profile
 *  raises the wall floor to 4 mm (the spec's own numbers force this;
 *  its §4.1 line-count floor alone would leave a 2.4 mm wall the
 *  groove cannot fit in). */
export const GASKET = { grooveWidthMm: 3.2, grooveDepthMm: 1.6, cordHeightMm: 2, wallMinMm: 4 } as const;

/**
 * The wall the whole pipeline must agree on: the LED layout computes
 * clear widths against (stroke − 2·wall), the kernel builds that wall,
 * PR-05 checks it. One resolver, used by all three (derived.ts).
 */
export function resolveWallMm(env: Environment, mat: Material, nozzleMm: number): number {
  const profile = weatherProfile(env);
  let want = mat.adhesion.defaultWallMm;
  const lineFloor = profile.minWallLines * lineWidthMm(mat, nozzleMm);
  want = Math.max(want, lineFloor);
  if (profile.faceGasket) want = Math.max(want, GASKET.wallMinMm);
  return quantiseWallMm(mat, nozzleMm, want);
}

/** Drain count for one letter (ENG §4.2: exposed = 2, or 1 per 300 mm). */
export function drainCountFor(profile: WeatherProfile, glyphWidthMm: number): number {
  if (profile.drainHoles === 0) return 0;
  if (profile.id === 'exposed') {
    return Math.max(profile.drainHoles, Math.ceil(glyphWidthMm / 300));
  }
  return profile.drainHoles;
}

/* ---------------- low-point search (ENG §4.2 drainage) ---------------- */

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

function distToRings(x: number, y: number, rings: Ring[]): number {
  let best = Infinity;
  for (const ring of rings) {
    const pts = ring.points;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]!;
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      let t = len2 > 0 ? ((x - x1) * dx + (y - y1) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (d < best) best = d;
    }
  }
  return best;
}

export interface DrainPoint {
  x: number;
  y: number;
  diameterMm: number;
}

export interface PieceRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Plan one letter's weep holes: the letter's TRUE low points — interior
 * points (gravity = design orientation, y-up) with enough solid around
 * the hole, lowest first. Rules (ENG §4.2 + §3.5): ≥ 15 mm from the
 * wire hole (gravity and drainage share the low point — keep them
 * apart), ≥ 25 mm between drains, and never on a split seam: a point
 * must sit ≥ 8 mm inside its piece on every side that is a cut, so the
 * hole always lands whole in one printed piece.
 * Returns fewer points than requested when the letter has no valid
 * low point — the caller turns that into WP-02, never a fake hole.
 */
export function planGlyphDrains(
  glyph: GlyphLayout,
  wireHole: { x: number; y: number } | null,
  pieces: PieceRect[],
  profile: WeatherProfile,
): DrainPoint[] {
  const want = drainCountFor(profile, glyph.widthMm);
  if (want === 0) return [];
  const r = profile.drainDiaMm / 2;
  const step = 2;
  interface Cand {
    x: number;
    y: number;
    clearance: number;
  }
  const cands: Cand[] = [];
  for (let y = glyph.minY + step; y < glyph.minY + glyph.heightMm; y += step) {
    for (let x = glyph.minX + step; x < glyph.minX + glyph.widthMm; x += step) {
      if (!pointInRings(x, y, glyph.rings)) continue;
      const clearance = distToRings(x, y, glyph.rings);
      if (clearance < r + 1.5) continue;
      if (wireHole && Math.hypot(x - wireHole.x, y - wireHole.y) < 15) continue;
      // Seam guard: the point's piece must contain the hole with margin.
      const lx = x - glyph.minX;
      const ly = y - glyph.minY;
      const piece = pieces.find(
        (pc) => lx >= pc.x0 - 1e-6 && lx <= pc.x1 + 1e-6 && ly >= pc.y0 - 1e-6 && ly <= pc.y1 + 1e-6,
      );
      if (piece) {
        const cutEdges: Array<[number, boolean]> = [
          [lx - piece.x0, piece.x0 > 0.01],
          [piece.x1 - lx, piece.x1 < glyph.widthMm - 0.01],
          [ly - piece.y0, piece.y0 > 0.01],
          [piece.y1 - ly, piece.y1 < glyph.heightMm - 0.01],
        ];
        if (cutEdges.some(([d, isCut]) => isCut && d < r + 8)) continue;
      }
      cands.push({ x, y, clearance });
    }
  }
  // Lowest first; at the same height, the roomiest point wins.
  cands.sort((a, b) => a.y - b.y || b.clearance - a.clearance);
  const picked: DrainPoint[] = [];
  for (const c of cands) {
    if (picked.length >= want) break;
    if (picked.some((d) => Math.hypot(d.x - c.x, d.y - c.y) < 25)) continue;
    picked.push({ x: c.x, y: c.y, diameterMm: profile.drainDiaMm });
  }
  return picked;
}

/* ---------------- face screw points (ENG §4.2, WP-04) ---------------- */

export interface ScrewPoint {
  x: number;
  y: number;
}

/**
 * Candidate face-screw points on the shell's wall centreline: vertices
 * of the glyph's largest ring, stepped ≥ 45 mm of perimeter apart,
 * nudged half a wall toward the glyph centroid. The kernel witness-
 * probes each one (≥ 75 % of the pilot cylinder inside the shell) —
 * a point that fails is dropped there, never faked here.
 */
export function planScrewPoints(glyph: GlyphLayout, wallMm: number, max = 6): ScrewPoint[] {
  let outer: Ring | null = null;
  let outerArea = -1;
  for (const ring of glyph.rings) {
    let a = 0;
    const pts = ring.points;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]!;
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      a += x1 * y2 - x2 * y1;
    }
    if (Math.abs(a / 2) > outerArea) {
      outerArea = Math.abs(a / 2);
      outer = ring;
    }
  }
  if (!outer || outer.points.length < 3) return [];
  const cx = glyph.minX + glyph.widthMm / 2;
  const cy = glyph.minY + glyph.heightMm / 2;
  const pts = outer.points;
  const out: ScrewPoint[] = [];
  let travelled = 0;
  let sinceLast = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    travelled += Math.hypot(x2 - x1, y2 - y1);
    sinceLast += Math.hypot(x2 - x1, y2 - y1);
    if (sinceLast < 45) continue;
    // Candidate at this vertex, nudged toward the centroid by wall/2.
    const dx = cx - x1;
    const dy = cy - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const px = x1 + (dx / len) * (wallMm / 2);
    const py = y1 + (dy / len) * (wallMm / 2);
    if (out.some((s) => Math.hypot(s.x - px, s.y - py) < 35)) continue;
    out.push({ x: px, y: py });
    sinceLast = 0;
    if (out.length >= max) break;
  }
  void travelled;
  return out;
}

/* ---------------- the resolved plan the pipeline shares ---------------- */

export interface WeatherResolution {
  profile: WeatherProfile;
  /** The wall every engine agreed on (see resolveWallMm). */
  wallMm: number;
  drainsPerGlyph: DrainPoint[][];
  /** Glyph hosting the cable gland boss (the cable-exit letter). */
  glandGlyphIndex: number | null;
  screwPointsPerGlyph: ScrewPoint[][];
  totalDrains: number;
}

export function resolveWeather(args: {
  env: Environment;
  mat: Material;
  nozzleMm: number;
  glyphs: GlyphLayout[];
  wireHoles: Array<{ x: number; y: number } | null>;
  piecesPerGlyph: PieceRect[][];
  cableExitLetterIndex: number;
}): WeatherResolution {
  const profile = weatherProfile(args.env);
  const wallMm = resolveWallMm(args.env, args.mat, args.nozzleMm);
  const drainsPerGlyph = args.glyphs.map((g, i) =>
    planGlyphDrains(g, args.wireHoles[i] ?? null, args.piecesPerGlyph[i] ?? [], profile),
  );
  const glandGlyphIndex =
    profile.glandBoss && args.glyphs.length > 0
      ? Math.min(Math.max(0, args.cableExitLetterIndex), args.glyphs.length - 1)
      : null;
  const screwPointsPerGlyph = profile.faceGasket
    ? args.glyphs.map((g) => planScrewPoints(g, wallMm))
    : args.glyphs.map(() => []);
  return {
    profile,
    wallMm,
    drainsPerGlyph,
    glandGlyphIndex,
    screwPointsPerGlyph,
    totalDrains: drainsPerGlyph.reduce((s, d) => s + d.length, 0),
  };
}
