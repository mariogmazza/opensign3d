import { describe, it, expect } from 'vitest';
import { planPower, fuseFor, WIRE_GAUGES } from '../src/led/power';
import { ledProduct, psuPlan } from '../src/led/products';
import type { LedLayoutResult, GlyphLedLayout } from '../src/led/layout';

/**
 * Power-plan fixtures (Phase 5, ENG §3.4/§3.5, R9–R11). The branch
 * model is fed fabricated LED layouts so the numbers are exact: fuse
 * sizing, gauge choice, injection points and PSU fit are arithmetic,
 * and arithmetic gets asserted, not eyeballed.
 */

function glyph(
  partial: Partial<GlyphLedLayout> & { glyphIndex: number; char: string },
): GlyphLedLayout {
  return {
    runs: [],
    totalLengthMm: partial.fittedLengthMm ?? 500,
    fittedLengthMm: 500,
    offcutMm: 0,
    watts: 5,
    moduleCount: 0,
    narrowestStrokeMm: 30,
    minClearWidthMm: 22,
    maxClearWidthMm: 40,
    innerWidthMm: 120,
    innerHeightMm: 140,
    wireHole: { x: 100, y: 75, diameterMm: 6 },
    joints: 0,
    pathPoints: [],
    section: null,
    ...partial,
  };
}

function ledResult(
  glyphs: GlyphLedLayout[],
  psuWatts: number,
  dims: [number, number, number],
): LedLayoutResult {
  const totalWatts = glyphs.reduce((s, g) => s + g.watts, 0);
  return {
    glyphs,
    totalLengthMm: glyphs.reduce((s, g) => s + g.totalLengthMm, 0),
    fittedLengthMm: glyphs.reduce((s, g) => s + g.fittedLengthMm, 0),
    offcutMm: 0,
    totalWatts,
    moduleCount: 0,
    longestFeedMm: 0,
    diffusion: { dMm: 35, pMm: 16.7, ratio: 2.1, verdict: 'even' },
    psu: { ...psuPlan(totalWatts), watts: psuWatts, dims },
    drop: { volts: 0, pct: 0, injectionPoints: 0 },
    narrowest: null,
  } as LedLayoutResult;
}

const BOUNDS = { minX: 0, minY: 0, widthMm: 400, heightMm: 150 };
const STRIP = ledProduct('strip-10mm-60'); // 12 V, 14.4 W/m (dossier R1)

describe('fuse sizing (R11: every branch fused)', () => {
  it('picks the smallest fuse that carries the branch at ≤80%', () => {
    expect(fuseFor(0.4)).toBe(1);
    expect(fuseFor(2.3)).toBe(3); // 2.3 × 1.25 = 2.875 → 3 A
    expect(fuseFor(4)).toBe(5);
    expect(fuseFor(8)).toBe(10);
    expect(fuseFor(0)).toBe(1);
  });
});

describe('branch plan (parallel, never series)', () => {
  it('gives every letter its own fused branch with a sane drop', () => {
    const glyphs = [0, 1, 2].map((i) =>
      glyph({
        glyphIndex: i,
        char: 'ABC'[i]!,
        fittedLengthMm: 600,
        totalLengthMm: 600,
        watts: 5.76,
        wireHole: { x: 60 + i * 130, y: 75, diameterMm: 6 },
      }),
    );
    const led = ledResult(glyphs, 36, [100, 48, 28]);
    const power = planPower({
      product: STRIP,
      led,
      holes: glyphs.map((g) => g.wireHole),
      bounds: BOUNDS,
      psuLocation: 'external',
      depthMm: 40,
    });
    expect(power.branches).toHaveLength(3);
    for (const b of power.branches) {
      expect(b.fuseA).toBeGreaterThanOrEqual(1);
      expect(b.dropPct).toBeLessThanOrEqual(3);
      expect(b.injectionPoints).toBe(0);
      expect(WIRE_GAUGES).toContain(b.gauge);
    }
    expect(power.totalAmps).toBeCloseTo((3 * 5.76) / 12, 2);
    expect(power.partsList.some((i) => i.label.includes('power supply'))).toBe(true);
    expect(power.partsList.some((i) => i.label.includes('fuse'))).toBe(true);
  });

  it('includes the selected light once and excludes an undersized power supply from the buy list', () => {
    const g = glyph({ glyphIndex: 0, char: 'O', watts: 180, fittedLengthMm: 12500 });
    const led = ledResult([g], 200, [215, 115, 30]);
    const power = planPower({ product: STRIP, led, holes: [g.wireHole], bounds: BOUNDS, psuLocation: 'external', depthMm: 40 });
    expect(power.partsList.filter(i => i.kind === 'light')).toEqual([
      expect.objectContaining({ label: STRIP.name, qty: '12.50 m' }),
    ]);
    expect(power.partsList.some(i => i.label.includes('power supply'))).toBe(false);
  });

  it('a long hungry branch earns injection points before it dims', () => {
    // 8.3 A on a 6 m run: even AWG 16 on the R9 feed count can't
    // hold 3% at the real loop resistance (dossier R2 — the old
    // half-resistance model passed this easily) — the plan must
    // add feeds, not accept the dim end.
    const g = glyph({
      glyphIndex: 0,
      char: 'W',
      fittedLengthMm: 6000,
      totalLengthMm: 6000,
      watts: 100,
      wireHole: { x: 300, y: 75, diameterMm: 6 },
    });
    const led = ledResult([g], 150, [159, 97, 30]);
    const power = planPower({
      product: STRIP,
      led,
      holes: [g.wireHole],
      bounds: { ...BOUNDS, widthMm: 3100 },
      psuLocation: 'remote',
      depthMm: 40,
    });
    const b = power.branches[0]!;
    expect(b.gauge.awg).toBe(16); // fattest wire first
    expect(b.injectionPoints).toBeGreaterThanOrEqual(1);
    expect(b.dropPct).toBeLessThanOrEqual(3);
    expect(power.totalInjectionPoints).toBe(b.injectionPoints);
  });

  it('a 12 V strip run past 5 m is re-fed even when the drop is fine (R9)', () => {
    const g = glyph({
      glyphIndex: 0,
      char: 'M',
      fittedLengthMm: 12000,
      totalLengthMm: 12000,
      watts: 12, // 1 A — drop is a non-issue at this current
      wireHole: { x: 60, y: 75, diameterMm: 6 },
    });
    const led = ledResult([g], 35, [99, 82, 30]);
    const power = planPower({
      product: STRIP,
      led,
      holes: [g.wireHole],
      bounds: BOUNDS,
      psuLocation: 'external',
      depthMm: 40,
    });
    // floor(12000 / 5000) + 1 = 3 feeds → 2 injection points.
    expect(power.branches[0]!.injectionPoints).toBe(2);
  });
});

describe('PSU placement fit (the EL-05 witness, in the power plan)', () => {
  it('a brick bigger than the biggest letter does not fit', () => {
    const g = glyph({
      glyphIndex: 0,
      char: 'I',
      innerWidthMm: 90,
      innerHeightMm: 90,
      watts: 20,
    });
    const led = ledResult([g], 150, [160, 98, 42]);
    const power = planPower({
      product: STRIP,
      led,
      holes: [g.wireHole],
      bounds: BOUNDS,
      psuLocation: 'inside-largest-letter',
      depthMm: 40,
    });
    expect(power.psuHost?.fits).toBe(false);
  });

  it('a brick with 5 mm to spare (and the depth for it) fits', () => {
    const g = glyph({
      glyphIndex: 0,
      char: 'O',
      innerWidthMm: 300,
      innerHeightMm: 200,
      watts: 20,
    });
    const led = ledResult([g], 60, [110, 50, 32]);
    const power = planPower({
      product: STRIP,
      led,
      holes: [g.wireHole],
      bounds: BOUNDS,
      psuLocation: 'inside-largest-letter',
      depthMm: 40,
    });
    expect(power.psuHost?.fits).toBe(true);
    expect(power.psuHost?.shadowPct).toBeLessThan(25);
  });
});
