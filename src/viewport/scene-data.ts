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
import { FACE_T_MM, type KitPart, type PartRole } from '../kernel/part-set';
import type { BuiltMesh } from '../kernel/build-solid';
import { material } from '../data/materials';
import type { DiffusionVerdict } from '../led/layout';
import { PRINTERS, resolvePrinter, usableBed, type Printer } from '../data/printers';
import { planSplits, type ConnectorId, type ManualCut } from '../splitting/planner';
import type { GlyphLayout } from '../text-layout/layout';
import { shelfPack, type PackedPiece } from '../ui/shelf-pack';

/** Same union as project.lightingMode (kept local so this module does
 *  not import the state layer). */
export type GlowMode = 'front' | 'front-sides' | 'sides' | 'halo' | 'neon' | 'none';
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

/* ================= Wave 8A: finishes, parts stage, night glow ================= */

/** §2.3 finish: the single source is the Material.finish field in
 *  data/materials.ts (Wave 8B — 8A hard-coded the same values here).
 *  Roughness is an illustrative render parameter; lightBoost scales
 *  the stage key light so glossy actually glints:
 *  1 + (0.55 − roughness) × 0.6 (§5.1). */
export interface Finish {
  label: string;
  roughness: number;
  lightBoost: number;
}

export function finishFor(materialId: string): Finish {
  const f = material(materialId).finish;
  return { label: f.label, roughness: f.roughness, lightBoost: 1 + (0.55 - f.roughness) * 0.6 };
}

/** §1.2/§5.1 verdict → hot-spot strength table (one table, both steps). */
export function spotStrengthForVerdict(verdict: DiffusionVerdict): number {
  return verdict === 'even' ? 0 : verdict === 'scallop' ? 0.35 : 0.85;
}

export interface NightGlowPlan {
  /** False only for lightingMode 'none' — the night toggle disables. */
  enabled: boolean;
  /** Emissive intensity multiplier for face parts (colour = face colour). */
  faceEmissive: number;
  /** Emissive colour for faces (neon approximates the tube colour). */
  faceColor: string;
  shellEmissive: number;
  shellColor: string;
  /** Halo mode: warm point light + wall plane behind the sign. */
  haloLight: boolean;
  /** Hot-spot layer strength from the diffusion verdict (0 = uniform). */
  spotStrength: number;
  /** Real LED pitch the spot layer is drawn at, mm. */
  spotPitchMm: number;
}

/** §5.1 night glow plan — pure mapping from lighting mode + colours +
 *  the LED engine's real diffusion prediction. */
export function nightGlow(
  mode: GlowMode,
  colors: { face: string; shell: string },
  diffusion: { verdict: DiffusionVerdict; pMm: number },
): NightGlowPlan {
  const base: NightGlowPlan = {
    enabled: true,
    faceEmissive: 0,
    faceColor: colors.face,
    shellEmissive: 0,
    shellColor: colors.shell,
    haloLight: false,
    spotStrength: spotStrengthForVerdict(diffusion.verdict),
    spotPitchMm: diffusion.pMm,
  };
  switch (mode) {
    case 'front':
      return { ...base, faceEmissive: 0.85 };
    case 'front-sides':
      return { ...base, faceEmissive: 0.85, shellEmissive: 0.25 };
    case 'sides':
      return { ...base, shellEmissive: 0.7 };
    case 'halo':
      return { ...base, faceEmissive: 0.03, shellEmissive: 0.03, haloLight: true };
    case 'neon':
      return { ...base, faceEmissive: 0.5, faceColor: '#FF6B57' };
    case 'none':
      return { ...base, enabled: false, spotStrength: 0 };
  }
}

/** §6.1: which printOrders are visible at timeline position t (0..1).
 *  t=0 → ∅; t=1 → all; t=k/N → exactly printOrders 1..k. */
export function timelineVisibility(parts: KitPart[], t: number): Set<number> {
  const n = parts.length;
  const clamped = Math.min(1, Math.max(0, t));
  const k = Math.floor(clamped * n + 1e-9);
  const out = new Set<number>();
  for (const p of parts) if (p.printOrder <= k) out.add(p.printOrder);
  return out;
}

/** §5.2: exactly the part ids belonging to one planner piece. */
export function focusParts(parts: KitPart[], pieceNumber: number): string[] {
  return parts.filter((p) => p.pieceNumber === pieceNumber).map((p) => p.id);
}

/** §5.2 joints row: only the connector parts. */
export function connectorPartIds(parts: KitPart[]): string[] {
  return parts.filter((p) => p.role === 'connector').map((p) => p.id);
}

/** Per-role stage colours (§2 of the 8A brief): project colours by
 *  role; gasket is TPU amber, connectors the coral accent. */
export function partColorFor(role: PartRole, colors: { face: string; shell: string; base: string }): string {
  switch (role) {
    case 'face':
      return colors.face;
    case 'shell':
      return colors.shell;
    case 'base':
      return colors.base;
    case 'gasket':
      return '#FFB020';
    case 'connector':
      return '#FF6B57';
  }
}

/** Glyph-local bounds of a kernel mesh (min corner + size), mm. */
export function meshBoundsMm(mesh: BuiltMesh): { min: [number, number, number]; size: [number, number, number] } {
  const stride = mesh.numProp;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const n = mesh.vertProperties.length / stride;
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) {
      const v = mesh.vertProperties[i * stride + a]!;
      if (v < min[a]!) min[a] = v;
      if (v > max[a]!) max[a] = v;
    }
  }
  if (!Number.isFinite(min[0])) return { min: [0, 0, 0], size: [0, 0, 0] };
  return { min, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

/* ---- Parts stage spec (plain data; Scene3D turns it into meshes) ---- */

export interface PartRenderItem {
  id: string;
  role: PartRole;
  mesh: BuiltMesh;
  glyphMin: [number, number];
  color: string;
  /** Material roughness (finish table; face gets +0.05 in the builder). */
  roughness: number;
  /** Emissive colour used when the state's emissiveIntensity > 0. */
  emissiveColor: string;
}

export interface PartRenderState {
  opacity: number;
  visible: boolean;
  emissiveIntensity: number;
  /** Extra +Z offset: build-timeline drop-in (18 → 0 while animating). */
  dropZ: number;
  /** Extra +Z offset: the Step 5 faces-lift inspection pose. */
  liftZ: number;
}

export interface PartsSceneData {
  /** Identity of the part set + colours + finish + night texture.
   *  Changes → geometry rebuild. Focus/timeline/night-emissive changes
   *  keep the same buildKey and are applied as material writes only. */
  buildKey: string;
  items: PartRenderItem[];
  states: Record<string, PartRenderState>;
  /** Camera framing override (piece focus): sign-space centre + radius. */
  frameBox: { cx: number; cy: number; radius: number } | null;
  /** Night hot-spot canvas (sign-space UVs), or null in day mode. */
  glowCanvas: HTMLCanvasElement | null;
  haloLight: boolean;
}

export interface PartsSceneOptions {
  colors: { face: string; shell: string; base: string };
  finish: Finish;
  /** Focus intent (§0.2) — dims everything not focused to 0.15. */
  focus:
    | { kind: 'none' }
    | { kind: 'piece'; pieceNumber: number }
    | { kind: 'connectors' }
    | { kind: 'parts'; partIds: string[] }
    | { kind: 'glyph'; glyphIndex: number };
  /** Opacity for non-focused parts (default 0.15; §6.2 seams use 0.4). */
  dimOpacity?: number;
  /** Timeline: visible printOrders (§6.1); null = everything visible. */
  visibleOrders?: Set<number> | null;
  /** Newest visible printOrder — the one that drops in (§6.1). */
  newestOrder?: number | null;
  /** Drop-in progress 0..1 for the newest part (1 = settled). */
  dropT?: number;
  /** Problem parts (§5.2): coral emissive tint even when unfocused. */
  problemIds?: Set<string>;
  /** Night plan (§5.1) when stageNight is on, else null. */
  night?: NightGlowPlan | null;
  glowCanvas?: HTMLCanvasElement | null;
  /** Step 5 faces-lift: faces float +34mm and go translucent. */
  faceLifted?: boolean;
}

/**
 * Build the plain-data parts scene for Steps 5–6: parts in ASSEMBLED
 * positions (world = glyphMin offset; preRotZ is the bed pose and is
 * never applied here). Pure — the same inputs always give the same
 * spec, and focus/timeline changes only touch `states`.
 */
// Mesh objects are immutable build results; weak identities avoid hashing large buffers
// on every focus or timeline update and do not retain obsolete geometry.
const meshIds = new WeakMap<BuiltMesh, number>();
let nextMeshId = 0;
function meshIdentity(mesh: BuiltMesh): number {
  let id = meshIds.get(mesh);
  if (id === undefined) {
    id = ++nextMeshId;
    meshIds.set(mesh, id);
  }
  return id;
}

export function buildPartsScene(parts: KitPart[], opts: PartsSceneOptions): PartsSceneData {
  const focusedIds: Set<string> | null =
    opts.focus.kind === 'piece'
      ? new Set(focusParts(parts, opts.focus.pieceNumber))
      : opts.focus.kind === 'connectors'
        ? new Set(connectorPartIds(parts))
        : opts.focus.kind === 'parts'
          ? new Set(opts.focus.partIds)
          : opts.focus.kind === 'glyph'
            ? new Set(parts.filter((pt) => pt.glyphIndex === (opts.focus as { glyphIndex: number }).glyphIndex).map((pt) => pt.id))
            : null;
  const dimOpacity = opts.dimOpacity ?? 0.15;
  const night = opts.night ?? null;
  const items: PartRenderItem[] = [];
  const states: Record<string, PartRenderState> = {};
  for (const part of parts) {
    const color = partColorFor(part.role, opts.colors);
    const problem = opts.problemIds?.has(part.id) ?? false;
    items.push({
      id: part.id,
      role: part.role,
      mesh: part.mesh,
      glyphMin: part.glyphMin,
      color,
      roughness: opts.finish.roughness + (part.role === 'face' ? 0.05 : 0),
      emissiveColor: problem && !night ? '#FF6B57' : color,
    });
    let opacity = focusedIds && !focusedIds.has(part.id) ? dimOpacity : 1;
    let emissiveIntensity = problem ? 0.45 : 0;
    if (night && night.enabled) {
      if (part.role === 'face') {
        emissiveIntensity = Math.max(emissiveIntensity, night.faceEmissive);
      } else if (part.role === 'shell') {
        emissiveIntensity = Math.max(emissiveIntensity, night.shellEmissive);
      }
    }
    const lifted = !!opts.faceLifted && part.role === 'face';
    if (lifted && !focusedIds) opacity = Math.min(opacity, 0.5);
    const isNewest =
      opts.visibleOrders != null && opts.newestOrder != null && part.printOrder === opts.newestOrder;
    const dropT = opts.dropT ?? 1;
    states[part.id] = {
      opacity: isNewest ? Math.min(opacity, dropT) : opacity,
      visible: opts.visibleOrders ? opts.visibleOrders.has(part.printOrder) : true,
      emissiveIntensity,
      dropZ: isNewest ? 18 * (1 - dropT) : 0,
      liftZ: lifted ? 34 : 0,
    };
  }
  // Neon night plan recolours the face emissive (tube approximation).
  if (night && night.enabled && night.faceColor !== opts.colors.face) {
    for (const item of items) if (item.role === 'face') item.emissiveColor = night.faceColor;
  }
  let frameBox: PartsSceneData['frameBox'] = null;
  if (focusedIds && focusedIds.size > 0) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const part of parts) {
      if (!focusedIds.has(part.id)) continue;
      const b = meshBoundsMm(part.mesh);
      x0 = Math.min(x0, part.glyphMin[0] + b.min[0]);
      y0 = Math.min(y0, part.glyphMin[1] + b.min[1]);
      x1 = Math.max(x1, part.glyphMin[0] + b.min[0] + b.size[0]);
      y1 = Math.max(y1, part.glyphMin[1] + b.min[1] + b.size[1]);
    }
    if (Number.isFinite(x0)) {
      frameBox = {
        cx: (x0 + x1) / 2,
        cy: (y0 + y1) / 2,
        radius: Math.max(x1 - x0, y1 - y0) / 2,
      };
    }
  }
  const buildKey = [
    parts.map((p) => [p.id, meshIdentity(p.mesh), ...p.glyphMin].join(':')).join(','),
    opts.colors.face,
    opts.colors.shell,
    opts.colors.base,
    opts.finish.roughness,
    night && night.enabled ? `night-${night.faceColor}` : 'day',
    opts.glowCanvas ? 'glow' : '',
    night?.haloLight ? 'halo' : '',
  ].join('|');
  return {
    buildKey,
    items,
    states,
    frameBox,
    glowCanvas: opts.glowCanvas ?? null,
    haloLight: !!night?.haloLight,
  };
}

/**
 * §5.1 hot-spot layer: a ≤512×512 canvas in SIGN space (Scene3D maps
 * it onto face parts with sign-space UVs). Base fill is mid-grey so
 * the face's emissive colour glows evenly; radial spots at the real
 * LED pitch brighten toward white with the verdict's strength.
 * Regenerate only when currentLed changes (caller memoises).
 */
export function makeGlowCanvas(
  widthMm: number,
  heightMm: number,
  pitchMm: number,
  strength: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || widthMm <= 0 || heightMm <= 0) return null;
  const scale = Math.min(512 / widthMm, 512 / heightMm);
  const w = Math.max(2, Math.round(widthMm * scale));
  const h = Math.max(2, Math.round(heightMm * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#B4B4B4';
  ctx.fillRect(0, 0, w, h);
  if (strength > 0 && pitchMm > 0) {
    const pitchPx = pitchMm * scale;
    const r = pitchPx * 0.62;
    for (let y = pitchPx / 2; y < h + r; y += pitchPx) {
      for (let x = pitchPx / 2; x < w + r; x += pitchPx) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(255,255,255,${strength})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  }
  return canvas;
}

/* ================= Wave 8B: Step 2 context scenes ================= */

/** §2.1 reference constants — the ONLY hard-coded dimensions allowed
 *  in Wave 8 UI code (spec §8 honesty rule): a standard interior door,
 *  an average-height person, and the mounting height of the sign's
 *  centre. They are stated on the wall caption, never hidden. */
export interface WallScene {
  signW: number;
  signH: number;
  doorW: 826;
  doorH: 2040;
  personH: 1700;
  /** Shoulder width of the silhouette, mm. */
  personW: 460;
  /** Height of the sign's vertical centre above the floor, mm. */
  mountCentreMm: 1500;
  ratioToDoor: number;
}

export function wallScene(layout: { widthMm: number; heightMm: number }): WallScene {
  return {
    signW: layout.widthMm,
    signH: layout.heightMm,
    doorW: 826,
    doorH: 2040,
    personH: 1700,
    personW: 460,
    mountCentreMm: 1500,
    ratioToDoor: layout.widthMm / 826,
  };
}

/** §2.2: the per-printer plans behind step-size's memo — the existing
 *  planner run per preset (plus the custom bed when one is set), kept
 *  whole so the bed scene and the card minis read the same SplitPlan
 *  the badges always promised. */
export function plansByPrinter(
  glyphs: GlyphLayout[],
  opts: {
    depthMm: number;
    environment: 'indoor' | 'sheltered' | 'exposed';
    flushMount: boolean;
    manualCuts: ManualCut[];
    customBed?: { x: number; y: number; z: number; margin: number; nozzle: number };
  },
): Map<string, SplitPlan> {
  const map = new Map<string, SplitPlan>();
  const printers: Printer[] = [...PRINTERS];
  if (opts.customBed) {
    printers.push(resolvePrinter({ printerId: 'custom', customBed: opts.customBed }));
  }
  for (const pr of printers) {
    const usable = usableBed(pr);
    map.set(
      pr.id,
      planSplits(glyphs, {
        usable: { x: usable.x, y: usable.y },
        depthMm: opts.depthMm,
        environment: opts.environment,
        flushMount: opts.flushMount,
        manualCuts: opts.manualCuts,
        planKey: '',
      }),
    );
  }
  return map;
}

export interface BedLoads {
  usable: { x: number; y: number };
  /** Total bed loads (bands) the plan needs on this printer. */
  bands: number;
  /** Packed pieces grouped by band (load index) — shelfPack output. */
  loads: PackedPiece[][];
}

/** §2.2: packed piece footprints for one printer, grouped by bed
 *  load, built on the SAME shelfPack the flat BedPlate draws — the
 *  3D bed and the flat plan can never disagree. */
export function bedLoads(plan: SplitPlan, printer: Printer): BedLoads {
  const usable = usableBed(printer);
  const { packed, bands } = shelfPack(plan, { x: usable.x, y: usable.y });
  const loads: PackedPiece[][] = Array.from({ length: bands }, () => []);
  for (const pp of packed) loads[pp.band]!.push(pp);
  return { usable: { x: usable.x, y: usable.y }, bands, loads };
}

export type ConnectorVisibility = 'back' | 'edge' | 'hidden';

/** §2.4 visibility table — where each connector shows on the sign:
 *  'back' sticks out of the back face, 'edge' shows only at the seam
 *  edge, 'hidden' leaves the back flat. ('none' cuts have no join.) */
const CONNECTOR_VISIBILITY: Record<ConnectorId, ConnectorVisibility | null> = {
  bridge: 'back',
  dovetail: 'back',
  tongue: 'edge',
  plug: 'edge',
  'flush-key': 'hidden',
  dowel: 'hidden',
  boss: 'hidden',
  none: null,
};

export function connectorVisibility(
  plan: SplitPlan,
): Array<{ cutId: number; connector: ConnectorId; visibility: ConnectorVisibility }> {
  const out: Array<{ cutId: number; connector: ConnectorId; visibility: ConnectorVisibility }> = [];
  for (const cut of plan.cuts) {
    const v = CONNECTOR_VISIBILITY[cut.connector];
    if (v) out.push({ cutId: cut.id, connector: cut.connector, visibility: v });
  }
  return out;
}

/* ---- Step 2 context scene specs (plain data for Scene3D) ---- */

export interface BedSlab {
  number: number;
  /** Usable-space position (mm from the usable area's min corner). */
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  isFitTest: boolean;
}

export interface BedSceneData {
  /** Full bed size (the dashed outline), mm. */
  bedX: number;
  bedY: number;
  usableX: number;
  usableY: number;
  /** Margin band width on each side, mm. */
  margin: number;
  slabs: BedSlab[];
}

export interface ConnectorSceneItem {
  id: string;
  mesh: BuiltMesh;
  glyphMin: [number, number];
  color: string;
}

/* ================= Wave 8C: Step 4 scenes, PSU/exit focus, buy anchors ================= */

export type EnvId = 'indoor' | 'sheltered' | 'exposed';

export interface ContextScene {
  roof: boolean;
  rainZone: 'none' | 'gutters' | 'full';
  /** Wind slant of the rain streaks, degrees from vertical. */
  rainSlantDeg: number;
  /** Hemisphere ground tint (render-only storytelling light). */
  hemiGround: number;
  hemiIntensity: number;
  /** Key-light scale: exposed is cooler and harder (bigger scale). */
  sunScale: number;
  /** Wall colour multiplier — 0.8 gives the exposed wet look. */
  wallMul: number;
  caption: string;
}

/** §4.1 environment scenes: the sign meshes never change with the
 *  scene — only the storytelling layer around them (roof, light,
 *  rain zone) does. The pipeline's real weather geometry is already
 *  in the meshes. */
const CONTEXT_SCENES: Record<EnvId, ContextScene> = {
  indoor: {
    roof: false, rainZone: 'none', rainSlantDeg: 0, hemiGround: 0xffe8c8,
    hemiIntensity: 1.15, sunScale: 1, wallMul: 1,
    caption: 'Preview — a dry room. Your sign needs no weather kit indoors.',
  },
  sheltered: {
    roof: true, rainZone: 'gutters', rainSlantDeg: -10, hemiGround: 0xdfe8f0,
    hemiIntensity: 1.05, sunScale: 0.9, wallMul: 1,
    caption: 'Preview — under a porch. Rain mostly kept off; your sign still gets drains and a gland.',
  },
  exposed: {
    roof: false, rainZone: 'full', rainSlantDeg: -4, hemiGround: 0xcfd8e2,
    hemiIntensity: 0.95, sunScale: 1.3, wallMul: 0.8,
    caption: 'Preview — full sun and rain. The weather kit in your sign is real geometry; the rain is just a picture.',
  },
};
export function contextScene(env: EnvId): ContextScene {
  return CONTEXT_SCENES[env];
}

export interface GlyphBoundsLike {
  minX: number;
  minY: number;
  widthMm: number;
  heightMm: number;
}

export interface PsuSceneFocus {
  target: { x: number; y: number };
  /** Framing radius around the target; null = frame the whole sign. */
  radius: number | null;
  view: 'back' | 'closeup';
}

/** §4.2: where the camera goes for each PSU location — inside frames
 *  the host glyph's centre, remote frames the off-sign brick (its x
 *  sits left of the sign's minX), behind frames the sign centre. */
export function psuSceneFocus(
  location: 'inside-largest-letter' | 'external' | 'remote',
  power: PowerPlan,
  glyphs: GlyphBoundsLike[],
): PsuSceneFocus {
  if (location === 'remote') {
    return { target: { ...power.psuPos }, radius: 120, view: 'back' };
  }
  if (location === 'inside-largest-letter' && power.psuHost) {
    const g = glyphs[power.psuHost.hostGlyphIndex];
    if (g) {
      return {
        target: { x: g.minX + g.widthMm / 2, y: g.minY + g.heightMm / 2 },
        radius: Math.max(g.widthMm, g.heightMm) / 2,
        view: 'closeup',
      };
    }
  }
  if (glyphs.length === 0) return { target: { ...power.psuPos }, radius: null, view: 'back' };
  const x0 = Math.min(...glyphs.map((g) => g.minX));
  const y0 = Math.min(...glyphs.map((g) => g.minY));
  const x1 = Math.max(...glyphs.map((g) => g.minX + g.widthMm));
  const y1 = Math.max(...glyphs.map((g) => g.minY + g.heightMm));
  return { target: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, radius: null, view: 'back' };
}

export interface ExitMarker {
  /** Marker position (sign space): the real wire hole when there is
   *  one, else the glyph's bottom-centre in coral (§4.3 no-hole case). */
  pos: { x: number; y: number };
  hasHole: boolean;
  /** The cable drops from the marker straight down to here — past
   *  the sign's bottom edge. */
  cableTo: { x: number; y: number };
}

/** §4.3 cable-exit marker: always the LED engine's computed hole,
 *  never the stored cableExit u/v intent. */
export function exitMarker(
  ledGlyph: { wireHole: { x: number; y: number } | null },
  layoutGlyph: GlyphBoundsLike,
): ExitMarker {
  const bottomY = layoutGlyph.minY;
  if (ledGlyph.wireHole) {
    return {
      pos: { x: ledGlyph.wireHole.x, y: ledGlyph.wireHole.y },
      hasHole: true,
      cableTo: { x: ledGlyph.wireHole.x, y: bottomY - 46 },
    };
  }
  const cx = layoutGlyph.minX + layoutGlyph.widthMm / 2;
  return { pos: { x: cx, y: bottomY }, hasHole: false, cableTo: { x: cx, y: bottomY - 46 } };
}

export type BuyItemKey = 'psu' | 'strip' | 'gland' | 'gasket' | 'fuses' | 'seams' | 'joints';

export interface BuyAnchor {
  key: BuyItemKey;
  view: 'back' | 'three-quarter';
  focusKind: 'psu' | 'glyph' | 'parts' | 'strip' | 'fuses' | 'seams';
  glyphIndex?: number;
  partIds?: string[];
}

export interface BuyAnchorCtx {
  power: PowerPlan | null;
  led: { glyphs: Array<{ wireHole: unknown; pathPoints: unknown[] }> } | null;
  weather: WeatherResolution | null;
  parts: KitPart[] | null;
  plan: SplitPlan | null;
}

/** §6.2 anchor table — an anchor exists only when its real source of
 *  truth does: no gland indoors, no gasket parts indoors, joints
 *  only where a seam actually chose the boss connector. */
export function buyItemAnchor(key: BuyItemKey, ctx: BuyAnchorCtx): BuyAnchor | null {
  const ids = (f: (pt: KitPart) => boolean) => (ctx.parts ?? []).filter(f).map((pt) => pt.id);
  switch (key) {
    case 'psu':
      return ctx.power?.lit ? { key, view: 'back', focusKind: 'psu' } : null;
    case 'strip':
      return ctx.led?.glyphs.some((g) => g.pathPoints.length > 0)
        ? { key, view: 'three-quarter', focusKind: 'strip' }
        : null;
    case 'gland': {
      const gi = ctx.weather?.glandGlyphIndex;
      return gi != null && ctx.led?.glyphs[gi]?.wireHole
        ? { key, view: 'back', focusKind: 'glyph', glyphIndex: gi }
        : null;
    }
    case 'gasket': {
      const partIds = ids((pt) => pt.role === 'gasket');
      return partIds.length ? { key, view: 'three-quarter', focusKind: 'parts', partIds } : null;
    }
    case 'fuses':
      return ctx.power?.branches.length ? { key, view: 'back', focusKind: 'fuses' } : null;
    case 'seams':
      return ctx.plan?.cuts.length ? { key, view: 'three-quarter', focusKind: 'seams' } : null;
    case 'joints': {
      const partIds = ids((pt) => pt.role === 'connector' && pt.connector === 'boss');
      return partIds.length ? { key, view: 'back', focusKind: 'parts', partIds } : null;
    }
  }
}

/** §6.2 LED strip point layer: every glyph's real path points at the
 *  emitter-centre z, total capped (stride grows if needed). One
 *  InstancedMesh in Scene3D draws these. */
export function stripPointLayer(
  glyphs: GlyphLedLayout[],
  product: LedProduct,
  depthMm: number,
  baseMm: number,
  cap = 6000,
): Vec3[] {
  const z = emitterCentreZ(product, depthMm, baseMm);
  const total = glyphs.reduce((s, g) => s + g.pathPoints.length, 0);
  const stride = Math.max(1, Math.ceil(total / cap));
  const out: Vec3[] = [];
  glyphs.forEach((g) => {
    g.pathPoints.forEach(([x, y], i) => {
      if (i % stride === 0) out.push({ x, y, z });
    });
  });
  return out;
}

/** §7.2 gallery caption width: a mini laid out at 100mm tall, captioned
 *  at 150mm — widths scale linearly, never hand-typed. */
export function galleryCaptionWidthMm(widthMmAt100: number): number {
  return Math.round(widthMmAt100 * 1.5);
}
