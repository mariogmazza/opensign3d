import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { unzipSync, strFromU8 } from 'fflate';
import { parseFont, layoutText } from '../src/text-layout/layout';
import { setWasmLocator } from '../src/kernel/build-solid';
import { buildChannelParts, FACE_T_MM, type GlyphPartsInput } from '../src/kernel/build-parts';
import { assemblePartSet, type GlyphPieceMap } from '../src/kernel/part-set';
import { planSplits } from '../src/splitting/planner';
import { layoutLeds } from '../src/led/layout';
import { ledProduct } from '../src/led/products';
import { planPower } from '../src/led/power';
import { material } from '../src/data/materials';
import { resolvePrinter, usableBed } from '../src/data/printers';
import { defaultProject, type SignProject } from '../src/state/project';
import {
  weatherProfile,
  resolveWallMm,
  resolveWeather,
  planGlyphDrains,
  drainCountFor,
  GLAND,
} from '../src/weather/weatherproof';
import { assessAll, issueExportPermit } from '../src/checks/assess';
import type { PrintabilityContext } from '../src/printability/printability';
import { buildKitZip } from '../src/export/exporters';
import type { Ring } from '../src/text-layout/layout';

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

/** The derived pipeline, headless — the same shape as gate.test.ts. */
async function runPipeline(p: SignProject) {
  const font = loadAnton();
  const layout = layoutText(font, p.text, p.letterHeightMm);
  const mat = material(p.material);
  const printer = resolvePrinter(p);
  const usable = usableBed(printer);
  const wallMm = resolveWallMm(p.environment, mat, printer.nozzle);
  const led = layoutLeds(layout.glyphs, {
    product: ledProduct(p.ledProductId),
    wallMm,
    baseMm: mat.adhesion.baseMinMm,
    depthMm: p.depthMm,
    psuOverrideW: p.psuOverrideW,
    lit: p.lightingMode !== 'none',
  });
  const ledPaths = new Map(led.glyphs.map((g) => [g.glyphIndex, g.pathPoints] as const));
  const plan = planSplits(layout.glyphs, {
    usable: { x: usable.x, y: usable.y },
    depthMm: p.depthMm,
    environment: p.environment,
    flushMount: p.flushMount,
    manualCuts: p.manualCuts,
    planKey: 'test',
    ledPaths,
    hollow: true,
  });
  const weather = resolveWeather({
    env: p.environment,
    mat,
    nozzleMm: printer.nozzle,
    glyphs: layout.glyphs,
    wireHoles: led.glyphs.map((g) => g.wireHole),
    piecesPerGlyph: layout.glyphs.map((_, gi) =>
      plan.pieces.filter((pc) => pc.glyphIndex === gi).map((pc) => ({ ...pc.rect })),
    ),
    cableExitLetterIndex: p.cableExit.letterIndex,
  });
  const power = planPower({
    product: ledProduct(p.ledProductId),
    led,
    holes: led.glyphs.map((g) => g.wireHole),
    bounds: { minX: 0, minY: 0, widthMm: layout.widthMm, heightMm: layout.heightMm },
    psuLocation: p.psuLocation,
    depthMm: p.depthMm,
  });
  const params = { depthMm: p.depthMm, wallMm, baseMm: mat.adhesion.baseMinMm, faceMm: FACE_T_MM };
  const glyphMaps: GlyphPieceMap[] = [];
  const glyphInputs = layout.glyphs.map((glyph, glyphIndex) => {
    const pieces = plan.pieces.filter((pc) => pc.glyphIndex === glyphIndex);
    glyphMaps.push({ glyphIndex, char: glyph.char, minX: glyph.minX, minY: glyph.minY, pieces });
    return {
      rings: glyph.rings,
      minX: glyph.minX,
      minY: glyph.minY,
      widthMm: glyph.widthMm,
      heightMm: glyph.heightMm,
      wireHole: led.glyphs[glyphIndex]?.wireHole ?? null,
      pieces: pieces.map((pc) => ({ ...pc.rect })),
      cuts: plan.cuts
        .filter((c) => c.glyphIndex === glyphIndex)
        .map((c) => ({ axis: c.axis, atMm: c.atMm, connector: c.connector })),
      drains: weather.drainsPerGlyph[glyphIndex],
      glandBoss: weather.glandGlyphIndex === glyphIndex,
      gasket: weather.profile.faceGasket,
      screwPoints: weather.screwPointsPerGlyph[glyphIndex],
    };
  });
  const kernel = await buildChannelParts(glyphInputs, params);
  const parts = assemblePartSet({ glyphMaps, result: kernel, material: mat, glandGlyphIndex: weather.glandGlyphIndex });
  const printCtx: PrintabilityContext = {
    material: mat,
    nozzleMm: printer.nozzle,
    usableBed: usable,
    wallMm,
    baseMm: params.baseMm,
    faceMm: FACE_T_MM,
    depthMm: p.depthMm,
    plan,
    kernel,
  };
  const assessment = assessAll({ project: p, layout, plan, led, power, weather, parts, printCtx });
  const permit = issueExportPermit({
    assessment,
    parts,
    project: p,
    layout,
    plan,
    kernel,
    led,
    power,
    weather,
    projectName: p.name,
  });
  return { layout, led, plan, kernel, parts, assessment, permit, weather, power };
}

describe('weather profiles + wall resolution (ENG §4.1/§4.2)', () => {
  it('indoor keeps the material wall; a gasket profile raises it to the groove floor', () => {
    const petg = material('petg');
    expect(resolveWallMm('indoor', petg, 0.4)).toBeCloseTo(2.4, 5);
    // Groove 3.2 wide + lands needs a 4 mm wall (ENG §4.2's own dims).
    expect(resolveWallMm('sheltered', petg, 0.4)).toBeCloseTo(4.0, 5);
    expect(resolveWallMm('exposed', petg, 0.4)).toBeCloseTo(4.0, 5);
  });

  it('drain counts follow the profile table', () => {
    expect(drainCountFor(weatherProfile('indoor'), 200)).toBe(0);
    expect(drainCountFor(weatherProfile('sheltered'), 200)).toBe(1);
    expect(drainCountFor(weatherProfile('exposed'), 200)).toBe(2);
    expect(drainCountFor(weatherProfile('exposed'), 700)).toBe(3); // 1 per 300 mm
  });
});

describe('drain placement on a real glyph', () => {
  it('puts weep holes at the true low point of an O, clear of the wire hole', () => {
    const font = loadAnton();
    const layout = layoutText(font, 'O', 150);
    const g = layout.glyphs[0]!;
    const led = layoutLeds(layout.glyphs, {
      product: ledProduct('strip-10mm-60'),
      wallMm: 4,
      baseMm: 2.4,
      depthMm: 40,
      lit: true,
    });
    const hole = led.glyphs[0]!.wireHole!;
    const drains = planGlyphDrains(
      g,
      hole,
      [{ x0: 0, y0: 0, x1: g.widthMm, y1: g.heightMm }],
      weatherProfile('exposed'),
    );
    expect(drains.length).toBe(2);
    for (const d of drains) {
      // True low point: bottom 40% of the letter.
      expect(d.y).toBeLessThan(g.minY + g.heightMm * 0.4);
      expect(Math.hypot(d.x - hole.x, d.y - hole.y)).toBeGreaterThanOrEqual(15);
      expect(d.diameterMm).toBe(4);
    }
  });
});

describe('weather geometry in the kernel (ENG §4.2)', () => {
  const PARAMS = { depthMm: 40, wallMm: 2.4, baseMm: 2.4, faceMm: FACE_T_MM };

  it('drills the drains: base volume drops by the holes', async () => {
    const plain = await buildChannelParts([barGlyph(120, 40)], PARAMS);
    const drained = await buildChannelParts(
      [barGlyph(120, 40, { drains: [{ x: 30, y: 8, diameterMm: 4 }, { x: 90, y: 8, diameterMm: 4 }] })],
      PARAMS,
    );
    const holeVol = Math.PI * 2 * 2 * PARAMS.baseMm;
    const drop = plain.whole[0]!.base.volumeMm3 - drained.whole[0]!.base.volumeMm3;
    expect(Math.abs(drop - 2 * holeVol)).toBeLessThan(2 * holeVol * 0.15);
    expect(drained.weather[0]!.drainsApplied).toBe(2);
  });

  it('grows a gland boss at the exit: 6 mm proud, Ø12.5 through', async () => {
    const glyph = barGlyph(160, 60, {
      wireHole: { x: 80, y: 30, diameterMm: 6 },
      glandBoss: true,
    });
    const result = await buildChannelParts([glyph], PARAMS);
    expect(result.weather[0]!.glandApplied).toBe(true);
    const base = result.whole[0]!.base;
    // The boss reaches z = −6 (6 mm proud of the outer face).
    let minZ = Infinity;
    for (let i = 0; i < base.vertProperties.length / base.numProp; i++) {
      minZ = Math.min(minZ, base.vertProperties[i * base.numProp + 2]!);
    }
    expect(minZ).toBeCloseTo(-GLAND.heightMm, 0);
    // Boss material minus the bigger through-hole still nets positive.
    const plain = await buildChannelParts(
      [barGlyph(160, 60, { wireHole: { x: 80, y: 30, diameterMm: 6 } })],
      PARAMS,
    );
    expect(base.volumeMm3).toBeGreaterThan(plain.whole[0]!.base.volumeMm3);
  });

  it('refuses the boss when the plate around the exit is too thin (WP-03 witness)', async () => {
    const glyph = barGlyph(120, 40, {
      wireHole: { x: 4, y: 20, diameterMm: 6 },
      glandBoss: true,
    });
    const result = await buildChannelParts([glyph], PARAMS);
    expect(result.weather[0]!.glandApplied).toBe(false);
    expect(result.weather[0]!.glandReason).toMatch(/not enough solid/);
  });

  it('cuts the gasket groove, emits the cord, and probes rim screws', async () => {
    const font = loadAnton();
    const layout = layoutText(font, 'O', 150);
    const g = layout.glyphs[0]!;
    const weather = resolveWeather({
      env: 'exposed',
      mat: material('asa'),
      nozzleMm: 0.4,
      glyphs: layout.glyphs,
      wireHoles: [{ x: g.minX + g.widthMm / 2, y: g.minY + g.heightMm / 2 }],
      piecesPerGlyph: [[{ x0: 0, y0: 0, x1: g.widthMm, y1: g.heightMm }]],
      cableExitLetterIndex: 0,
    });
    const input: GlyphPartsInput = {
      rings: g.rings,
      minX: g.minX,
      minY: g.minY,
      widthMm: g.widthMm,
      heightMm: g.heightMm,
      wireHole: { x: g.minX + g.widthMm / 2, y: g.minY + g.heightMm / 2, diameterMm: 6 },
      pieces: [{ x0: 0, y0: 0, x1: g.widthMm, y1: g.heightMm }],
      cuts: [],
      gasket: true,
      screwPoints: weather.screwPointsPerGlyph[0],
    };
    const params = { depthMm: 40, wallMm: weather.wallMm, baseMm: 3, faceMm: FACE_T_MM };
    const withGasket = await buildChannelParts([input], params);
    const without = await buildChannelParts([{ ...input, gasket: false, screwPoints: [] }], params);
    expect(withGasket.weather[0]!.gasketApplied).toBe(true);
    // The groove removes shell material; the cord is its own part.
    expect(withGasket.whole[0]!.shell.volumeMm3).toBeLessThan(without.whole[0]!.shell.volumeMm3);
    const cord = withGasket.parts.find((pt) => pt.key.endsWith(':gasket'));
    expect(cord).toBeDefined();
    expect(cord!.volumeMm3).toBeGreaterThan(100);
    expect(withGasket.weather[0]!.screwsApplied).toBeGreaterThanOrEqual(2);
  });
});

describe('WP gate integration (Phase 6)', () => {
  it('PLA in open weather blocks the whole gate — no permit (WP-01)', async () => {
    const p = { ...defaultProject('CAFE'), environment: 'exposed' as const, material: 'pla' as const };
    const { assessment, permit } = await runPipeline(p);
    expect(assessment.verdicts.some((v) => v.id === 'WP-01' && v.level === 'error')).toBe(true);
    expect(permit).toBeNull();
  }, 90000);

  it('PLA lit under shelter blocks too (WP-01, spec §4.3)', async () => {
    const p = { ...defaultProject('CAFE'), environment: 'sheltered' as const, material: 'pla' as const };
    const { assessment, permit } = await runPipeline(p);
    expect(assessment.verdicts.some((v) => v.id === 'WP-01' && v.level === 'error')).toBe(true);
    expect(permit).toBeNull();
  }, 90000);

  it('an outdoor supply inside a letter blocks (WP-05)', async () => {
    const p = {
      ...defaultProject('CAFE'),
      environment: 'exposed' as const,
      material: 'asa' as const,
      psuLocation: 'inside-largest-letter' as const,
    };
    const { assessment, permit } = await runPipeline(p);
    expect(assessment.verdicts.some((v) => v.id === 'WP-05' && v.level === 'error')).toBe(true);
    expect(permit).toBeNull();
  }, 90000);

  it('a sound outdoor sign passes: ASA, drains, gland, gasket — and the kit says so', async () => {
    const p = { ...defaultProject('CAFE'), environment: 'exposed' as const, material: 'asa' as const };
    const { assessment, permit, parts, kernel } = await runPipeline(p);
    const errors = assessment.verdicts.filter((v) => v.level === 'error');
    expect(errors, JSON.stringify(errors, null, 1)).toHaveLength(0);
    expect(permit).not.toBeNull();
    // Weather geometry is really in the parts.
    expect(parts.some((pt) => pt.role === 'gasket')).toBe(true);
    expect(kernel.weather.every((o) => o.drainsApplied >= 2)).toBe(true);
    expect(kernel.weather.some((o) => o.glandApplied)).toBe(true);
    // …and in the kit documents.
    const zip = unzipSync(buildKitZip(permit!));
    const names = Object.keys(zip);
    expect(names).toContain('wiring-diagram.svg');
    const assembly = JSON.parse(strFromU8(zip['assembly.json']!)) as {
      weather?: { drains: number; glandLetter: string | null; gasketParts: number };
      wiring?: { branches: unknown[]; buyList: Array<{ label: string }> };
    };
    expect(assembly.weather?.drains).toBeGreaterThanOrEqual(8); // 4 letters × 2
    expect(assembly.weather?.glandLetter).toBe('C');
    expect(assembly.weather?.gasketParts).toBeGreaterThan(0);
    expect(assembly.wiring?.branches).toHaveLength(4);
    expect(assembly.wiring?.buyList.some((i) => i.label.includes('Cable gland'))).toBe(true);
    const startHere = strFromU8(zip['START-HERE.txt']!);
    expect(startHere).toContain('WEATHER KIT');
    expect(startHere).toContain('BUY LIST');
    expect(startHere).toContain('never series');
  }, 90000);

  it('an indoor sign has no WP verdicts and no weather kit', async () => {
    const p = defaultProject('HI');
    const { assessment, permit } = await runPipeline(p);
    expect(assessment.verdicts.some((v) => v.id.startsWith('WP-'))).toBe(false);
    expect(permit).not.toBeNull();
    const zip = unzipSync(buildKitZip(permit!));
    const assembly = JSON.parse(strFromU8(zip['assembly.json']!)) as { weather?: unknown };
    expect(assembly.weather).toBeUndefined();
  }, 90000);
});
