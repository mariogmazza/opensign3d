/**
 * led/products — the LED product library (TECH-PLAN §2 module 5,
 * ENG §3.1) plus the power-supply library (ENG §3.4). Constant tables,
 * framework-free, no DOM. Every number is a spec number or a labelled
 * representative default — never a hidden constant in BOM math.
 *
 * One voltage system is locked sign-wide (R7): picking a product picks
 * the voltage with it, so strip, supply and controller can never
 * disagree.
 */

export type LedKind = 'strip' | 'module' | 'neon';

export interface LedProduct {
  id: string;
  kind: LedKind;
  /** Shelf name a buyer would recognise. */
  name: string;
  /** Plain-words card line (Bright Studio voice). */
  plain: string;
  /** PCB / tube width across the stroke, mm. */
  widthMm: number;
  /** Strip PCB thickness / module height / neon tube depth, mm. */
  heightMm: number;
  voltage: 12 | 24;
  /** Strip + neon: watts per metre of lit path. */
  wattsPerM?: number;
  /** Modules: watts per module. */
  wattsPerModule?: number;
  /** LED pitch source: P = 1000 / ledsPerM (ENG §3.3). */
  ledsPerM: number;
  /** Strip may only be cut at multiples of this, mm. */
  cutEveryMm: number;
  minBendRadiusMm: number;
  ipRating: string;
  /** Modules only: centre-to-centre pitch along the path, mm. */
  modulePitchMm?: number;
  /** Cable that must pass the wire hole, mm diameter. */
  cableMm: number;
}

export const LED_PRODUCTS: LedProduct[] = [
  {
    id: 'strip-5mm-60',
    kind: 'strip',
    name: 'Slim strip · 5 mm · 60 LED/m',
    plain: 'The slim one — for narrow letters',
    widthMm: 5,
    heightMm: 2,
    voltage: 12,
    wattsPerM: 4.8,
    ledsPerM: 60,
    cutEveryMm: 50,
    minBendRadiusMm: 25,
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    id: 'strip-8mm-60',
    kind: 'strip',
    name: 'Everyday strip · 8 mm · 60 LED/m',
    plain: 'The standard choice for most letters',
    widthMm: 8,
    heightMm: 2,
    voltage: 12,
    wattsPerM: 9.6,
    ledsPerM: 60,
    cutEveryMm: 50,
    minBendRadiusMm: 25,
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    id: 'strip-8mm-120',
    kind: 'strip',
    name: 'Smooth strip · 8 mm · 120 LED/m',
    plain: 'Twice the dots — the smoothest glow in shallow letters',
    widthMm: 8,
    heightMm: 2,
    voltage: 12,
    wattsPerM: 14.4,
    ledsPerM: 120,
    cutEveryMm: 25,
    minBendRadiusMm: 25,
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    id: 'strip-10mm-120-24v',
    kind: 'strip',
    name: 'Long-run strip · 10 mm · 120 LED/m · 24 V',
    plain: '24 volts — for big signs and long wire runs',
    widthMm: 10,
    heightMm: 2,
    voltage: 24,
    wattsPerM: 14.4,
    ledsPerM: 120,
    cutEveryMm: 100,
    minBendRadiusMm: 25,
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    id: 'module-3led',
    kind: 'module',
    name: 'LED modules · 3-LED string',
    plain: 'Chunky trade modules — forgiving in big, deep letters',
    widthMm: 15,
    heightMm: 7,
    voltage: 12,
    wattsPerModule: 0.72,
    ledsPerM: 27, // 3 LEDs per ~110 mm pitch ≈ 27/m along the path
    cutEveryMm: 110,
    minBendRadiusMm: 0, // wired — follows any corner
    ipRating: 'IP65',
    modulePitchMm: 110,
    cableMm: 3.5,
  },
  {
    id: 'neon-6x12',
    kind: 'neon',
    name: 'Neon flex · 6 × 12 mm',
    plain: 'The neon look — a glowing tube in a printed groove',
    widthMm: 6,
    heightMm: 12,
    voltage: 12,
    wattsPerM: 9.6,
    ledsPerM: 120, // continuous diffuser — pitch is internal, glow is even
    cutEveryMm: 25,
    minBendRadiusMm: 30,
    ipRating: 'IP65',
    cableMm: 3,
  },
  {
    id: 'neon-8x16',
    kind: 'neon',
    name: 'Neon flex · 8 × 16 mm',
    plain: 'The bolder neon tube — needs a chunkier letter',
    widthMm: 8,
    heightMm: 16,
    voltage: 12,
    wattsPerM: 14.4,
    ledsPerM: 120,
    cutEveryMm: 25,
    minBendRadiusMm: 40,
    ipRating: 'IP65',
    cableMm: 3,
  },
];

export function ledProduct(id: string): LedProduct {
  return LED_PRODUCTS.find((p) => p.id === id) ?? LED_PRODUCTS[1]!;
}

/** Products that make sense for a lighting mode's picker. */
export function productsForMode(mode: string): LedProduct[] {
  if (mode === 'neon') return LED_PRODUCTS.filter((p) => p.kind === 'neon');
  if (mode === 'none') return [];
  return LED_PRODUCTS.filter((p) => p.kind !== 'neon');
}

/** LED pitch P in mm (ENG §3.3). */
export function ledPitchMm(product: LedProduct): number {
  return 1000 / product.ledsPerM;
}

/* ---------------- Power supplies (ENG §3.4) ---------------- */

/** Headroom the auto-sizer targets: PSU ≥ load × 1.3 (task brief;
 *  ENG §3.4's ×1.25 indoor / ×1.4 exposed bracket it). */
export const PSU_HEADROOM = 1.3;
/** A supply loaded past this fraction is a block, not a shrug (EL-04). */
export const PSU_MAX_LOAD_PCT = 80;

export interface PsuSize {
  watts: number;
  /** Representative brick dimensions [L, W, H] mm (ENG §3.4 examples). */
  dims: [number, number, number];
}

/** Stocked sizes, smallest first (ENG §3.4). */
export const PSU_SIZES: PsuSize[] = [
  { watts: 15, dims: [78, 40, 20] },
  { watts: 24, dims: [90, 45, 24] },
  { watts: 36, dims: [100, 48, 28] },
  { watts: 60, dims: [110, 50, 32] },
  { watts: 100, dims: [130, 60, 35] },
  { watts: 150, dims: [160, 98, 42] },
  { watts: 200, dims: [180, 100, 45] },
  { watts: 250, dims: [200, 110, 48] },
  { watts: 350, dims: [220, 120, 55] },
];

export interface PsuPlan {
  loadW: number;
  /** The supply we would fit: the override, or the stocked auto-pick. */
  watts: number;
  dims: [number, number, number];
  /** Load as a percentage of the fitted supply. */
  loadPct: number;
  overridden: boolean;
}

/** Smallest stocked supply that carries `loadW` with the headroom. */
export function autoPsu(loadW: number): PsuSize {
  const need = loadW * PSU_HEADROOM;
  return PSU_SIZES.find((s) => s.watts >= need) ?? PSU_SIZES[PSU_SIZES.length - 1]!;
}

export function psuPlan(loadW: number, overrideW?: number): PsuPlan {
  if (overrideW !== undefined && overrideW > 0) {
    const near = PSU_SIZES.reduce((a, b) =>
      Math.abs(b.watts - overrideW) < Math.abs(a.watts - overrideW) ? b : a,
    );
    return {
      loadW,
      watts: overrideW,
      dims: near.dims,
      loadPct: loadW > 0 ? (loadW / overrideW) * 100 : 0,
      overridden: true,
    };
  }
  const size = autoPsu(loadW);
  return {
    loadW,
    watts: size.watts,
    dims: size.dims,
    loadPct: loadW > 0 ? (loadW / size.watts) * 100 : 0,
    overridden: false,
  };
}

/* ---------------- Voltage drop (ENG §3.4 / R9) ---------------- */

/** 0.5 mm² copper ≈ 35 mΩ per metre of loop (out + back). */
export const LOOP_OHM_PER_M = 0.035;
/** Drop targets: ≤3 % pass, 3–5 % warn, >5 % block (R9). */
export const DROP_TARGET_PCT = 3;
export const DROP_BLOCK_PCT = 5;
/** At 12 V the strip is re-fed at least every 5 m (R9). */
export const INJECTION_EVERY_MM = 5000;

export interface DropEstimate {
  /** Worst-case drop at the far end of the longest feed, volts. */
  volts: number;
  pct: number;
  /** Extra feed points the run needs (0 = one feed is fine). */
  injectionPoints: number;
}

/**
 * Conservative estimate: the whole sign load drawn at the far end of the
 * longest feed run. Real signs do better (load is spread along the run);
 * if the conservative number passes, the real one passes too.
 */
export function estimateDrop(loadW: number, voltage: number, longestFeedMm: number): DropEstimate {
  const amps = voltage > 0 ? loadW / voltage : 0;
  const volts = amps * LOOP_OHM_PER_M * (longestFeedMm / 1000);
  const pct = voltage > 0 ? (volts / voltage) * 100 : 0;
  const injectionPoints =
    longestFeedMm > INJECTION_EVERY_MM ? Math.floor(longestFeedMm / INJECTION_EVERY_MM) : 0;
  return { volts, pct, injectionPoints };
}
