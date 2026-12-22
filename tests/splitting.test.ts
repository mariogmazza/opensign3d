import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseFont, layoutText, type GlyphLayout } from '../src/text-layout/layout';
import {
  planSplits,
  chooseConnector,
  scoreSeam,
  seamRejection,
  CONNECTORS,
} from '../src/splitting/planner';
import { usableBed, printerById } from '../src/data/printers';

function loadAnton() {
  const path = fileURLToPath(new URL('../public/fonts/Anton-Regular.ttf', import.meta.url));
  const buf = readFileSync(path);
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

function squareGlyph(size: number, char = 'X'): GlyphLayout {
  return {
    char,
    rings: [
      {
        points: [
          [0, 0],
          [size, 0],
          [size, size],
          [0, size],
        ],
      },
    ],
    minX: 0,
    minY: 0,
    widthMm: size,
    heightMm: size,
    areaMm2: size * size,
  };
}

function tubeGlyph(): GlyphLayout {
  // 200×200 outer with a 80×80 counter centred — an "O" in boxes.
  return {
    char: 'O',
    rings: [
      { points: [[0, 0], [200, 0], [200, 200], [0, 200]] },
      { points: [[60, 60], [140, 60], [140, 140], [60, 140]] },
    ],
    minX: 0,
    minY: 0,
    widthMm: 200,
    heightMm: 200,
    areaMm2: 200 * 200 - 80 * 80,
  };
}

const baseOpts = {
  depthMm: 40,
  environment: 'indoor' as const,
  flushMount: false,
  manualCuts: [],
  planKey: 'test',
};

describe('chooseConnector — ENG §2.3 matrix', () => {
  const ctx = {
    environment: 'indoor' as const,
    flushMount: false,
    removable: false,
    thicknessMm: 12,
    seamLengthMm: 60,
    hollow: false,
  };
  it('thick solid → plug; medium → dowel; long+medium → tongue', () => {
    expect(chooseConnector(ctx)).toBe('plug');
    expect(chooseConnector({ ...ctx, thicknessMm: 8.5 })).toBe('dowel');
    expect(chooseConnector({ ...ctx, thicknessMm: 7, seamLengthMm: 60 })).toBe('tongue');
    expect(chooseConnector({ ...ctx, thicknessMm: 3, seamLengthMm: 20 })).toBe('none');
  });
  it('hollow letters default to the rear bridge; flush mounting picks the flush key', () => {
    expect(chooseConnector({ ...ctx, hollow: true, thicknessMm: 3 })).toBe('bridge');
    expect(chooseConnector({ ...ctx, flushMount: true, thicknessMm: 3 })).toBe('flush-key');
  });
  it('removable joints want bosses, then dowels', () => {
    expect(chooseConnector({ ...ctx, removable: true, thicknessMm: 7 })).toBe('boss');
    expect(chooseConnector({ ...ctx, removable: true, thicknessMm: 8 })).toBe('boss');
    expect(chooseConnector({ ...ctx, removable: true, thicknessMm: 5.5 })).toBe('none');
  });
  it('outdoors never gets an unsealed plug alone', () => {
    expect(chooseConnector({ ...ctx, environment: 'exposed', seamLengthMm: 20 })).toBe('bridge');
    expect(chooseConnector({ ...ctx, environment: 'exposed', seamLengthMm: 60, thicknessMm: 8 })).toBe('tongue');
  });
  it('connector dimensions are the spec dimensions', () => {
    expect(CONNECTORS.bridge.dims).toContain('16 × 5 × 2');
    expect(CONNECTORS.dowel.dims).toContain('Ø4 × 12');
    expect(CONNECTORS.dowel.dims).toContain('Ø4.6 × 12.6');
    expect(CONNECTORS['flush-key'].dims).toContain('16.6 × 5.6');
    expect(CONNECTORS.plug.dims).toContain('6 deep × 5 wide × 3.2');
    expect(CONNECTORS.tongue.dims).toContain('2.5 proud');
    expect(CONNECTORS.dovetail.dims).toContain('neck 6 mm');
    expect(CONNECTORS.dovetail.dims).toContain('flare 10 mm');
    expect(CONNECTORS.boss.dims).toContain('Ø5.0 × 5.5');
  });
  it('dovetail is never auto-chosen — manual mode only (ENG §2.3)', () => {
    // Sweep the matrix space: no context may yield dovetail.
    for (const environment of ['indoor', 'sheltered', 'exposed'] as const) {
      for (const thicknessMm of [2, 5, 7, 10, 15]) {
        for (const seamLengthMm of [10, 40, 80]) {
          for (const hollow of [false, true]) {
            for (const removable of [false, true]) {
              for (const flushMount of [false, true]) {
                expect(
                  chooseConnector({ environment, thicknessMm, seamLengthMm, hollow, removable, flushMount }),
                ).not.toBe('dovetail');
              }
            }
          }
        }
      }
    }
  });
  it('a manual cut may carry a connector override — dovetail included', () => {
    const glyph = squareGlyph(300);
    const plan = planSplits([glyph], {
      ...baseOpts,
      usable: { x: 1000, y: 1000 },
      hollow: true,
      manualCuts: [{ glyphIndex: 0, axis: 'x', atMm: 150, connector: 'dovetail' }],
    });
    const cut = plan.cuts.find((c) => c.manual);
    expect(cut?.connector).toBe('dovetail');
    // Without the override the same cut takes the matrix pick.
    const auto = planSplits([glyph], {
      ...baseOpts,
      usable: { x: 1000, y: 1000 },
      hollow: true,
      manualCuts: [{ glyphIndex: 0, axis: 'x', atMm: 150 }],
    });
    expect(auto.cuts.find((c) => c.manual)?.connector).toBe('bridge');
  });
});

describe('seam scoring (ENG §2.2)', () => {
  it('a seam through a counter is hard-rejected', () => {
    const g = tubeGlyph();
    expect(seamRejection(g, 'x', 100, 40)).toBe('counter');
    expect(seamRejection(g, 'x', 30, 40)).toBeNull();
  });
  it('slivers are hard-rejected', () => {
    const g = squareGlyph(200);
    expect(seamRejection(g, 'x', 6, 40)).toBe('sliver');
  });
  it('corner-snapped seams score better than face-centre seams on a block glyph', () => {
    const g = squareGlyph(200);
    const centre = scoreSeam(g, 'x', 100);
    const nearCorner = scoreSeam(g, 'x', 40);
    expect(centre.faceCentre).toBe(1);
    expect(nearCorner.cost).toBeLessThan(centre.cost);
  });
});

describe('planSplits', () => {
  it('a glyph that fits is one piece, no cuts, and it is the fit-test piece', () => {
    const plan = planSplits([squareGlyph(150)], {
      ...baseOpts,
      usable: usableBed(printerById('voron-350')!),
    });
    expect(plan.oversize).toBe(false);
    expect(plan.pieces.length).toBe(1);
    expect(plan.cuts.length).toBe(0);
    expect(plan.pieces[0]!.isFitTest).toBe(true);
    expect(Math.abs(plan.volumeErrorPct)).toBeLessThan(0.5);
  });

  it('a 300 mm square on an A1 mini splits into bed-fitting pieces with conserved volume', () => {
    const usable = usableBed(printerById('a1-mini')!);
    const plan = planSplits([squareGlyph(300)], { ...baseOpts, usable });
    expect(plan.oversize).toBe(true);
    expect(plan.pieces.length).toBe(4);
    for (const piece of plan.pieces) {
      const fitsNormal = piece.widthMm <= usable.x + 1e-9 && piece.heightMm <= usable.y + 1e-9;
      const fitsRotated = piece.heightMm <= usable.x + 1e-9 && piece.widthMm <= usable.y + 1e-9;
      expect(fitsNormal || fitsRotated).toBe(true);
    }
    expect(Math.abs(plan.volumeErrorPct)).toBeLessThan(0.5);
    expect(plan.pieces[0]!.number).toBe(1);
    expect(plan.pieces[0]!.isFitTest).toBe(true);
  });

  it('the O glyph never gets a seam through its counter', () => {
    const usable = usableBed(printerById('a1-mini')!);
    const plan = planSplits([tubeGlyph()], { ...baseOpts, usable });
    expect(plan.cuts.length).toBeGreaterThan(0);
    for (const cut of plan.cuts) {
      if (cut.axis === 'x') {
        expect(cut.atMm <= 60 || cut.atMm >= 140).toBe(true);
      }
    }
    expect(Math.abs(plan.volumeErrorPct)).toBeLessThan(0.5);
  });

  it('manual cuts are honoured and marked', () => {
    const plan = planSplits([squareGlyph(150)], {
      ...baseOpts,
      usable: usableBed(printerById('voron-350')!),
      manualCuts: [{ glyphIndex: 0, axis: 'x', atMm: 75 }],
    });
    expect(plan.pieces.length).toBe(2);
    expect(plan.cuts.some((c) => c.manual)).toBe(true);
  });

  it('real font: BAKERY at 250 mm on an A1 mini — every piece fits, volume conserved', () => {
    const font = loadAnton();
    const layout = layoutText(font, 'BAKERY', 250);
    const usable = usableBed(printerById('a1-mini')!);
    const plan = planSplits(layout.glyphs, { ...baseOpts, usable });
    expect(plan.oversize).toBe(true);
    expect(plan.pieces.length).toBeGreaterThan(6);
    for (const piece of plan.pieces) {
      const fitsNormal = piece.widthMm <= usable.x + 1e-9 && piece.heightMm <= usable.y + 1e-9;
      const fitsRotated = piece.heightMm <= usable.x + 1e-9 && piece.widthMm <= usable.y + 1e-9;
      expect(fitsNormal || fitsRotated).toBe(true);
    }
    expect(Math.abs(plan.volumeErrorPct)).toBeLessThan(0.5);
    expect(plan.pieces.filter((p) => p.isFitTest).length).toBe(1);
    // Every cut carries a connector from the proven set.
    for (const cut of plan.cuts) expect(CONNECTORS[cut.connector]).toBeDefined();
  });
});
