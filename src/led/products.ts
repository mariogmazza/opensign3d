/**
 * led/products — the LED product library (TECH-PLAN §2 module 5,
 * ENG §3.1) plus the power-supply library (ENG §3.4). Constant tables,
 * framework-free, no DOM.
 *
 * REAL HARDWARE (Mario, 2026-12-22): every product below is a real,
 * buyable SKU class with sourced dimensions — the audit lives in
 * docs/REAL-HARDWARE-MEASUREMENTS.md (§9 delta table, §10 adoptions
 * R1–R12). The invented products this file used to carry (a 5 mm
 * 60 LED/m addressable strip that does not exist, a 130×60×35 mm
 * 100 W brick that does not exist, W/m figures ~3× understated)
 * were deleted or corrected to the datasheet values. Numbers the
 * dossier marked UNVERIFIED (e.g. plain-strip bend radius) stay
 * labelled as assumptions where they appear.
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
  voltage: 5 | 12 | 24;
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
    /* The maker default (dossier §1, R1): WS2812B 5 V, 10 mm wide,
     * cut at every LED, 14.4 W/m manufacturer rating. */
    id: 'strip-10mm-60-5v',
    kind: 'strip',
    name: 'Pixel strip · WS2812B · 10 mm · 60 LED/m · 5 V',
    plain: 'The maker standard — every LED its own colour, WLED-ready',
    widthMm: 10,
    heightMm: 2,
    voltage: 5,
    wattsPerM: 14.4,
    ledsPerM: 60,
    cutEveryMm: 16.7, // cut at every LED (pitch 1000/60)
    minBendRadiusMm: 25, // assumption — no datasheet value (dossier A6)
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    /* WS2811 12 V (dossier §1, R1): LEDs in groups of 3 = 1 pixel,
     * cut every 50 mm, 14.4 W/m. */
    id: 'strip-10mm-60',
    kind: 'strip',
    name: 'Everyday strip · WS2811 · 10 mm · 60 LED/m · 12 V',
    plain: 'The standard choice for most letters',
    widthMm: 10,
    heightMm: 2,
    voltage: 12,
    wattsPerM: 14.4,
    ledsPerM: 60,
    cutEveryMm: 50,
    minBendRadiusMm: 25, // assumption — dossier A6
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    /* 120/m pixel strip is a 10 mm product at ≈24 W/m (dossier A3). */
    id: 'strip-10mm-120',
    kind: 'strip',
    name: 'Smooth strip · 10 mm · 120 LED/m · 12 V',
    plain: 'Twice the dots — the smoothest glow in shallow letters',
    widthMm: 10,
    heightMm: 2,
    voltage: 12,
    wattsPerM: 24,
    ledsPerM: 120,
    cutEveryMm: 25,
    minBendRadiusMm: 25, // assumption — dossier A6
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    /* 24 V group = 6 LEDs; at 120/m the cut interval is 50 mm, not
     * the 100 mm this entry used to claim (dossier A4 — that figure
     * is 24 V at 60/m). */
    id: 'strip-10mm-120-24v',
    kind: 'strip',
    name: 'Long-run strip · 10 mm · 120 LED/m · 24 V',
    plain: '24 volts — for big signs and long wire runs',
    widthMm: 10,
    heightMm: 2,
    voltage: 24,
    wattsPerM: 24,
    ledsPerM: 120,
    cutEveryMm: 50,
    minBendRadiusMm: 25, // assumption — dossier A6
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    /* WS2812B 144/m (dossier §1, R1): 12 mm wide; power is the
     * sourced design figure, 60 mA/pixel at 5 V (WLED practice). */
    id: 'strip-12mm-144-5v',
    kind: 'strip',
    name: 'Dense pixel strip · WS2812B · 12 mm · 144 LED/m · 5 V',
    plain: 'The densest glow — for shallow letters that must read even',
    widthMm: 12,
    heightMm: 2,
    voltage: 5,
    wattsPerM: 43.2, // 144 px × 60 mA × 5 V design max (dossier §5)
    ledsPerM: 144,
    cutEveryMm: 6.9, // cut at every LED (pitch 1000/144)
    minBendRadiusMm: 25, // assumption — dossier A6
    ipRating: 'IP20 (indoor) / IP65 sleeved',
    cableMm: 3,
  },
  {
    /* SloanLED Prism12 class (dossier §2, R6 data): 77 × 18 × 9.5 mm
     * body, 0.92 W in whites. Laid at the 110 mm path pitch the
     * trade uses for medium letters (kept per Mario's adoption
     * list); the string/row placement rework is dossier A29,
     * not adopted. */
    id: 'module-3led',
    kind: 'module',
    name: 'LED modules · 3-LED string',
    plain: 'Chunky trade modules — forgiving in big, deep letters',
    widthMm: 18,
    heightMm: 9.5,
    voltage: 12,
    wattsPerModule: 0.92,
    ledsPerM: 27, // 3 LEDs per ~110 mm pitch ≈ 27/m along the path
    cutEveryMm: 110,
    minBendRadiusMm: 0, // wired — follows any corner
    ipRating: 'IP65',
    modulePitchMm: 110,
    cableMm: 3.5,
  },
  {
    /* Gindestar mini neon flex (dossier §3, R5): min bend DIAMETER
     * 20 mm → radius ~10 mm; 15 mm adopted as the conservative
     * in-class value. Cut 25 mm at 12 V ✓; ≈10 W/m. */
    id: 'neon-6x12',
    kind: 'neon',
    name: 'Neon flex · 6 × 12 mm',
    plain: 'The neon look — a glowing tube in a printed groove',
    widthMm: 6,
    heightMm: 12,
    voltage: 12,
    wattsPerM: 10,
    ledsPerM: 120, // continuous diffuser — pitch is internal, glow is even
    cutEveryMm: 25,
    minBendRadiusMm: 15,
    ipRating: 'IP65',
    cableMm: 3,
  },
  {
    /* ATOM MaxiFlex class (dossier §3, R5): datasheet min bend
     * radius 15 mm. The old 40 mm read a diameter as a radius —
     * the exact confusion the dossier warns about — and rejected
     * letter shapes real flex forms easily. */
    id: 'neon-8x16',
    kind: 'neon',
    name: 'Neon flex · 8 × 16 mm',
    plain: 'The bolder neon tube — needs a chunkier letter',
    widthMm: 8,
    heightMm: 16,
    voltage: 12,
    wattsPerM: 10,
    ledsPerM: 120,
    cutEveryMm: 25,
    minBendRadiusMm: 15,
    ipRating: 'IP65',
    cableMm: 3,
  },
];

/** Retired 12 V hardware gets a same-voltage preview, never a silent
 *  replacement. The saved ID stays intact until the user picks a real
 *  product; Step 3 blocks fabrication until that explicit choice. */
export function ledProduct(id: string): LedProduct {
  const previewId = id === 'strip-5mm-60' || id === 'strip-8mm-60'
    ? 'strip-10mm-60'
    : id === 'strip-8mm-120' || id === 'strip-5mm-120'
      ? 'strip-10mm-120'
      : id;
  return LED_PRODUCTS.find((p) => p.id === previewId) ?? LED_PRODUCTS[0]!;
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

/** Headroom the auto-sizer targets: PSU ≥ load × 1.25 — the same
 *  statement as the 80% loading rule below (dossier §4.2, R10:
 *  one rule, said once, both ways). */
export const PSU_HEADROOM = 1.25;
/** A supply loaded past this fraction is a block, not a shrug (EL-04). */
export const PSU_MAX_LOAD_PCT = 80;

export interface PsuSize {
  watts: number;
  /** Mean Well LRS dimensions [L, W, H] mm — datasheet values
   *  (dossier §4.1, R4). Every LRS in this range is 30 mm tall
   *  and ≥97 mm wide from 75 W up; the invented 130×60×35 "100 W"
   *  brick this table used to carry does not exist. */
  dims: [number, number, number];
}

/** The Mean Well LRS ladder — the enclosed supplies sign makers
 *  actually specify (dossier §4.1). Smallest first. */
export const PSU_SIZES: PsuSize[] = [
  { watts: 35, dims: [99, 82, 30] },
  { watts: 50, dims: [99, 82, 30] },
  { watts: 75, dims: [99, 97, 30] },
  { watts: 100, dims: [129, 97, 30] },
  { watts: 150, dims: [159, 97, 30] },
  { watts: 200, dims: [215, 115, 30] },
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

/** Smallest stocked supply with headroom, or largest for a rejected preview.
 *  A load above the catalog is blocked by EL-04, never export-approved. */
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

/** 0.5 mm² copper: 35 mΩ/m is the SINGLE conductor; the LOOP
 *  (out + back) is 70 mΩ/m (dossier §5, R2). The old 0.035 anchor
 *  was the single-conductor figure wearing the loop's name — every
 *  drop estimate in the app was 2× optimistic, and signs the app
 *  passed at 3% were really at ~6%, past its own 5% block line. */
export const LOOP_OHM_PER_M = 0.07;
/** Drop targets: ≤3 % pass, 3–5 % warn, >5 % block (R9). */
export const DROP_TARGET_PCT = 3;
export const DROP_BLOCK_PCT = 5;
/** At 12 V the strip is re-fed at least every 5 m (R9, confirmed
 *  practice — dossier §5). Kept as the 12 V default interval. */
export const INJECTION_EVERY_MM = 5000;

/**
 * Re-feed interval for a product, voltage-aware (dossier §5, R3):
 * 5 V pixel strip needs power every 100–200 LEDs (120 adopted —
 * ≈2 m at 60/m, ≈0.83 m at 144/m); 12 V every 5 m; 24 V every
 * 5–10 m (7.5 m adopted). The old single 5 m rule applied to a
 * 5 V strip would under-feed it ~2–3×.
 */
export function injectionIntervalMm(product: LedProduct): number {
  if (product.voltage === 5) return 120 * ledPitchMm(product);
  if (product.voltage === 24) return 7500;
  return INJECTION_EVERY_MM;
}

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
export function estimateDrop(
  loadW: number,
  voltage: number,
  longestFeedMm: number,
  intervalMm: number = INJECTION_EVERY_MM,
): DropEstimate {
  const amps = voltage > 0 ? loadW / voltage : 0;
  const volts = amps * LOOP_OHM_PER_M * (longestFeedMm / 1000);
  const pct = voltage > 0 ? (volts / voltage) * 100 : 0;
  const injectionPoints =
    longestFeedMm > intervalMm ? Math.floor(longestFeedMm / intervalMm) : 0;
  return { volts, pct, injectionPoints };
}

/* ---------------- Controllers (dossier §8, R7) ----------------
 * Every addressable build has a controller; the app modelled none
 * (dossier A28). Real boards, datasheet dims. */

export interface ControllerProduct {
  id: string;
  name: string;
  plain: string;
  /** Footprint [L, W] mm and assembled height, mm. */
  dims: [number, number, number];
  /** How it mounts inside a letter or the PSU bay. */
  mount: string;
}

export const CONTROLLERS: ControllerProduct[] = [
  {
    id: 'esp32-devkitc',
    name: 'ESP32 DevKitC V4 (WLED)',
    plain: 'The DIY brain — runs WLED, sits in a printed cradle',
    dims: [48.26, 27.94, 13],
    mount: 'Header cradle — the board has no mounting holes',
  },
  {
    id: 'quinled-dig-uno',
    name: 'QuinLED Dig-Uno (WLED, pre-assembled)',
    plain: 'The ready-made brain — fused, level-shifted, screw it down',
    dims: [50, 40, 25],
    mount: 'M2/M2.5 mounting holes',
  },
  {
    id: 'quinled-dig-quad',
    name: 'QuinLED Dig-Quad (WLED, pre-assembled)',
    plain: 'The big-sign brain — four outputs for long runs',
    dims: [100, 50, 25],
    mount: 'M2.5 mounting holes',
  },
];

export function controllerProduct(id: string): ControllerProduct {
  return CONTROLLERS.find((c) => c.id === id) ?? CONTROLLERS[0]!;
}

/** The default controller for a product: addressable strips get the
 *  ready-made Dig-Uno; simple neon/module builds the DevKitC. */
export function defaultController(product: LedProduct): ControllerProduct {
  return product.kind === 'strip' ? CONTROLLERS[1]! : CONTROLLERS[0]!;
}
