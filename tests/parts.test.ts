import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseFont, layoutText, type Ring } from '../src/text-layout/layout';
import { buildExtrusion, setWasmLocator } from '../src/kernel/build-solid';
import {
  buildChannelParts,
  FACE_T_MM,
  type GlyphPartsInput,
} from '../src/kernel/build-parts';
import { isWatertight } from '../src/printability/mesh-math';

const require = createRequire(import.meta.url);
setWasmLocator(() => require.resolve('manifold-3d/manifold.wasm'));

function loadAnton() {
  const path = fileURLToPath(new URL('../public/fonts/Anton-Regular.ttf', import.meta.url));
  const buf = readFileSync(path);
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

const rectRing = (x0: number, y0: number, x1: number, y1: number): Ring => ({
  points: [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ],
});

function barGlyph(width: number, height: number, extra: Partial<GlyphPartsInput> = {}): GlyphPartsInput {
  return {
    rings: [rectRing(0, 0, width, height)],
    minX: 0,
    minY: 0,
    widthMm: width,
    heightMm: height,
    wireHole: null,
    pieces: [{ x0: 0, y0: 0, x1: width, y1: height }],
    cuts: [],
    ...extra,
  };
}

const PARAMS = { depthMm: 40, wallMm: 2.4, baseMm: 2.4, faceMm: FACE_T_MM };

describe('hollow shell kernel (Phase 4)', () => {
  it('builds a hollow letter: shell volume is the ring, well under the solid', async () => {
    const glyph = barGlyph(120, 40);
    const result = await buildChannelParts([glyph], PARAMS);
    const solid = await buildExtrusion(glyph.rings, 40);
    const shell = result.whole[0]!.shell;
    const shellH = 40 - PARAMS.baseMm - FACE_T_MM;
    // Ring cross-section: outer 120×40 minus inner (120−2w)×(40−2w).
    const ringArea = 120 * 40 - (120 - 4.8) * (40 - 4.8);
    expect(Math.abs(shell.volumeMm3 - ringArea * shellH)).toBeLessThan(ringArea * shellH * 0.01);
    expect(shell.volumeMm3).toBeLessThan(solid.volumeMm3 * 0.45);
    // Interior clear width = stroke − 2·wall, exactly what the LED
    // engine assumes: inner height 40 − 4.8 = 35.2 mm.
    const innerArea = 120 * 40 - shell.volumeMm3 / shellH;
    expect(Math.abs(innerArea / (120 - 4.8) - 35.2)).toBeLessThan(0.4);
    expect(result.fallbacks).toHaveLength(0);
  });

  it('every whole-glyph part is watertight with positive volume', async () => {
    const font = loadAnton();
    const layout = layoutText(font, 'O', 150);
    const g = layout.glyphs[0]!;
    const result = await buildChannelParts(
      [
        {
          rings: g.rings,
          minX: g.minX,
          minY: g.minY,
          widthMm: g.widthMm,
          heightMm: g.heightMm,
          wireHole: { x: g.minX + g.widthMm / 2, y: g.minY + g.heightMm / 2, diameterMm: 6 },
          pieces: [{ x0: 0, y0: 0, x1: g.widthMm, y1: g.heightMm }],
          cuts: [],
        },
      ],
      PARAMS,
    );
    for (const role of ['shell', 'base', 'face'] as const) {
      const mesh = result.whole[0]![role];
      expect(mesh.volumeMm3).toBeGreaterThan(0);
      expect(isWatertight(mesh)).toBe(true);
    }
    // The O is hollow: shell + base + face together weigh far less
    // than the old solid prism did.
    const solid = await buildExtrusion(layout.rings, 40);
    const total =
      result.whole[0]!.shell.volumeMm3 + result.whole[0]!.base.volumeMm3 + result.whole[0]!.face.volumeMm3;
    expect(total).toBeLessThan(solid.volumeMm3 * 0.7);
    // Conservation (PR-11 data): one piece per role = the source.
    for (const c of result.conservation) {
      expect(Math.abs(c.piecesMm3 - c.sourceMm3) / c.sourceMm3).toBeLessThan(0.005);
    }
  });

  it('drills the wire hole through the base at the planned point', async () => {
    const glyph = barGlyph(120, 40, {
      wireHole: { x: 60, y: 20, diameterMm: 6 },
    });
    const result = await buildChannelParts([glyph], PARAMS);
    const base = result.whole[0]!.base;
    const plateVol = 120 * 40 * PARAMS.baseMm;
    const holeVol = Math.PI * 3 * 3 * PARAMS.baseMm;
    expect(Math.abs(base.volumeMm3 - (plateVol - holeVol))).toBeLessThan(plateVol * 0.02);
  });

  it('split pieces conserve volume and carry a real bridge plate', async () => {
    const glyph = barGlyph(300, 40, {
      pieces: [
        { x0: 0, y0: 0, x1: 150, y1: 40 },
        { x0: 150, y0: 0, x1: 300, y1: 40 },
      ],
      cuts: [{ axis: 'x', atMm: 150, connector: 'bridge' }],
    });
    const result = await buildChannelParts([glyph], PARAMS);
    // 2 pieces × 3 roles + 1 bridge = 7 parts.
    expect(result.parts).toHaveLength(7);
    const bridge = result.parts.find((p) => p.key === 'g0:cut0:bridge')!;
    expect(Math.abs(bridge.volumeMm3 - 16 * 5 * 2)).toBeLessThan(8);
    expect(result.connectorOutcomes[0]!.applied).toBe(true);
    for (const c of result.conservation) {
      expect(Math.abs(c.piecesMm3 - c.sourceMm3) / c.sourceMm3).toBeLessThan(0.01);
    }
    for (const part of result.parts) expect(isWatertight(part)).toBe(true);
  });

  it('flush key: pockets + key when the base is thick enough, honest omission when not', async () => {
    const twoPieces = {
      pieces: [
        { x0: 0, y0: 0, x1: 150, y1: 40 },
        { x0: 150, y0: 0, x1: 300, y1: 40 },
      ],
      cuts: [{ axis: 'x' as const, atMm: 150, connector: 'flush-key' as const }],
    };
    const thick = await buildChannelParts([barGlyph(300, 40, twoPieces)], {
      ...PARAMS,
      baseMm: 3.0,
    });
    expect(thick.connectorOutcomes[0]!.applied).toBe(true);
    const key = thick.parts.find((p) => p.key.includes('flush-key'))!;
    expect(Math.abs(key.volumeMm3 - 16 * 5 * 1.3)).toBeLessThan(6);
    const basePieces = thick.parts.filter((p) => p.key.endsWith(':base'));
    const baseSum = basePieces.reduce((s, p) => s + p.volumeMm3, 0);
    // Pockets removed material from the two base halves.
    expect(baseSum).toBeLessThan(300 * 40 * 3.0 - 100);

    const thin = await buildChannelParts([barGlyph(300, 40, twoPieces)], PARAMS);
    expect(thin.connectorOutcomes[0]!.applied).toBe(false);
    expect(thin.connectorOutcomes[0]!.reason).toContain('2.7');
    expect(thin.parts.find((p) => p.key.includes('flush-key'))).toBeUndefined();
  });

  it('dowel and plug verify on a thick solid letter (hollow fallback) and land as geometry', async () => {
    // A 16 mm stroke with a 10 mm wall cannot hollow — the kernel falls
    // back to a solid shell (PR-06), which is exactly the material the
    // solid-letter connectors were designed for (ENG §2.3).
    const solidParams = { ...PARAMS, wallMm: 10 };
    const dowelGlyph = barGlyph(200, 16, {
      pieces: [
        { x0: 0, y0: 0, x1: 100, y1: 16 },
        { x0: 100, y0: 0, x1: 200, y1: 16 },
      ],
      cuts: [{ axis: 'x', atMm: 100, connector: 'dowel' }],
    });
    const dowel = await buildChannelParts([dowelGlyph], solidParams);
    expect(dowel.fallbacks).toHaveLength(1);
    expect(dowel.connectorOutcomes[0]!.applied).toBe(true);
    const pin = dowel.parts.find((p) => p.key.includes('dowel'))!;
    expect(pin.volumeMm3).toBeGreaterThan(100); // Ø4 × 12 pin, flat chord cut
    expect(pin.volumeMm3).toBeLessThan(Math.PI * 4 * 12);

    const plugGlyph = barGlyph(200, 16, {
      pieces: [
        { x0: 0, y0: 0, x1: 100, y1: 16 },
        { x0: 100, y0: 0, x1: 200, y1: 16 },
      ],
      cuts: [{ axis: 'x', atMm: 100, connector: 'plug' }],
    });
    const plug = await buildChannelParts([plugGlyph], solidParams);
    expect(plug.connectorOutcomes[0]!.applied).toBe(true);
  });

  it('dowel is omitted with a reason on a true hollow letter (bore would break through)', async () => {
    const glyph = barGlyph(300, 40, {
      pieces: [
        { x0: 0, y0: 0, x1: 150, y1: 40 },
        { x0: 150, y0: 0, x1: 300, y1: 40 },
      ],
      cuts: [{ axis: 'x', atMm: 150, connector: 'dowel' }],
    });
    const result = await buildChannelParts([glyph], PARAMS);
    expect(result.connectorOutcomes[0]!.applied).toBe(false);
    expect(result.connectorOutcomes[0]!.reason).toContain('break through');
  });
});

describe('Phase 8 connectors — tongue dims, dovetail, bosses', () => {
  const splitBar = (connector: GlyphPartsInput['cuts'][number]['connector']) =>
    barGlyph(300, 40, {
      pieces: [
        { x0: 0, y0: 0, x1: 150, y1: 40 },
        { x0: 150, y0: 0, x1: 300, y1: 40 },
      ],
      cuts: [{ axis: 'x', atMm: 150, connector }],
    });
  const shellVol = (r: Awaited<ReturnType<typeof buildChannelParts>>, piece: number) =>
    r.parts.find((p) => p.key === `g0:p${piece}:shell`)!.volumeMm3;
  const baseVol = (r: Awaited<ReturnType<typeof buildChannelParts>>, piece: number) =>
    r.parts.find((p) => p.key === `g0:p${piece}:base`)!.volumeMm3;

  it('tongue & groove: groove is the spec 2.8 mm deep, tongue 2.5 proud (ENG §2.3)', async () => {
    // Solid-fallback bar (16 mm stroke, 10 mm wall) — the material the
    // tongue was designed for, same fixture as the plug test.
    const solidParams = { ...PARAMS, wallMm: 10 };
    const mk = (connector: 'tongue' | 'none') =>
      barGlyph(200, 16, {
        pieces: [
          { x0: 0, y0: 0, x1: 100, y1: 16 },
          { x0: 100, y0: 0, x1: 200, y1: 16 },
        ],
        cuts: [{ axis: 'x', atMm: 100, connector }],
      });
    const tongue = await buildChannelParts([mk('tongue')], solidParams);
    expect(tongue.connectorOutcomes[0]!.applied).toBe(true);
    const none = await buildChannelParts([mk('none')], solidParams);
    // Seam interval span is 16 → tongue runs max(6, 0.8·16) = 12.8 mm;
    // groove cutter is 0.6 wider. Groove volume out of B:
    // 2.8 deep × 13.4 along × 3.6 thick.
    const grooveOut = shellVol(none, 1) - shellVol(tongue, 1);
    expect(Math.abs(grooveOut - 2.8 * 13.4 * 3.6)).toBeLessThan(6);
    // Tongue gained by A: the proud part only, 2.5 × 12.8 × 3.
    const tongueGain = shellVol(tongue, 0) - shellVol(none, 0);
    expect(Math.abs(tongueGain - 2.5 * 12.8 * 3)).toBeLessThan(6);
    for (const part of tongue.parts) expect(isWatertight(part)).toBe(true);
  });

  it('dovetail: rails form on the back and the key is a separate watertight part', async () => {
    const result = await buildChannelParts([splitBar('dovetail')], PARAMS);
    expect(result.connectorOutcomes[0]!.applied).toBe(true);
    const key = result.parts.find((p) => p.key === 'g0:cut0:dovetail')!;
    expect(key).toBeDefined();
    // Keyway length L = min(40, 300 − 2) = 40; key is 39.5 long with the
    // spec profile shrunk 0.25/side: (9.5 + 5.5)/2 × 2.75 trapezoid.
    const keyProfileArea = ((9.5 + 5.5) / 2) * 2.75;
    expect(key.volumeMm3).toBeLessThan(keyProfileArea * 39.5);
    expect(key.volumeMm3).toBeGreaterThan(keyProfileArea * 39.5 - 25); // chamfer bite only
    expect(isWatertight(key)).toBe(true);
    // Rails landed on both base pieces: each gains its half of the
    // two-rail cross-section (18 mm² per rail) over ~20 mm of keyway.
    const none = await buildChannelParts([splitBar('none')], PARAMS);
    expect(baseVol(result, 0) - baseVol(none, 0)).toBeGreaterThan(500);
    expect(baseVol(result, 1) - baseVol(none, 1)).toBeGreaterThan(500);
    for (const part of result.parts) expect(isWatertight(part)).toBe(true);
  });

  it('dovetail is refused where the back-plate run is too short', async () => {
    const glyph = barGlyph(20, 40, {
      pieces: [
        { x0: 0, y0: 0, x1: 10, y1: 40 },
        { x0: 10, y0: 0, x1: 20, y1: 40 },
      ],
      cuts: [{ axis: 'x', atMm: 10, connector: 'dovetail' }],
    });
    const result = await buildChannelParts([glyph], PARAMS);
    expect(result.connectorOutcomes[0]!.applied).toBe(false);
    expect(result.connectorOutcomes[0]!.reason).toContain('straight run');
    expect(result.parts.find((p) => p.key.includes('dovetail'))).toBeUndefined();
  });

  it('dovetail is refused where the slide path exits through a curve', async () => {
    // Quad whose entry-side edge slants 20 mm over its 40 mm height:
    // the plate edge moves 5 mm within ±5 mm of the keyway centreline.
    const slant: Ring = {
      points: [
        [20, 0],
        [80, 0],
        [80, 40],
        [0, 40],
      ],
    };
    const glyph: GlyphPartsInput = {
      rings: [slant],
      minX: 0,
      minY: 0,
      widthMm: 80,
      heightMm: 40,
      wireHole: null,
      pieces: [
        { x0: 0, y0: 0, x1: 40, y1: 40 },
        { x0: 40, y0: 0, x1: 80, y1: 40 },
      ],
      cuts: [{ axis: 'x', atMm: 40, connector: 'dovetail' }],
    };
    const result = await buildChannelParts([glyph], PARAMS);
    expect(result.connectorOutcomes[0]!.applied).toBe(false);
    expect(result.connectorOutcomes[0]!.reason).toContain('curve');
  });

  it('bosses: posts stand on both plates, pocket + clearance bored, volumes prove it', async () => {
    const result = await buildChannelParts([splitBar('boss')], PARAMS);
    expect(result.connectorOutcomes[0]!.applied).toBe(true);
    const none = await buildChannelParts([splitBar('none')], PARAMS);
    // Post: π·4.5² × hb (hb = min(12, shellH − 1) = 12). A loses the
    // Ø3.4 clearance through it; B loses the Ø5.0 × 5.5 insert pocket.
    const postVol = Math.PI * 4.5 * 4.5 * 12;
    const gainA = baseVol(result, 0) - baseVol(none, 0);
    const gainB = baseVol(result, 1) - baseVol(none, 1);
    expect(gainA).toBeGreaterThan(postVol - Math.PI * 1.7 * 1.7 * 9.8 - 30);
    expect(gainA).toBeLessThan(postVol);
    expect(gainB).toBeGreaterThan(postVol - Math.PI * 2.5 * 2.5 * 5.5 - 30);
    expect(gainB).toBeLessThan(postVol);
    for (const part of result.parts) expect(isWatertight(part)).toBe(true);
  });

  it('bosses are refused in a channel too shallow for the insert pocket', async () => {
    const shallow = { ...PARAMS, depthMm: 12 }; // shellH = 7.6 < 9
    const result = await buildChannelParts([splitBar('boss')], shallow);
    expect(result.connectorOutcomes[0]!.applied).toBe(false);
    expect(result.connectorOutcomes[0]!.reason).toContain('9 mm deep');
  });

  it('bosses are refused when the wire hole eats the post footprint (witness)', async () => {
    const glyph = barGlyph(300, 40, {
      wireHole: { x: 145, y: 20, diameterMm: 6 },
      pieces: [
        { x0: 0, y0: 0, x1: 150, y1: 40 },
        { x0: 150, y0: 0, x1: 300, y1: 40 },
      ],
      cuts: [{ axis: 'x', atMm: 150, connector: 'boss' }],
    });
    const result = await buildChannelParts([glyph], PARAMS);
    expect(result.connectorOutcomes[0]!.applied).toBe(false);
    expect(result.connectorOutcomes[0]!.reason).toContain('back plate');
  });
});
