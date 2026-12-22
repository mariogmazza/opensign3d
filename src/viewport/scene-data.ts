/**
 * scene-data — pure conversions from app data to friendly-3D scene items
 * (Wave 7). Every number here comes from the same engines the checks use;
 * the scenes draw REAL positions or nothing. Coordinate spaces, verified
 * against the sources:
 *
 * - DisplayGlyph meshes are GLYPH-LOCAL (x 0..widthMm, y 0..heightMm,
 *   z 0..depthMm); the viewport offsets them by glyph minX/minY.
 * - led pathPoints, wireHole: SIGN space (layout.ts adds glyph.minX/minY).
 * - power psuPos + branches: SIGN space (power.ts).
 * - weather drainsPerGlyph points: SIGN space (weatherproof.ts scans
 *   glyph.minX..minX+widthMm).
 * - plan cuts atMm: SIGN space along the cut axis (planner/bedplate).
 */
import { FACE_T_MM } from '../kernel/part-set';
import type { LedProduct } from '../led/products';
import type { GlyphLedLayout } from '../led/layout';
import type { PowerPlan } from '../led/power';
import type { WeatherResolution } from '../weather/weatherproof';
import type { SplitPlan } from '../splitting/planner';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** The z the emitter CENTRE sits at, using the same constants the old
 *  FIG. 3 section plate used: strip/module on the base (z = baseMm,
 *  centre = baseMm + height/2); neon tube in its face groove (top of
 *  the tube flush with the diffuser inner face). */
export function emitterCentreZ(product: LedProduct, depthMm: number, baseMm: number): number {
  if (product.kind === 'neon') return depthMm - FACE_T_MM - product.heightMm / 2;
  return baseMm + product.heightMm / 2;
}

/** Room for the light to spread: diffuser inner face minus emitter top —
 *  the exact formula the section plate drew as "LIGHT ROOM". */
export function lightRoomMm(product: LedProduct, depthMm: number, baseMm: number): number {
  const diffuserZ = depthMm - FACE_T_MM;
  const emitterZ0 = product.kind === 'neon' ? depthMm - FACE_T_MM - product.heightMm : baseMm;
  const top = emitterZ0 + (product.kind === 'neon' ? 0 : product.heightMm);
  return Math.max(0, diffuserZ - top);
}

export interface LedScene {
  /** Glowing points on the glyph's real LED path (sign space x/y,
   *  z = emitter centre), deterministically stride-sampled. */
  points: Vec3[];
  /** Points in the full real path before sampling. */
  totalPoints: number;
  emitterZ: number;
  isNeon: boolean;
}

const MAX_LED_POINTS = 420;

export function ledScenePoints(
  glyph: GlyphLedLayout,
  product: LedProduct,
  depthMm: number,
  baseMm: number,
): LedScene {
  const z = emitterCentreZ(product, depthMm, baseMm);
  const src = glyph.pathPoints;
  const stride = Math.max(1, Math.ceil(src.length / MAX_LED_POINTS));
  const points: Vec3[] = [];
  src.forEach(([x, y], i) => {
    if (i % stride === 0) points.push({ x, y, z });
  });
  return { points, totalPoints: src.length, emitterZ: z, isNeon: product.kind === 'neon' };
}

/** The green wire out of a letter: from the real wire hole (sign space)
 *  straight through the back (z 0 → −length). */
export function wireOutRun(
  glyph: GlyphLedLayout,
  lengthMm = 34,
): { from: Vec3; to: Vec3; diameterMm: number } | null {
  if (!glyph.wireHole) return null;
  return {
    from: { x: glyph.wireHole.x, y: glyph.wireHole.y, z: 0 },
    to: { x: glyph.wireHole.x, y: glyph.wireHole.y, z: -lengthMm },
    diameterMm: glyph.wireHole.diameterMm,
  };
}

export interface WireRunItem {
  glyphIndex: number;
  char: string;
  from: Vec3;
  to: Vec3;
  fuseA: number;
  isGland: boolean;
}

export interface PsuBoxItem {
  centre: Vec3;
  /** [x, y, z] size in mm — the real brick dims from the PSU library. */
  dims: [number, number, number];
  watts: number;
}

export interface WiringScene {
  runs: WireRunItem[];
  psu: PsuBoxItem;
  /** The one fuse size when every branch agrees, else null. */
  commonFuseA: number | null;
}

export function wiringScene(
  power: PowerPlan,
  glyphs: GlyphLedLayout[],
  glandGlyphIndex: number | null,
  depthMm: number,
  psuLocation: 'inside-largest-letter' | 'external' | 'remote',
): WiringScene {
  const [bw, bh, bt] = power.psu.dims;
  const inside = psuLocation === 'inside-largest-letter';
  const psu: PsuBoxItem = {
    centre: {
      x: power.psuPos.x,
      y: power.psuPos.y,
      z: inside ? depthMm / 2 : -bt / 2 - 4,
    },
    dims: [bw, bh, bt],
    watts: power.psu.watts,
  };
  const runs: WireRunItem[] = [];
  for (const b of power.branches) {
    const hole = glyphs[b.glyphIndex]?.wireHole;
    if (!hole) continue;
    runs.push({
      glyphIndex: b.glyphIndex,
      char: b.char,
      from: { x: psu.centre.x, y: psu.centre.y, z: psu.centre.z },
      to: { x: hole.x, y: hole.y, z: 0 },
      fuseA: b.fuseA,
      isGland: glandGlyphIndex === b.glyphIndex,
    });
  }
  const fuses = [...new Set(runs.map((r) => r.fuseA))];
  return { runs, psu, commonFuseA: fuses.length === 1 ? fuses[0]! : null };
}

export interface WeatherScene {
  drains: Array<Vec3 & { glyphIndex: number; diameterMm: number }>;
  /** Gland cylinder position: under the gland glyph at its wire hole. */
  gland: { pos: Vec3; glyphIndex: number } | null;
}

export function weatherScene(
  weather: WeatherResolution,
  glyphs: GlyphLedLayout[],
): WeatherScene {
  const drains: WeatherScene['drains'] = [];
  weather.drainsPerGlyph.forEach((list, glyphIndex) => {
    for (const d of list) drains.push({ x: d.x, y: d.y, z: 0, glyphIndex, diameterMm: d.diameterMm });
  });
  let gland: WeatherScene['gland'] = null;
  if (weather.glandGlyphIndex != null) {
    const hole = glyphs[weather.glandGlyphIndex]?.wireHole;
    if (hole) {
      gland = { pos: { x: hole.x, y: hole.y, z: -7 }, glyphIndex: weather.glandGlyphIndex };
    }
  }
  return { drains, gland };
}

export interface CutPlaneItem {
  glyphIndex: number;
  axis: 'x' | 'y';
  /** Cut position, sign space along the axis. */
  atMm: number;
  /** The glyph's bounds (sign space) the plane spans. */
  minX: number;
  minY: number;
  widthMm: number;
  heightMm: number;
}

export function cutPlanes(
  plan: SplitPlan,
  glyphs: Array<{ minX: number; minY: number; widthMm: number; heightMm: number }>,
): CutPlaneItem[] {
  return plan.cuts.map((c) => {
    const g = glyphs[c.glyphIndex]!;
    return {
      glyphIndex: c.glyphIndex,
      axis: c.axis,
      atMm: c.atMm,
      minX: g.minX,
      minY: g.minY,
      widthMm: g.widthMm,
      heightMm: g.heightMm,
    };
  });
}

/** Piece numbers per glyph, for the split-view legend chips. */
export function pieceNumbersByGlyph(plan: SplitPlan): Map<number, number[]> {
  const map = new Map<number, number[]>();
  for (const pc of plan.pieces) {
    const list = map.get(pc.glyphIndex) ?? [];
    list.push(pc.number);
    map.set(pc.glyphIndex, list);
  }
  return map;
}

/**
 * A short straight SAMPLE of the selected product at real scale (Wave 7B):
 * a 120 mm run with LED dots at the real pitch (modules: chunky blocks
 * at module pitch), cut marks at the real cutEveryMm. Positions are
 * sample-local mm, x along the run, y across, z up from the strip base.
 */
export interface StripSample {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  isModule: boolean;
  isNeon: boolean;
  /** Emitter centres along the run (x), mm. */
  emitterXs: number[];
  /** Cut-mark positions along the run (x), mm (strip/neon only). */
  cutXs: number[];
}

export function stripSample(product: LedProduct, lengthMm = 120): StripSample {
  const emitterXs: number[] = [];
  const cutXs: number[] = [];
  if (product.kind === 'module') {
    const pitch = product.modulePitchMm ?? 110;
    for (let x = pitch / 2; x < lengthMm; x += pitch) emitterXs.push(x);
  } else if (product.kind === 'neon') {
    // A neon tube glows along its whole length — no dots, no cut marks
    // on the tube itself (it is cut to length, not at intervals).
    void emitterXs;
  } else {
    const pitch = 1000 / product.ledsPerM;
    for (let x = pitch / 2; x < lengthMm; x += pitch) emitterXs.push(x);
    for (let x = product.cutEveryMm; x < lengthMm; x += product.cutEveryMm) cutXs.push(x);
  }
  return {
    lengthMm,
    widthMm: product.widthMm,
    heightMm: product.heightMm,
    isModule: product.kind === 'module',
    isNeon: product.kind === 'neon',
    emitterXs,
    cutXs,
  };
}
