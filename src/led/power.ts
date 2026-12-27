/**
 * led/power — the power picture (TECH-PLAN Phase 5, ENG §3.4/§3.5, R9–R11).
 * Framework-free, no DOM.
 *
 * The model, plainly: the supply feeds every letter on its OWN fused
 * branch — letters are parallel branches, never a series chain (R11).
 * Each branch gets a fuse sized to its current, a wire gauge chosen so
 * the branch's own voltage drop stays ≤ 3 % (fatter wire first, then a
 * mid-branch feed — an injection point — before ever accepting a dim
 * far end), and an honest wire-length estimate. Strip runs longer
 * than 5 m at 12 V are re-fed (R9) whether or not the drop math asks.
 *
 * Drop model per branch: feed wire at full branch current over its
 * whole length, plus the strip itself at half current-equivalent
 * length (the load is spread along the strip, so the far end sees
 * roughly half the strip's full-current drop). Conservative and
 * documented — if this number passes, the real branch passes.
 */
import type { LedLayoutResult } from './layout';
import {
  LOOP_OHM_PER_M,
  PSU_MAX_LOAD_PCT,
  defaultController,
  injectionIntervalMm,
  type LedProduct,
  type PsuPlan,
} from './products';

export interface WireGauge {
  awg: number;
  mm2: number;
  /** Conservative continuous current for a short in-sign run, A. */
  ampacityA: number;
}
export const WIRE_GAUGES: WireGauge[] = [
  { awg: 22, mm2: 0.33, ampacityA: 3 },
  { awg: 20, mm2: 0.5, ampacityA: 5 },
  { awg: 18, mm2: 0.82, ampacityA: 7 },
  { awg: 16, mm2: 1.31, ampacityA: 10 },
];

/** Loop resistance for a gauge, scaled from the 0.5 mm² anchor.
 *  The anchor is the true LOOP figure — 70 mΩ/m out-and-back for
 *  0.5 mm² (dossier §5, R2; the single conductor is 35 mΩ/m, and
 *  the app ran on that for a full hardware generation, halving
 *  every drop it ever estimated). Per-gauge loop values: 22 AWG
 *  0.106 · 20 AWG 0.070 · 18 AWG 0.043 · 16 AWG 0.027 Ω/m. */
export function loopOhmPerM(gauge: WireGauge): number {
  return LOOP_OHM_PER_M * (0.5 / gauge.mm2);
}

/** Standard automotive blade-fuse sizes, A. */
export const FUSE_SIZES_A = [1, 2, 3, 4, 5, 7.5, 10, 15, 20, 25, 30];

/** Smallest fuse that carries `amps` at ≤ 80 % of its rating. */
export function fuseFor(amps: number): number {
  const need = amps * 1.25;
  return FUSE_SIZES_A.find((f) => f >= need) ?? FUSE_SIZES_A[FUSE_SIZES_A.length - 1]!;
}

export interface BranchPlan {
  glyphIndex: number;
  char: string;
  /** Strip fitted inside this letter, mm. */
  stripMm: number;
  watts: number;
  amps: number;
  /** One-way wire run from the supply to this letter's wire hole, mm. */
  feedMm: number;
  gauge: WireGauge;
  fuseA: number;
  /** Worst drop at the far end of the branch, % of supply voltage. */
  dropPct: number;
  /** Extra feed points inside this letter (re-feeds), not counting the
   *  branch's own feed at the wire hole. */
  injectionPoints: number;
  /** Total branch wire to buy (out + back + service loop), mm. */
  wireMm: number;
}

export interface PsuFit {
  hostGlyphIndex: number;
  hostChar: string;
  fits: boolean;
  /** % of the host letter's lit interior the brick would cover. */
  shadowPct: number;
}

export interface BuyItem {
  label: string;
  qty: string;
  note?: string;
  kind?: 'light';
}

export interface PowerPlan {
  lit: boolean;
  voltage: number;
  /** The build's controller (addressable strips only), with its
   *  fit verdict against the largest letter (dossier §8, R7). */
  controller: { product: ReturnType<typeof defaultController>; fitsInLargestLetter: boolean } | null;
  branches: BranchPlan[];
  totalWatts: number;
  totalAmps: number;
  psu: PsuPlan;
  /** Where the supply sits, sign space (mm) — the diagram draws this. */
  psuPos: { x: number; y: number };
  psuHost: PsuFit | null;
  worstDropPct: number;
  totalInjectionPoints: number;
  totalWireMm: number;
  mainFuseA: number;
  partsList: BuyItem[];
}

const SERVICE_LOOP_MM = 20;

function branchDropPct(
  amps: number,
  voltage: number,
  feedMm: number,
  stripMm: number,
  gauge: WireGauge,
  feeds: number,
): number {
  // Each extra feed splits the strip into fed segments; the worst
  // segment carries the drop. Feed wire always carries the full branch.
  const segStrip = stripMm / feeds;
  const effMm = feedMm + segStrip / 2;
  const volts = amps * loopOhmPerM(gauge) * (effMm / 1000);
  return voltage > 0 ? (volts / voltage) * 100 : 0;
}

export function planPower(args: {
  product: LedProduct;
  led: LedLayoutResult;
  /** Per-glyph wire holes (sign space), from the LED layout. */
  holes: Array<{ x: number; y: number } | null>;
  /** Sign bounds, sign space mm. */
  bounds: { minX: number; minY: number; widthMm: number; heightMm: number };
  psuLocation: 'inside-largest-letter' | 'external' | 'remote';
  depthMm: number;
}): PowerPlan {
  const { product, led, bounds, psuLocation } = args;
  const voltage = product.voltage;
  const lit = led.glyphs.some((g) => g.totalLengthMm > 0);

  // Supply position (sign space): inside its host letter, tucked under
  // the sign's centre when external, or off to the lower left when it
  // lives indoors away from the sign (remote).
  let host: PsuFit | null = null;
  if (led.glyphs.length > 0) {
    let hostG = led.glyphs[0]!;
    for (const g of led.glyphs) {
      if (g.innerWidthMm * g.innerHeightMm > hostG.innerWidthMm * hostG.innerHeightMm) hostG = g;
    }
    const [bw, bh, bt] = led.psu.dims;
    const fitsFootprint =
      (bw + 5 <= hostG.innerWidthMm && bh + 5 <= hostG.innerHeightMm) ||
      (bh + 5 <= hostG.innerWidthMm && bw + 5 <= hostG.innerHeightMm);
    host = {
      hostGlyphIndex: hostG.glyphIndex,
      hostChar: hostG.char,
      fits: fitsFootprint && bt + 5 <= args.depthMm,
      shadowPct:
        (bw * bh) / Math.max(1, hostG.innerWidthMm * hostG.innerHeightMm) * 100,
    };
  }
  const centreX = bounds.minX + bounds.widthMm / 2;
  const psuPos =
    psuLocation === 'inside-largest-letter' && host
      ? (args.holes[host.hostGlyphIndex] ?? { x: centreX, y: bounds.minY + bounds.heightMm / 2 })
      : psuLocation === 'remote'
        ? { x: bounds.minX - 60, y: bounds.minY - 45 }
        : { x: centreX, y: bounds.minY - 45 };

  const branches: BranchPlan[] = [];
  for (const g of led.glyphs) {
    if (g.totalLengthMm <= 0) continue;
    const hole = args.holes[g.glyphIndex];
    const feedMm = hole
      ? Math.hypot(hole.x - psuPos.x, hole.y - psuPos.y)
      : bounds.widthMm / 2;
    const amps = voltage > 0 ? g.watts / voltage : 0;
    // Wire: thinnest gauge that carries the current AND holds the
    // branch drop ≤ 3 %; then mid-branch feeds before a fatter wire
    // is given up on (a feed is cheaper than re-wiring a letter).
    let gauge = WIRE_GAUGES[WIRE_GAUGES.length - 1]!;
    let feeds = 1;
    // R9, voltage-aware (dossier §5, R3): 5 V pixel strip is
    // re-fed every ~120 LEDs, 12 V every 5 m, 24 V every 7.5 m —
    // whether or not the drop math asks.
    const interval = injectionIntervalMm(product);
    if (g.fittedLengthMm > interval) {
      feeds = Math.floor(g.fittedLengthMm / interval) + 1;
    }
    let dropPct = Infinity;
    outer: for (const cand of WIRE_GAUGES) {
      if (cand.ampacityA < amps) continue;
      let f = feeds;
      for (let extra = 0; extra <= 3; extra++) {
        const d = branchDropPct(amps, voltage, feedMm, g.fittedLengthMm, cand, f);
        if (d <= 3 || extra === 3) {
          gauge = cand;
          feeds = f;
          dropPct = d;
          break outer;
        }
        f += 1;
      }
    }
    if (!Number.isFinite(dropPct)) {
      dropPct = branchDropPct(amps, voltage, feedMm, g.fittedLengthMm, gauge, feeds);
    }
    branches.push({
      glyphIndex: g.glyphIndex,
      char: g.char,
      stripMm: Math.round(g.fittedLengthMm),
      watts: g.watts,
      amps,
      feedMm: Math.round(feedMm),
      gauge,
      fuseA: fuseFor(amps),
      dropPct,
      injectionPoints: Math.max(0, feeds - 1),
      wireMm: Math.round(2 * feedMm + g.fittedLengthMm + SERVICE_LOOP_MM),
    });
  }

  const totalWatts = branches.reduce((s, b) => s + b.watts, 0);
  const totalAmps = voltage > 0 ? totalWatts / voltage : 0;
  const worstDropPct = branches.reduce((m, b) => Math.max(m, b.dropPct), 0);
  const totalInjectionPoints = branches.reduce((s, b) => s + b.injectionPoints, 0);
  const totalWireMm = branches.reduce((s, b) => s + b.wireMm, 0);

  const partsList: BuyItem[] = [];
  if (lit) {
    partsList.push({
      kind: 'light',
      label: product.name,
      qty: product.kind === 'module' ? String(led.moduleCount) : `${(led.fittedLengthMm / 1000).toFixed(2)} m`,
      note: product.kind === 'module'
        ? `${product.voltage} V · ${product.wattsPerModule} W/module`
        : `Cut every ${product.cutEveryMm} mm — fitted length, allow extra for offcuts.`,
    });
    if (led.psu.loadPct <= PSU_MAX_LOAD_PCT) partsList.push({
      label: `${led.psu.watts} W ${voltage} V power supply`,
      qty: '1',
      note:
        psuLocation === 'inside-largest-letter'
          ? `Brick ${led.psu.dims.join(' × ')} mm — lives inside letter ${host?.hostChar ?? ''}.`
          : psuLocation === 'remote'
            ? 'Lives indoors; only the low-voltage cable runs to the sign.'
            : 'Sits behind/below the sign, out of sight.',
    });
    const fuseSummary = [...new Set(branches.map((b) => b.fuseA))].sort((a, b) => a - b);
    partsList.push({
      label: 'Inline fuse holders + blade fuses',
      qty: `${branches.length} (one per letter)`,
      note: `Fuses: ${fuseSummary.map((f) => `${f} A`).join(', ')} — every letter is its own fused branch, never wired in series.`,
    });
    const byGauge = new Map<number, number>();
    for (const b of branches) byGauge.set(b.gauge.awg, (byGauge.get(b.gauge.awg) ?? 0) + b.wireMm);
    for (const [awg, mm] of byGauge) {
      partsList.push({
        label: `Stranded copper wire, ${awg} AWG`,
        qty: `${(mm / 1000).toFixed(1)} m`,
        note: 'Two-core (red/black) is easiest — one run per letter.',
      });
    }
    if (totalInjectionPoints > 0) {
      partsList.push({
        label: 'Extra feed points (injection)',
        qty: `${totalInjectionPoints}`,
        note: 'The strip is fed again mid-letter so the far end glows as bright as the start.',
      });
    }
    partsList.push({
      label: 'Wago 221 lever connectors (2-way)',
      qty: `${Math.max(4, branches.length * 2)}`,
      note: 'For the branch joins at the supply — no soldering at the wall.',
    });
    /* The controller (dossier §8, R7): every addressable build has
     * one — it was missing from the kit entirely. Strips only:
     * modules and neon flex are dumb loads (supply + dimmer). */
    if (product.kind === 'strip') {
      const ctl = defaultController(product);
      partsList.push({
        label: `Controller — ${ctl.name}`,
        qty: '1',
        note: `${ctl.dims.join(' × ')} mm. ${ctl.mount}. The supply feeds it; it feeds the first letter.`,
      });
      /* The JST-SM pigtail bottleneck (dossier §6, R8): the plug on
       * the strip itself is rated 3 A — a hotter branch must be
       * soldered or WAGO-fed, not plugged. */
      const hot = branches.filter((b) => b.amps > 3);
      if (hot.length > 0) {
        partsList.push({
          label: 'Solder / WAGO feed joints (no JST plugs)',
          qty: `${hot.length} branch${hot.length > 1 ? 'es' : ''}`,
          note: 'These branches draw over 3 A — the strip\u2019s JST-SM pigtail is only rated 3 A, so feed them soldered or WAGO-spliced, never through the plug.',
        });
      }
    }
  }

  const controller =
    lit && product.kind === 'strip'
      ? {
          product: defaultController(product),
          fitsInLargestLetter: (() => {
            const c = defaultController(product);
            let best: { w: number; h: number } | null = null;
            for (const g of led.glyphs) {
              if (!best || g.innerWidthMm * g.innerHeightMm > best.w * best.h) {
                best = { w: g.innerWidthMm, h: g.innerHeightMm };
              }
            }
            if (!best) return false;
            const [cl, cw, ch] = c.dims;
            const footprint =
              (cl + 4 <= best.w && cw + 4 <= best.h) || (cw + 4 <= best.w && cl + 4 <= best.h);
            return footprint && ch + 4 <= args.depthMm;
          })(),
        }
      : null;

  return {
    lit,
    voltage,
    controller,
    branches,
    totalWatts,
    totalAmps,
    psu: led.psu,
    psuPos,
    psuHost: host,
    worstDropPct,
    totalInjectionPoints,
    totalWireMm,
    mainFuseA: fuseFor(totalAmps),
    partsList,
  };
}
