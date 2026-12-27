import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { unzipSync, strFromU8 } from 'fflate';
import { parseFont, layoutText } from '../src/text-layout/layout';
import { setWasmLocator } from '../src/kernel/build-solid';
import { buildChannelParts, FACE_T_MM } from '../src/kernel/build-parts';
import { assemblePartSet, totalGrams, type GlyphPieceMap } from '../src/kernel/part-set';
import { planSplits } from '../src/splitting/planner';
import { layoutLeds } from '../src/led/layout';
import { ledProduct } from '../src/led/products';
import { material } from '../src/data/materials';
import { resolvePrinter, usableBed } from '../src/data/printers';
import { defaultProject, type SignProject } from '../src/state/project';
import { resolveWallMm, resolveWeather } from '../src/weather/weatherproof';
import { planPower } from '../src/led/power';
import { assessAll, issueExportPermit, type ExportPermit } from '../src/checks/assess';
import type { PrintabilityContext } from '../src/printability/printability';
import {
  buildKitZip,
  build3mf,
  buildStl,
  buildDxf,
} from '../src/export/exporters';

const require = createRequire(import.meta.url);
setWasmLocator(() => require.resolve('manifold-3d/manifold.wasm'));

function loadAnton() {
  const path = fileURLToPath(new URL('../public/fonts/Anton-Regular.ttf', import.meta.url));
  const buf = readFileSync(path);
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

/** The whole derived pipeline, run headless exactly as derived.ts does. */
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
  const params = {
    depthMm: p.depthMm,
    wallMm,
    baseMm: mat.adhesion.baseMinMm,
    faceMm: FACE_T_MM,
  };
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
  const parts = assemblePartSet({
    glyphMaps,
    result: kernel,
    material: mat,
    glandGlyphIndex: weather.glandGlyphIndex,
  });
  const printCtx: PrintabilityContext = {
    material: mat,
    nozzleMm: printer.nozzle,
    usableBed: usable,
    wallMm: params.wallMm,
    baseMm: params.baseMm,
    faceMm: params.faceMm,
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
  return { layout, led, plan, kernel, parts, assessment, permit, power, weather };
}

describe('the checks gate + exporters (Phase 4)', () => {
  it('a healthy sign passes the gate and exports a complete kit', async () => {
    const p = defaultProject('HI');
    const { plan, parts, assessment, permit } = await runPipeline(p);
    const errors = assessment.verdicts.filter((v) => v.level === 'error');
    expect(errors, JSON.stringify(errors, null, 1)).toHaveLength(0);
    expect(permit).not.toBeNull();
    // Piece count: plan pieces × 3 roles + applied connectors.
    const appliedConnectors = permit!.kernel.connectorOutcomes.filter(
      (o) => o.applied && o.connector !== 'none',
    ).length;
    expect(parts.length).toBe(plan.pieces.length * 3 + appliedConnectors);
    // Print order is 1..N, and order #1 belongs to the fit-test piece.
    const ordered = [...parts].sort((a, b) => a.printOrder - b.printOrder);
    ordered.forEach((part, i) => expect(part.printOrder).toBe(i + 1));
    const fitTest = plan.pieces.find((pc) => pc.isFitTest)!;
    expect(ordered[0]!.pieceNumber).toBe(fitTest.number);

    // The kit ZIP: pieces + assembly data + cards + map + 3MF.
    const zip = unzipSync(buildKitZip(permit!));
    const names = Object.keys(zip);
    expect(names).toContain('assembly.json');
    expect(names).toContain('build-cards.html');
    expect(names).toContain('START-HERE.txt');
    expect(names).toContain('assembly-map.svg');
    expect(names).toContain('faces.dxf');
    expect(names.filter((n) => n.endsWith('.stl'))).toHaveLength(parts.length);
    expect(names.some((n) => n.endsWith('.3mf'))).toBe(true);

    const assembly = JSON.parse(strFromU8(zip['assembly.json']!)) as {
      parts: Array<{ id: string; printOrder: number; faceDown: boolean; role: string }>;
      steps: string[];
    };
    expect(assembly.parts).toHaveLength(parts.length);
    expect(assembly.steps.length).toBeGreaterThan(3);
    // PR-12: every face part carries an explicit orientation.
    for (const ap of assembly.parts.filter((x) => x.role === 'face')) {
      expect(typeof ap.faceDown).toBe('boolean');
    }

    const wiring = JSON.parse(strFromU8(zip['assembly.json']!)).wiring;
    const product = ledProduct(p.ledProductId);
    expect(wiring.buyList.filter((i: { label: string }) => i.label === product.name)).toHaveLength(1);

    // The 3MF parses back: every part is a named object.
    const mf = unzipSync(build3mf(permit!));
    const model = strFromU8(mf['3D/3dmodel.model']!);
    for (const part of parts) expect(model).toContain(`name="${part.id}"`);
    expect(model.match(/<triangle /g)?.length ?? 0).toBeGreaterThan(100);

    // An STL parses back: byte length = 84 + 50 × triangle count.
    const stl = buildStl(permit!, parts[0]!);
    const count = new DataView(stl.buffer, stl.byteOffset).getUint32(80, true);
    expect(stl.length).toBe(84 + count * 50);
    expect(count).toBeGreaterThan(10);

    // DXF carries the face outlines.
    const dxf = buildDxf(permit!);
    expect(dxf).toContain('LWPOLYLINE');
    expect(dxf).toContain('FACE-1');

    // Filament total is real: sum of part grams at PETG density.
    expect(totalGrams(parts)).toBeGreaterThan(50);
    expect(totalGrams(parts)).toBeLessThan(600);
  }, 60000);

  it('a failing project gets NO permit, and the exporters refuse forged ones', async () => {
    // 20 mm deep + "even glow" quality: the D/P rule blocks (EL-07).
    const p = { ...defaultProject('HI'), depthMm: 20, qualityTarget: 'even' as const };
    const { assessment, permit, parts } = await runPipeline(p);
    expect(assessment.hasError).toBe(true);
    expect(assessment.verdicts.some((v) => v.id === 'EL-07' && v.level === 'error')).toBe(true);
    expect(permit).toBeNull();

    // A hand-made object that merely looks like a permit is refused.
    const forged = {
      assessment,
      parts,
      print: assessment.print,
      projectName: 'forged',
    } as unknown as ExportPermit;
    expect(() => buildStl(forged, parts[0]!)).toThrow(/refused/);
    expect(() => buildKitZip(forged)).toThrow(/refused/);
    expect(() => build3mf(forged)).toThrow(/refused/);
  }, 60000);

  it('an oversize word splits, and its seams carry bridge plates in the kit', async () => {
    /* A 250 mm BAKERY is a big sign: on the 5 V maker strip the
     * real loop resistance (dossier R2) puts its far end ~39% down
     * — the DROP block is the app being right. A sign this size is
     * specced 24 V in the real world, so the fixture does that. */
    const p = {
      ...defaultProject('BAKERY'),
      letterHeightMm: 250,
      printerId: 'a1-mini',
      ledProductId: 'strip-10mm-120-24v',
      voltage: 24 as const,
    };
    const { plan, parts, assessment, permit } = await runPipeline(p);
    expect(plan.oversize).toBe(true);
    expect(plan.cuts.length).toBeGreaterThan(0);
    const errors = assessment.verdicts.filter((v) => v.level === 'error');
    expect(errors, JSON.stringify(errors, null, 1)).toHaveLength(0);
    expect(permit).not.toBeNull();
    const bridges = parts.filter((pt) => pt.role === 'connector' && pt.connector === 'bridge');
    expect(bridges.length).toBe(plan.cuts.length);
    const zip = unzipSync(buildKitZip(permit!));
    const assembly = JSON.parse(strFromU8(zip['assembly.json']!)) as {
      seams: Array<{ connector: string }>;
    };
    expect(assembly.seams).toHaveLength(plan.cuts.length);
    expect(assembly.seams.every((s) => s.connector === 'bridge')).toBe(true);
  }, 90000);
});
