import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseFont, layoutText } from '../src/text-layout/layout';
import { FONTS, fontDef } from '../src/text-layout/fonts';
import { setWasmLocator } from '../src/kernel/build-solid';
import { buildChannelParts, FACE_T_MM } from '../src/kernel/build-parts';
import { assemblePartSet, type GlyphPieceMap } from '../src/kernel/part-set';
import { planSplits } from '../src/splitting/planner';
import { layoutLeds } from '../src/led/layout';
import { ledProduct } from '../src/led/products';
import { material } from '../src/data/materials';
import { resolvePrinter, usableBed } from '../src/data/printers';
import { defaultProject, type SignProject } from '../src/state/project';
import { resolveWallMm, resolveWeather } from '../src/weather/weatherproof';
import { planPower } from '../src/led/power';
import { assessAll, issueExportPermit } from '../src/checks/assess';
import type { PrintabilityContext } from '../src/printability/printability';

const require = createRequire(import.meta.url);
setWasmLocator(() => require.resolve('manifold-3d/manifold.wasm'));

function loadBundled(file: string) {
  const path = fileURLToPath(new URL(`../public/${file}`, import.meta.url));
  const buf = readFileSync(path);
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

/** The whole derived pipeline, run headless exactly as derived.ts
 *  does (mirrors tests/gate.test.ts, parameterised by font file). */
async function runPipeline(p: SignProject) {
  const font = loadBundled(fontDef(p.fontId).file);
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
  return { layout, led, plan, kernel, parts, assessment, permit };
}

describe('Wave 10 script fonts', () => {
  it('both scripts are registered FontDefs with bundled files', () => {
    for (const id of ['great-vibes', 'sacramento']) {
      const def = FONTS.find((f) => f.id === id);
      expect(def, id).toBeTruthy();
      expect(def!.file).toMatch(/\.ttf$/);
      expect(def!.cssFamily.length).toBeGreaterThan(2);
      expect(def!.blurb.length).toBeGreaterThan(10);
    }
    expect(FONTS).toHaveLength(9); // 5 launch faces + the 4 fix-round faces (tests/new-fonts.test.ts)
  });

  it('a script word lays out with real glyph rings', () => {
    for (const id of ['great-vibes', 'sacramento']) {
      const font = loadBundled(fontDef(id).file);
      const layout = layoutText(font, 'Sophia', 150);
      expect(layout.glyphCount, id).toBe(6);
      expect(layout.widthMm, id).toBeGreaterThan(200);
      for (const g of layout.glyphs) expect(g.rings.length, `${id}:${g.char}`).toBeGreaterThan(0);
    }
  });

  it('SCRIPT + NEON (the hero combination) builds, passes checks, earns a permit', async () => {
    /* Sacramento is a MONOLINE script — its stroke is one even
     * width, which is exactly why real neon name signs use monoline
     * scripts: at 250 mm letters the narrowest stroke is ~9 mm,
     * enough for the 6 mm tube's groove plus its 1.2 mm side walls
     * (EL-02). The word is Love — the classic neon name-sign word.
     * (Olivia at this size is ~3.5 m of tube: at the REAL loop
     * resistance, dossier R2, a single end feed drops ~5.9% and
     * the DROP block correctly refuses it single-fed — asserted
     * in the next test.) */
    const p: SignProject = {
      ...defaultProject('Love'),
      fontId: 'sacramento',
      letterHeightMm: 250,
      lightingMode: 'neon',
      ledProductId: 'neon-6x12',
      voltage: 12,
      colors: { shell: '#3A2A33', base: '#241A20', face: '#FF7AB8' },
    };
    const { layout, led, parts, assessment, permit } = await runPipeline(p);
    expect(layout.glyphCount).toBe(4);
    // The neon path exists for every glyph — the tube has somewhere to live.
    for (const g of led.glyphs) expect(g.pathPoints.length).toBeGreaterThan(10);
    expect(parts.length).toBeGreaterThan(0);
    const errors = assessment.verdicts.filter((v) => v.level === 'error');
    expect(errors, JSON.stringify(errors, null, 1)).toHaveLength(0);
    expect(permit).not.toBeNull();
  });

  it('Olivia in neon at 250 mm honestly trips the DROP block (real loop resistance)', async () => {
    /* ~3.5 m of 12 V tube fed from one end: at the dossier's true
     * 70 mΩ/m loop figure the far end loses ~5.9% — past the 5%
     * block. Under the app's old half-resistance constant this
     * sailed through at ~3%: the correction is the app catching a
     * sign that would really glow dimmer at the far end. */
    const p: SignProject = {
      ...defaultProject('Olivia'),
      fontId: 'sacramento',
      letterHeightMm: 250,
      lightingMode: 'neon',
      ledProductId: 'neon-6x12',
      voltage: 12,
    };
    const { assessment, permit } = await runPipeline(p);
    expect(assessment.verdicts.some((v) => v.id === 'DROP' && v.level === 'error')).toBe(true);
    expect(permit).toBeNull();
  });

  it('front-lit script with a real strip is honestly refused (DROP)', async () => {
    /* This test used to assert a front-lit script PERMIT — and it
     * only passed on invented hardware: a 5 mm strip that does not
     * exist (dossier R1) at 4.8 W/m (a third of the real figure)
     * under a loop resistance half the real one (R2). With real
     * parts the build is hungry — ~4.5 m of 14.4 W/m strip — and
     * the far end of the run drops ~11% on a single feed, so the
     * DROP block refuses it, and the swash-L back plate also fails
     * its bed-contact check (PR-03). Both refusals are the app
     * being right: real monoline scripts are lit as neon or left
     * unlit — the hero test above proves the neon path permits. */
    const p: SignProject = {
      ...defaultProject('Love'),
      fontId: 'sacramento',
      letterHeightMm: 400,
      lightingMode: 'front',
      ledProductId: 'strip-10mm-60',
      voltage: 12,
    };
    const { assessment, permit } = await runPipeline(p);
    const errors = assessment.verdicts.filter((v) => v.level === 'error');
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((v) => v.id === 'DROP')).toBe(true);
    expect(permit).toBeNull();
  });

  it('Great Vibes builds unlit — and the checker honestly blocks its neon groove', async () => {
    /* Great Vibes is a CONTRAST script: hairline strokes ~2 mm at
     * 150 mm letters, ~5.5 mm even at the 400 mm cap — thinner than
     * the 6 mm neon tube itself. A groove would break through, so
     * EL-02 must fire (that refusal is the product working: real
     * hairline-script neon is tube bent on flat acrylic, not a
     * channel letter). Unlit, the same word is a clean build. */
    const unlit: SignProject = {
      ...defaultProject('Sophia'),
      fontId: 'great-vibes',
      letterHeightMm: 150,
      lightingMode: 'none',
    };
    const ok = await runPipeline(unlit);
    const okErrors = ok.assessment.verdicts.filter((v) => v.level === 'error');
    expect(okErrors, JSON.stringify(okErrors, null, 1)).toHaveLength(0);
    expect(ok.permit).not.toBeNull();

    const neon: SignProject = { ...unlit, lightingMode: 'neon', ledProductId: 'neon-6x12' };
    const blocked = await runPipeline(neon);
    const el02 = blocked.assessment.verdicts.filter((v) => v.id === 'EL-02' && v.level === 'error');
    expect(el02.length).toBeGreaterThan(0);
    expect(blocked.permit).toBeNull();
  });
});
