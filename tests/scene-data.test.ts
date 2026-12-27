import { describe, expect, it } from 'vitest';
import {
  cutPlanes,
  emitterCentreZ,
  ledScenePoints,
  lightRoomMm,
  pieceNumbersByGlyph,
  stripSample,
  weatherScene,
  wireOutRun,
  wiringScene,
} from '../src/viewport/scene-data';
import { ledProduct } from '../src/led/products';
import { FACE_T_MM } from '../src/kernel/part-set';
import type { GlyphLedLayout } from '../src/led/layout';
import type { PowerPlan } from '../src/led/power';
import type { WeatherResolution } from '../src/weather/weatherproof';
import type { SplitPlan } from '../src/splitting/planner';

function glyph(over: Partial<GlyphLedLayout> = {}): GlyphLedLayout {
  return {
    glyphIndex: 0,
    char: 'Y',
    runs: [],
    totalLengthMm: 0,
    fittedLengthMm: 0,
    offcutMm: 0,
    watts: 0,
    moduleCount: 0,
    narrowestStrokeMm: 20,
    minClearWidthMm: 14,
    maxClearWidthMm: 30,
    innerWidthMm: 100,
    innerHeightMm: 140,
    wireHole: { x: 50, y: 12, diameterMm: 5 },
    joints: 0,
    pathPoints: [
      [10, 20],
      [30, 20],
      [50, 20],
    ],
    section: null,
    ...over,
  } as GlyphLedLayout;
}

describe('emitter z + light room (same constants as the old section plate)', () => {
  const strip = ledProduct('strip-10mm-120-24v');
  const neon = ledProduct('neon-6x12');
  it('strip sits on the base', () => {
    expect(emitterCentreZ(strip, 40, 3)).toBe(3 + strip.heightMm / 2);
  });
  it('neon tube hangs near the face', () => {
    expect(emitterCentreZ(neon, 40, 3)).toBe(40 - FACE_T_MM - neon.heightMm / 2);
  });
  it('light room matches the plate formula (screenshot case: depth 40)', () => {
    // diffuser inner face 38, strip top 3+2=5 → 33… plate showed 34 with
    // base 2: use base 2 to mirror the screenshot numbers exactly.
    expect(lightRoomMm(strip, 40, 2)).toBe(40 - FACE_T_MM - (2 + strip.heightMm));
    expect(lightRoomMm(neon, 40, 3)).toBe(neon.heightMm);
  });
});

describe('ledScenePoints', () => {
  it('keeps sign-space x/y and puts z at the emitter centre', () => {
    const s = ledScenePoints(glyph(), ledProduct('strip-10mm-120-24v'), 40, 3);
    expect(s.totalPoints).toBe(3);
    expect(s.points[0]).toEqual({ x: 10, y: 20, z: 3 + 1 });
    expect(s.isNeon).toBe(false);
  });
  it('stride-samples a long path but never invents points', () => {
    const many: Array<[number, number]> = Array.from({ length: 5000 }, (_, i) => [i, i % 7]);
    const s = ledScenePoints(glyph({ pathPoints: many }), ledProduct('strip-10mm-120-24v'), 40, 3);
    expect(s.totalPoints).toBe(5000);
    expect(s.points.length).toBeLessThanOrEqual(420);
    expect(s.points.every((p) => many.some(([x, y]) => x === p.x && y === p.y))).toBe(true);
  });
});

describe('wireOutRun', () => {
  it('goes through the back from the real hole', () => {
    const run = wireOutRun(glyph());
    expect(run?.from).toEqual({ x: 50, y: 12, z: 0 });
    expect(run?.to.z).toBeLessThan(0);
    expect(run?.diameterMm).toBe(5);
  });
  it('is null when the letter has no hole', () => {
    expect(wireOutRun(glyph({ wireHole: null }))).toBeNull();
  });
});

describe('wiringScene', () => {
  const power = {
    lit: true,
    voltage: 24,
    branches: [
      { glyphIndex: 0, char: 'Y', fuseA: 3 },
      { glyphIndex: 1, char: 'A', fuseA: 3 },
    ],
    psu: { watts: 60, dims: [110, 50, 32] },
    psuPos: { x: 100, y: -45 },
  } as unknown as PowerPlan;
  it('uses the real psu dims and one run per letter hole', () => {
    const glyphs = [glyph(), glyph({ glyphIndex: 1, char: 'A', wireHole: { x: 160, y: 10, diameterMm: 5 } })];
    const s = wiringScene(power, glyphs, 1, 40, 'external');
    expect(s.psu.dims).toEqual([110, 50, 32]);
    expect(s.psu.centre.z).toBe(-32 / 2 - 4); // behind the sign
    expect(s.runs).toHaveLength(2);
    expect(s.runs[1]?.isGland).toBe(true);
    expect(s.runs[0]?.isGland).toBe(false);
    expect(s.commonFuseA).toBe(3);
  });
  it('inside-letter psu sits mid-depth', () => {
    const s = wiringScene(power, [glyph()], null, 40, 'inside-largest-letter');
    expect(s.psu.centre.z).toBe(20);
  });
});

describe('weatherScene', () => {
  it('flattens the real drains (sign space) and finds the gland at the wire hole', () => {
    const weather = {
      drainsPerGlyph: [[{ x: 20, y: 4, diameterMm: 4 }], []],
      glandGlyphIndex: 0,
    } as unknown as WeatherResolution;
    const s = weatherScene(weather, [glyph(), glyph({ glyphIndex: 1 })]);
    expect(s.drains).toEqual([{ x: 20, y: 4, z: 0, glyphIndex: 0, diameterMm: 4 }]);
    expect(s.gland?.pos).toEqual({ x: 50, y: 12, z: -7 });
  });
});

describe('cutPlanes + piece numbers', () => {
  const plan = {
    cuts: [{ id: 'c1', glyphIndex: 0, axis: 'x', atMm: 210, connector: 'bridge', manual: false }],
    pieces: [
      { number: 1, glyphIndex: 0 },
      { number: 2, glyphIndex: 0 },
      { number: 3, glyphIndex: 1 },
    ],
  } as unknown as SplitPlan;
  it('spans the real glyph bounds at the real cut position', () => {
    const planes = cutPlanes(plan, [
      { minX: 160, minY: 0, widthMm: 100, heightMm: 150 },
      { minX: 270, minY: 0, widthMm: 90, heightMm: 150 },
    ]);
    expect(planes[0]).toMatchObject({ axis: 'x', atMm: 210, minX: 160, widthMm: 100 });
  });
  it('groups piece numbers by glyph', () => {
    expect(pieceNumbersByGlyph(plan).get(0)).toEqual([1, 2]);
  });
});

describe('stripSample (real scale)', () => {
  it('dots at the real pitch, cut marks at the real cut interval', () => {
    const strip = ledProduct('strip-10mm-120-24v'); // 120 LED/m → 8.33mm pitch, cut 25mm?
    const s = stripSample(strip, 120);
    const pitch = 1000 / strip.ledsPerM;
    expect(s.emitterXs[0]).toBeCloseTo(pitch / 2);
    expect(s.emitterXs[1]! - s.emitterXs[0]!).toBeCloseTo(pitch);
    expect(s.cutXs.every((x) => x % strip.cutEveryMm === 0)).toBe(true);
    expect(s.widthMm).toBe(strip.widthMm);
  });
  it('modules are blocks at module pitch; neon has no dots', () => {
    const mod = ledProduct('module-3led');
    const sm = stripSample(mod, 240);
    expect(sm.isModule).toBe(true);
    expect(sm.emitterXs.length).toBeGreaterThan(0);
    expect(sm.emitterXs[1]! - sm.emitterXs[0]!).toBeCloseTo(mod.modulePitchMm!);
    const sn = stripSample(ledProduct('neon-6x12'), 120);
    expect(sn.isNeon).toBe(true);
    expect(sn.emitterXs).toHaveLength(0);
    expect(sn.cutXs).toHaveLength(0);
  });
});

/* ================= Wave 8A helpers ================= */
import {
  buildPartsScene,
  connectorPartIds,
  finishFor,
  focusParts,
  nightGlow,
  spotStrengthForVerdict,
  timelineVisibility,
} from '../src/viewport/scene-data';
import type { KitPart } from '../src/kernel/part-set';

function kitPart(over: Partial<KitPart>): KitPart {
  return {
    id: 'x',
    glyphIndex: 0,
    char: 'B',
    pieceNumber: 1,
    role: 'base',
    name: 'part',
    file: 'parts/x.stl',
    mesh: { vertProperties: new Float32Array(0), triVerts: new Uint32Array(0), numProp: 3, volumeMm3: 0 },
    volumeMm3: 0,
    grams: 1,
    sizeMm: [10, 10, 10],
    preRotZ: 0,
    printOrder: 1,
    glyphMin: [0, 0],
    ...over,
  } as KitPart;
}

const kit: KitPart[] = [
  kitPart({ id: '01-b-base', pieceNumber: 1, role: 'base', printOrder: 1 }),
  kitPart({ id: '01-b-shell', pieceNumber: 1, role: 'shell', printOrder: 2 }),
  kitPart({ id: '02-a-base', pieceNumber: 2, role: 'base', printOrder: 3 }),
  kitPart({ id: 'c1-bridge', pieceNumber: null, role: 'connector', printOrder: 4 }),
  kitPart({ id: '01-b-face', pieceNumber: 1, role: 'face', printOrder: 5 }),
];

describe('parts scene invalidation', () => {
  const renderOptions = {
    colors: { face: '#ffffff', shell: '#333333', base: '#111111' },
    finish: finishFor('PLA'),
    focus: { kind: 'none' as const },
  };
  it('a geometry edit with the same part ID changes the build key', () => {
    const original = kitPart({ id: 'same', mesh: {
      vertProperties: new Float32Array([0, 0, 0, 10, 10, 10]),
      triVerts: new Uint32Array([0, 1, 0]), numProp: 3, volumeMm3: 1,
    } });
    const edited = { ...original, mesh: { ...original.mesh,
      vertProperties: new Float32Array([0, 0, 0, 20, 10, 10]),
    } };
    expect(buildPartsScene([original], renderOptions).buildKey)
      .not.toBe(buildPartsScene([edited], renderOptions).buildKey);
  });
  it('focus and timeline changes reuse geometry instead of building again', () => {
    const start = buildPartsScene(kit, renderOptions);
    const focused = buildPartsScene(kit, { ...renderOptions, focus: { kind: 'piece', pieceNumber: 1 } });
    const timeline = buildPartsScene(kit, { ...renderOptions, visibleOrders: new Set([1]) });
    expect(focused.buildKey).toBe(start.buildKey);
    expect(timeline.buildKey).toBe(start.buildKey);
    expect(focused.states['02-a-base']!.opacity).toBeLessThan(1);
    expect(timeline.states['01-b-shell']!.visible).toBe(false);
  });
});

describe('timelineVisibility (§6.1)', () => {
  it('t=0 → nothing, t=1 → all printOrders', () => {
    expect(timelineVisibility(kit, 0).size).toBe(0);
    expect([...timelineVisibility(kit, 1)].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });
  it('t=k/N → exactly printOrders 1..k', () => {
    for (let k = 0; k <= kit.length; k++) {
      const vis = timelineVisibility(kit, k / kit.length);
      expect([...vis].sort((a, b) => a - b)).toEqual(
        Array.from({ length: k }, (_, i) => i + 1),
      );
    }
  });
  it('clamps out-of-range t', () => {
    expect(timelineVisibility(kit, -0.5).size).toBe(0);
    expect(timelineVisibility(kit, 2).size).toBe(kit.length);
  });
});

describe('focusParts (§5.2)', () => {
  it('returns exactly the ids with that pieceNumber', () => {
    expect(focusParts(kit, 1).sort()).toEqual(['01-b-base', '01-b-face', '01-b-shell']);
    expect(focusParts(kit, 2)).toEqual(['02-a-base']);
    expect(focusParts(kit, 99)).toEqual([]);
  });
  it('connectors focus returns only role connector', () => {
    expect(connectorPartIds(kit)).toEqual(['c1-bridge']);
  });
});

describe('finishFor (§2.3 table, hard-coded for 8A)', () => {
  it('matches the spec table', () => {
    expect(finishFor('pla')).toMatchObject({ label: 'Satin', roughness: 0.55 });
    expect(finishFor('petg')).toMatchObject({ label: 'Glossy', roughness: 0.3 });
    expect(finishFor('asa')).toMatchObject({ label: 'Matte', roughness: 0.72 });
  });
  it('lightBoost = 1 + (0.55 − roughness) × 0.6', () => {
    expect(finishFor('pla').lightBoost).toBeCloseTo(1);
    expect(finishFor('petg').lightBoost).toBeCloseTo(1.15);
    expect(finishFor('asa').lightBoost).toBeCloseTo(0.898);
  });
});

describe('nightGlow (§5.1) — all six modes', () => {
  const colors = { face: '#FFF6E0', shell: '#2E7CF6' };
  const diffusion = { verdict: 'scallop' as const, pMm: 8.33 };
  it('front: face 0.85, shell 0', () => {
    const g = nightGlow('front', colors, diffusion);
    expect(g.enabled).toBe(true);
    expect(g.faceEmissive).toBe(0.85);
    expect(g.shellEmissive).toBe(0);
    expect(g.faceColor).toBe('#FFF6E0');
    expect(g.haloLight).toBe(false);
  });
  it('front-sides: face 0.85, shell 0.25', () => {
    const g = nightGlow('front-sides', colors, diffusion);
    expect(g.faceEmissive).toBe(0.85);
    expect(g.shellEmissive).toBe(0.25);
    expect(g.shellColor).toBe('#2E7CF6');
  });
  it('sides: shell 0.7, face 0', () => {
    const g = nightGlow('sides', colors, diffusion);
    expect(g.shellEmissive).toBe(0.7);
    expect(g.faceEmissive).toBe(0);
  });
  it('halo: ~0.03 both + halo light', () => {
    const g = nightGlow('halo', colors, diffusion);
    expect(g.faceEmissive).toBe(0.03);
    expect(g.shellEmissive).toBe(0.03);
    expect(g.haloLight).toBe(true);
  });
  it('neon: face 0.5 × coral approximation', () => {
    const g = nightGlow('neon', colors, diffusion);
    expect(g.faceEmissive).toBe(0.5);
    expect(g.faceColor).toBe('#FF6B57');
  });
  it('none: disabled, no spots', () => {
    const g = nightGlow('none', colors, diffusion);
    expect(g.enabled).toBe(false);
    expect(g.faceEmissive).toBe(0);
    expect(g.shellEmissive).toBe(0);
    expect(g.spotStrength).toBe(0);
  });
  it('carries the real pitch through', () => {
    expect(nightGlow('front', colors, diffusion).spotPitchMm).toBe(8.33);
  });
});

describe('verdict → spot strength table (§1.2/§5.1)', () => {
  it('even 0, scallop 0.35, dots 0.85', () => {
    expect(spotStrengthForVerdict('even')).toBe(0);
    expect(spotStrengthForVerdict('scallop')).toBe(0.35);
    expect(spotStrengthForVerdict('dots')).toBe(0.85);
  });
  it('nightGlow exposes the same table', () => {
    const colors = { face: '#FFF6E0', shell: '#2E7CF6' };
    expect(nightGlow('front', colors, { verdict: 'even', pMm: 10 }).spotStrength).toBe(0);
    expect(nightGlow('front', colors, { verdict: 'dots', pMm: 10 }).spotStrength).toBe(0.85);
  });
});

/* ================= Wave 8B helpers ================= */
import {
  bedLoads,
  connectorVisibility,
  plansByPrinter,
  wallScene,
} from '../src/viewport/scene-data';
import { shelfPack } from '../src/ui/bedplate';
import { MATERIALS, MATERIAL_IDS } from '../src/data/materials';
import { PRINTERS, printerById, usableBed } from '../src/data/printers';
import { planSplits } from '../src/splitting/planner';
import type { GlyphLayout } from '../src/text-layout/layout';

function squareGlyph(size: number, h = size): GlyphLayout {
  return {
    char: 'X',
    rings: [{ points: [[0, 0], [size, 0], [size, h], [0, h]] }],
    minX: 0,
    minY: 0,
    widthMm: size,
    heightMm: h,
    areaMm2: size * h,
  };
}
const planOpts = {
  depthMm: 40,
  environment: 'indoor' as const,
  flushMount: false,
  manualCuts: [],
  planKey: 'test',
};

describe('wallScene (§2.1)', () => {
  it('carries the spec constants exactly', () => {
    const w = wallScene({ widthMm: 1652, heightMm: 250 });
    expect(w.doorW).toBe(826);
    expect(w.doorH).toBe(2040);
    expect(w.personH).toBe(1700);
    expect(w.personW).toBe(460);
    expect(w.mountCentreMm).toBe(1500);
  });
  it('ratioToDoor = sign width / 826, sign dims pass through', () => {
    const w = wallScene({ widthMm: 1652, heightMm: 250 });
    expect(w.ratioToDoor).toBeCloseTo(2);
    expect(w.signW).toBe(1652);
    expect(w.signH).toBe(250);
    expect(wallScene({ widthMm: 413, heightMm: 100 }).ratioToDoor).toBeCloseTo(0.5);
  });
});

describe('bedLoads (§2.2)', () => {
  it('bands match shelfPack output for a fixture plan', () => {
    const a1mini = printerById('a1-mini')!;
    const plan = planSplits([squareGlyph(500, 250)], { ...planOpts, usable: usableBed(a1mini) });
    const loads = bedLoads(plan, a1mini);
    const { packed, bands } = shelfPack(plan, usableBed(a1mini));
    expect(loads.bands).toBe(bands);
    expect(loads.bands).toBeGreaterThan(1);
    const flat = loads.loads.flat();
    expect(flat).toHaveLength(packed.length);
    for (const pp of packed) {
      expect(flat).toContainEqual(pp);
      expect(loads.loads[pp.band]).toContainEqual(pp);
    }
    expect(loads.usable).toEqual({ x: 174, y: 174 });
  });
  it('a sign that fits whole is one load', () => {
    const kobra = printerById('kobra-3-max')!;
    const plan = planSplits([squareGlyph(200)], { ...planOpts, usable: usableBed(kobra) });
    const loads = bedLoads(plan, kobra);
    expect(loads.bands).toBe(1);
    expect(loads.loads[0]).toHaveLength(plan.pieces.length);
  });
});

describe('plansByPrinter (§2.2 memo source)', () => {
  it('returns a plan for all 12 presets', () => {
    const map = plansByPrinter([squareGlyph(300, 200)], planOpts);
    expect(map.size).toBe(PRINTERS.length);
    for (const pr of PRINTERS) {
      const pl = map.get(pr.id);
      expect(pl, pr.id).toBeDefined();
      expect(pl!.pieces.length).toBeGreaterThan(0);
    }
  });
  it('adds the custom bed when one is set', () => {
    const map = plansByPrinter([squareGlyph(300, 200)], {
      ...planOpts,
      customBed: { x: 220, y: 220, z: 250, margin: 3, nozzle: 0.4 },
    });
    expect(map.size).toBe(PRINTERS.length + 1);
    expect(map.get('custom')!.pieces.length).toBeGreaterThan(0);
  });
  it('small beds need at least as many pieces as big beds', () => {
    const map = plansByPrinter([squareGlyph(300, 200)], planOpts);
    expect(map.get('a1-mini')!.pieces.length).toBeGreaterThanOrEqual(
      map.get('kobra-3-max')!.pieces.length,
    );
  });
});

describe('connectorVisibility (§2.4)', () => {
  const planWith = (connectors: string[]) =>
    ({
      cuts: connectors.map((connector, i) => ({
        id: i + 1,
        glyphIndex: 0,
        axis: 'x',
        atMm: 50 * (i + 1),
        connector,
        manual: false,
      })),
      pieces: [],
    }) as unknown as SplitPlan;
  it('matches the spec table exactly', () => {
    const vis = connectorVisibility(
      planWith(['bridge', 'dovetail', 'tongue', 'plug', 'flush-key', 'dowel', 'boss']),
    );
    expect(vis.map((v) => [v.connector, v.visibility])).toEqual([
      ['bridge', 'back'],
      ['dovetail', 'back'],
      ['tongue', 'edge'],
      ['plug', 'edge'],
      ['flush-key', 'hidden'],
      ['dowel', 'hidden'],
      ['boss', 'hidden'],
    ]);
  });
  it('mixed plan: classes coexist; no cuts → empty', () => {
    const vis = connectorVisibility(planWith(['bridge', 'flush-key', 'tongue']));
    expect(vis.filter((v) => v.visibility === 'back')).toHaveLength(1);
    expect(vis.filter((v) => v.visibility === 'hidden')).toHaveLength(1);
    expect(vis.filter((v) => v.visibility === 'edge')).toHaveLength(1);
    expect(connectorVisibility(planWith([]))).toEqual([]);
  });
});

describe('finishFor (§2.3) — reads the Material.finish table', () => {
  it('covers every MaterialId and returns the table values', () => {
    for (const id of MATERIAL_IDS) {
      expect(finishFor(id)).toMatchObject({
        label: MATERIALS[id].finish.label,
        roughness: MATERIALS[id].finish.roughness,
      });
    }
    expect(MATERIALS.pla.finish).toEqual({ label: 'Satin', roughness: 0.55 });
    expect(MATERIALS.petg.finish).toEqual({ label: 'Glossy', roughness: 0.3 });
    expect(MATERIALS.asa.finish).toEqual({ label: 'Matte', roughness: 0.72 });
  });
});

/* ================= Wave 8C helpers ================= */
import {
  buyItemAnchor,
  contextScene,
  exitMarker,
  galleryCaptionWidthMm,
  psuSceneFocus,
  stripPointLayer,
} from '../src/viewport/scene-data';
import { fontSample, FONTS } from '../src/text-layout/fonts';
import { parseFont, layoutText } from '../src/text-layout/layout';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

describe('contextScene (§4.1)', () => {
  it('indoor: no roof, no rain, warm ground tint', () => {
    const s = contextScene('indoor');
    expect(s.roof).toBe(false);
    expect(s.rainZone).toBe('none');
    expect(s.hemiGround).toBe(0xffe8c8);
    expect(s.caption).toContain('dry room');
  });
  it('sheltered: roof on, rain only in the gutters, slant −10°', () => {
    const s = contextScene('sheltered');
    expect(s.roof).toBe(true);
    expect(s.rainZone).toBe('gutters');
    expect(s.rainSlantDeg).toBe(-10);
  });
  it('exposed: no roof, full rain, wet wall ×0.8, harder sun', () => {
    const s = contextScene('exposed');
    expect(s.roof).toBe(false);
    expect(s.rainZone).toBe('full');
    expect(s.rainSlantDeg).toBe(-4);
    expect(s.wallMul).toBe(0.8);
    expect(s.sunScale).toBeGreaterThan(contextScene('indoor').sunScale);
    expect(s.caption).toContain('the rain is just a picture');
  });
});

describe('psuSceneFocus (§4.2)', () => {
  const glyphs = [
    { minX: 0, minY: 0, widthMm: 100, heightMm: 150 },
    { minX: 120, minY: 0, widthMm: 200, heightMm: 150 },
  ];
  const power = {
    psuPos: { x: -60, y: -45 },
    psuHost: { hostGlyphIndex: 1, hostChar: 'A', fits: true, shadowPct: 10 },
  } as unknown as PowerPlan;
  it('inside → host glyph centre', () => {
    const f = psuSceneFocus('inside-largest-letter', power, glyphs);
    expect(f.target).toEqual({ x: 220, y: 75 });
  });
  it('remote → target x is left of the layout minX', () => {
    const f = psuSceneFocus('remote', power, glyphs);
    expect(f.target.x).toBe(-60);
    expect(f.target.x).toBeLessThan(Math.min(...glyphs.map((g) => g.minX)));
  });
  it('behind → sign centre', () => {
    const f = psuSceneFocus('external', power, glyphs);
    expect(f.target).toEqual({ x: 160, y: 75 });
    expect(f.radius).toBeNull();
  });
});

describe('exitMarker (§4.3)', () => {
  const lg = { minX: 200, minY: 0, widthMm: 90, heightMm: 150 };
  it('uses the real wire hole when present', () => {
    const m = exitMarker({ wireHole: { x: 240, y: 14 } }, lg);
    expect(m.hasHole).toBe(true);
    expect(m.pos).toEqual({ x: 240, y: 14 });
    expect(m.cableTo.y).toBeLessThan(0);
  });
  it('falls back to glyph bottom-centre when the hole is null', () => {
    const m = exitMarker({ wireHole: null }, lg);
    expect(m.hasHole).toBe(false);
    expect(m.pos).toEqual({ x: 245, y: 0 });
  });
});

describe('buyItemAnchor (§6.2)', () => {
  const parts = [
    kitPart({ id: 'g1', role: 'gasket' }),
    kitPart({ id: 'b1', role: 'connector', connector: 'boss' } as Partial<KitPart>),
    kitPart({ id: 'br1', role: 'connector', connector: 'bridge' } as Partial<KitPart>),
    kitPart({ id: 's1', role: 'shell' }),
  ];
  const baseCtx = {
    power: { lit: true, branches: [{ glyphIndex: 0 }] } as unknown as PowerPlan,
    led: { glyphs: [{ wireHole: { x: 1, y: 2 }, pathPoints: [[0, 0]] }] },
    weather: { glandGlyphIndex: null } as unknown as WeatherResolution,
    parts,
    plan: { cuts: [{ id: 1 }] } as unknown as SplitPlan,
  };
  it('gland anchor is null indoors (glandGlyphIndex null)', () => {
    expect(buyItemAnchor('gland', baseCtx)).toBeNull();
  });
  it('gland anchor outdoors points at the gland glyph, back view', () => {
    const ctx = { ...baseCtx, weather: { glandGlyphIndex: 0 } as unknown as WeatherResolution };
    const a = buyItemAnchor('gland', ctx);
    expect(a).toMatchObject({ view: 'back', focusKind: 'glyph', glyphIndex: 0 });
  });
  it('gasket anchor contains only role gasket part ids', () => {
    expect(buyItemAnchor('gasket', baseCtx)?.partIds).toEqual(['g1']);
    expect(buyItemAnchor('gasket', { ...baseCtx, parts: [kitPart({ id: 's1', role: 'shell' })] })).toBeNull();
  });
  it('joints anchor contains only boss connector parts', () => {
    expect(buyItemAnchor('joints', baseCtx)?.partIds).toEqual(['b1']);
  });
  it('psu/strip/fuses/seams anchors follow their sources', () => {
    expect(buyItemAnchor('psu', baseCtx)).toMatchObject({ view: 'back', focusKind: 'psu' });
    expect(buyItemAnchor('strip', baseCtx)).toMatchObject({ view: 'three-quarter' });
    expect(buyItemAnchor('fuses', baseCtx)).toMatchObject({ view: 'back' });
    expect(buyItemAnchor('seams', baseCtx)).toMatchObject({ view: 'three-quarter' });
    expect(buyItemAnchor('seams', { ...baseCtx, plan: { cuts: [] } as unknown as SplitPlan })).toBeNull();
  });
  it('strip point layer caps the total and keeps real points', () => {
    const many: Array<[number, number]> = Array.from({ length: 9000 }, (_, i) => [i, 1]);
    const pts = stripPointLayer(
      [glyph({ pathPoints: many }), glyph({ glyphIndex: 1, pathPoints: many })],
      ledProduct('strip-10mm-120-24v'),
      40,
      3,
    );
    expect(pts.length).toBeLessThanOrEqual(6000);
    expect(pts.length).toBeGreaterThan(1000);
  });
});

describe('fontSample (§1.1) + FontDef blurbs', () => {
  it('non-empty text is the sample, no example flag', () => {
    const s = fontSample('BAKERY');
    expect(s.sample).toBe('BAKERY');
    expect(s.isExample).toBe(false);
    expect(s.fontSizePx).toBe(40); // 300/6*1.6 = 80 → clamped to 40
  });
  it('empty / whitespace text → OPEN + example flag', () => {
    for (const t of ['', '   ']) {
      const s = fontSample(t);
      expect(s.sample).toBe('OPEN');
      expect(s.isExample).toBe(true);
    }
  });
  it('long words shrink to the 20px floor', () => {
    expect(fontSample('ABCDEFGHIJKLMNOPQRSTUVWX').fontSizePx).toBe(20);
    expect(fontSample('CAFE').fontSizePx).toBe(40);
  });
  it('blurbs match the spec copy exactly', () => {
    expect(FONTS.find((f) => f.id === 'anton')?.blurb).toBe('Tall and tight — fits narrow walls');
    expect(FONTS.find((f) => f.id === 'archivo-black')?.blurb).toBe(
      'The loudest — widest, heaviest letters',
    );
    expect(FONTS.find((f) => f.id === 'poppins-bold')?.blurb).toBe(
      'Round and friendly — easy to read up close',
    );
  });
});

describe('gallery caption width (§7.2)', () => {
  it('BAKERY at 150mm = layoutText width at 100mm × 1.5, rounded', () => {
    const path = fileURLToPath(
      new URL('../public/fonts/ArchivoBlack-Regular.ttf', import.meta.url),
    );
    const buf = readFileSync(path);
    const font = parseFont(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
    );
    const layout = layoutText(font, 'BAKERY', 100);
    expect(galleryCaptionWidthMm(layout.widthMm)).toBe(Math.round(layout.widthMm * 1.5));
    expect(layout.glyphCount).toBe(6);
  });
});
