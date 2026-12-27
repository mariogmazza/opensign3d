import { signal, effect } from '@preact/signals';
import { project, scheduleAutosave } from './project';
import { loadFont } from '../text-layout/fonts';
import { layoutText, type TextLayoutResult } from '../text-layout/layout';
import { buildSignParts } from '../kernel/geometry-client';
import type { BuiltMesh } from '../kernel/build-solid';
import type {
  GlyphPartsInput,
  PartsBuildResult,
} from '../kernel/build-parts';
import { assemblePartSet, FACE_T_MM, type GlyphPieceMap, type KitPart } from '../kernel/part-set';
import { resolvePrinter, usableBed } from '../data/printers';
import { planKeyFor, planSplits, type SplitPlan } from '../splitting/planner';
import { material } from '../data/materials';
import { ledProduct } from '../led/products';
import { layoutLeds, type LedLayoutResult } from '../led/layout';
import { planPower, type PowerPlan } from '../led/power';
import {
  resolveWeather,
  resolveWallMm,
  type WeatherResolution,
} from '../weather/weatherproof';
import {
  assessAll,
  issueExportPermit,
  type Assessment,
  type ExportPermit,
} from '../checks/assess';
import type { PrintabilityContext } from '../printability/printability';

/**
 * Derived data (TECH-PLAN §3.1): layout, meshes, plans and verdicts are
 * computed from the project object and never stored in it. One rebuild
 * pipeline watches the project, so the landing plate, the steps and the
 * 3D viewport can never disagree.
 *
 * Phase 4: the pipeline builds the REAL channel-letter parts (hollow
 * shell / base / face per glyph, split pieces, connector geometry) in
 * the Manifold worker, then runs the single checks gate over them. The
 * export permit signal is the only bridge from here to the exporters.
 */
export const currentLayout = signal<TextLayoutResult | null>(null);
export const currentPlan = signal<SplitPlan | null>(null);
export const currentLed = signal<LedLayoutResult | null>(null);
export const currentPower = signal<PowerPlan | null>(null);
export const currentWeather = signal<WeatherResolution | null>(null);
export const currentParts = signal<KitPart[] | null>(null);
export const currentKernel = signal<PartsBuildResult | null>(null);
export const currentAssessment = signal<Assessment | null>(null);
export const currentPermit = signal<ExportPermit | null>(null);
export const building = signal(false);
export const buildError = signal<string | null>(null);

/** One glyph's whole role meshes, for the 3D viewport (sign space). */
export interface DisplayGlyph {
  glyphIndex: number;
  base: BuiltMesh;
  shell: BuiltMesh;
  face: BuiltMesh;
  minX: number;
  minY: number;
}
export const currentDisplay = signal<DisplayGlyph[] | null>(null);

/**
 * The split plan is a pure function of the project + layout, recomputed
 * on every change — so a stale plan can never survive an edit to the
 * words, size, printer, material or cuts (its planKey would differ).
 * Phase 4: the plan now takes the planner's hollow branch — letters are
 * channel letters, so the rear bridge is the default seam connector.
 */
function computePlan(layout: TextLayoutResult): void {
  const p = project.value;
  const printer = resolvePrinter(p);
  const usable = usableBed(printer);
  // The LED layout is computed BEFORE the split plan, because the
  // planner's seam cost charges seams that run under the strip
  // (ledPath, ENG §2.2).
  const mat = material(p.material);
  // ONE wall for the whole pipeline (weather module): the LED layout's
  // clear widths, the kernel's shell ring and PR-05 all use this
  // number. Outdoors it carries the profile's line floor — and the
  // gasket groove's 4 mm floor when a gasket is cut (ENG §4.1/§4.2).
  const wallMm = resolveWallMm(p.environment, mat, printer.nozzle);
  const led = layoutLeds(layout.glyphs, {
    product: ledProduct(p.ledProductId),
    wallMm,
    baseMm: mat.adhesion.baseMinMm,
    depthMm: p.depthMm,
    psuOverrideW: p.psuOverrideW,
    lit: p.lightingMode !== 'none',
  });
  currentLed.value = led;
  const ledPaths = new Map(led.glyphs.map((g) => [g.glyphIndex, g.pathPoints] as const));
  const key = planKeyFor({
    text: p.text,
    fontId: p.fontId,
    letterHeightMm: p.letterHeightMm,
    depthMm: p.depthMm,
    printerId: p.printerId,
    customBedKey: p.customBed
      ? `${p.customBed.x}x${p.customBed.y}x${p.customBed.z}m${p.customBed.margin}`
      : '',
    material: p.material,
    manualCuts: p.manualCuts,
    ledKey: `${p.lightingMode}/${p.ledProductId}`,
  });
  currentPlan.value = planSplits(layout.glyphs, {
    usable: { x: usable.x, y: usable.y },
    depthMm: p.depthMm,
    environment: p.environment,
    flushMount: p.flushMount,
    manualCuts: p.manualCuts,
    planKey: key,
    ledPaths,
    hollow: true,
  });

  // Phase 5/6 plans, resolved from the same snapshot: the weather plan
  // (drains at true low points — needs the split pieces; gland host —
  // the cable-exit letter; face-screw candidates) and the power plan
  // (fused parallel branches from the supply, ENG §3.4/§3.5).
  const plan = currentPlan.value;
  const piecesPerGlyph = layout.glyphs.map((_, gi) =>
    plan.pieces.filter((pc) => pc.glyphIndex === gi).map((pc) => ({ ...pc.rect })),
  );
  currentWeather.value = resolveWeather({
    env: p.environment,
    mat,
    nozzleMm: printer.nozzle,
    glyphs: layout.glyphs,
    wireHoles: led.glyphs.map((g) => g.wireHole),
    piecesPerGlyph,
    cableExitLetterIndex: p.cableExit.letterIndex,
  });
  const minX = Math.min(...layout.glyphs.map((g) => g.minX), 0);
  const minY = Math.min(...layout.glyphs.map((g) => g.minY), 0);
  currentPower.value = planPower({
    product: ledProduct(p.ledProductId),
    led,
    holes: led.glyphs.map((g) => g.wireHole),
    bounds: { minX, minY, widthMm: layout.widthMm, heightMm: layout.heightMm },
    psuLocation: p.psuLocation,
    depthMm: p.depthMm,
  });
}

/** Build the channel-letter parts for the current layout+plan+led, then
 *  run the gate. Returns nothing; results land in the signals. */
async function computeParts(layout: TextLayoutResult, gen: number): Promise<void> {
  const p = project.value;
  const plan = currentPlan.value;
  const led = currentLed.value;
  const weather = currentWeather.value;
  const power = currentPower.value;
  if (!plan || !led || !weather || !power) return;
  const mat = material(p.material);
  const params = {
    depthMm: p.depthMm,
    wallMm: weather.wallMm,
    baseMm: mat.adhesion.baseMinMm,
    faceMm: FACE_T_MM,
  };
  const glyphMaps: GlyphPieceMap[] = [];
  const glyphInputs: GlyphPartsInput[] = layout.glyphs.map((glyph, glyphIndex) => {
    const pieces = plan.pieces.filter((pc) => pc.glyphIndex === glyphIndex);
    glyphMaps.push({
      glyphIndex,
      char: glyph.char,
      minX: glyph.minX,
      minY: glyph.minY,
      pieces,
    });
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

  const result = await buildSignParts(glyphInputs, params);
  if (gen !== generation || project.value !== p) return;
  currentKernel.value = result;
  const parts = assemblePartSet({
    glyphMaps,
    result,
    material: mat,
    glandGlyphIndex: weather.glandGlyphIndex,
  });
  currentParts.value = parts;
  currentDisplay.value = layout.glyphs.map((glyph, glyphIndex) => ({
    glyphIndex,
    base: result.whole[glyphIndex]!.base,
    shell: result.whole[glyphIndex]!.shell,
    face: result.whole[glyphIndex]!.face,
    minX: glyph.minX,
    minY: glyph.minY,
  }));

  const printer = resolvePrinter(p);
  const printCtx: PrintabilityContext = {
    material: mat,
    nozzleMm: printer.nozzle,
    usableBed: usableBed(printer),
    wallMm: params.wallMm,
    baseMm: params.baseMm,
    faceMm: params.faceMm,
    depthMm: p.depthMm,
    plan,
    kernel: result,
  };
  const assessment = assessAll({
    project: p,
    layout,
    plan,
    led,
    power,
    weather,
    parts,
    printCtx,
  });
  currentAssessment.value = assessment;
  currentPermit.value = issueExportPermit({
    assessment,
    parts,
    project: p,
    layout,
    plan,
    kernel: result,
    led,
    power,
    weather,
    projectName: p.name,
  });
}

let generation = 0;
let debounce: ReturnType<typeof setTimeout> | undefined;
let started = false;

async function rebuild(): Promise<void> {
  const gen = ++generation;
  const p = project.value;
  building.value = true;
  buildError.value = null;
  try {
    const font = p.fontId.startsWith('custom:')
      ? await import('../text-layout/private').then(m=>m.restore(p.fontId,p.text))
      : await loadFont(p.fontId);
    if (gen !== generation) return;
    const layout = layoutText(font, p.text, p.letterHeightMm);
    if (gen !== generation) return;
    currentLayout.value = layout;
    computePlan(layout);
    await computeParts(layout,gen);
    if (gen !== generation) return;
  } catch (err) {
    if (gen !== generation) return;
    currentPermit.value = null;
    currentDisplay.value = null;
    currentLayout.value = null;
    currentAssessment.value = null;
    currentKernel.value = null;
    currentParts.value = null;
    buildError.value = err instanceof Error ? err.message : String(err);
  } finally {
    if (gen === generation) building.value = false;
  }
}

/** Start the rebuild pipeline once (called from main). */
export function startDerived(): void {
  if (started) return;
  started = true;
  effect(() => {
    // Touch every field the pipeline depends on.
    void project.value.text;
    void project.value.fontId;
    void project.value.letterHeightMm;
    void project.value.depthMm;
    void project.value.printerId;
    void project.value.customBed;
    void project.value.material;
    void project.value.environment;
    void project.value.flushMount;
    void project.value.manualCuts;
    void project.value.lightingMode;
    void project.value.ledProductId;
    void project.value.psuLocation;
    void project.value.psuOverrideW;
    void project.value.cableExit;
    void project.value.voltage;
    void project.value.qualityTarget;
    currentPermit.value = null;
    scheduleAutosave();
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => void rebuild(), 120);
  });
  void rebuild();
}
