import { signal, effect } from '@preact/signals';
import { project, scheduleAutosave } from './project';
import { loadFont } from '../text-layout/fonts';
import { layoutText, type TextLayoutResult } from '../text-layout/layout';
import { buildSignSolid } from '../kernel/geometry-client';
import type { BuiltMesh } from '../kernel/build-solid';
import { resolvePrinter, usableBed } from '../data/printers';
import { planKeyFor, planSplits, type SplitPlan } from '../splitting/planner';
import { material } from '../data/materials';
import { ledProduct } from '../led/products';
import { layoutLeds, type LedLayoutResult } from '../led/layout';

/**
 * Derived data (TECH-PLAN §3.1): layout and meshes are computed from the
 * project object and never stored in it. One rebuild pipeline watches the
 * project, so the landing plate, Step 1 plate and the 3D viewport can
 * never disagree.
 */
export const currentLayout = signal<TextLayoutResult | null>(null);
export const currentMesh = signal<BuiltMesh | null>(null);
export const currentPlan = signal<SplitPlan | null>(null);
export const currentLed = signal<LedLayoutResult | null>(null);
export const building = signal(false);
export const buildError = signal<string | null>(null);

/**
 * The split plan is a pure function of the project + layout, recomputed
 * on every change — so a stale plan can never survive an edit to the
 * words, size, printer, material or cuts (its planKey would differ).
 */
function computePlan(layout: TextLayoutResult): void {
  const p = project.value;
  const printer = resolvePrinter(p);
  const usable = usableBed(printer);
  // Phase 3: the LED layout is computed BEFORE the split plan, because
  // the planner's seam cost now charges seams that run under the strip
  // (ledPath, ENG §2.2). It runs on the glyph interiors (clearance grid
  // over the outlines), independent of the solid kernel mesh.
  const mat = material(p.material);
  const led = layoutLeds(layout.glyphs, {
    product: ledProduct(p.ledProductId),
    wallMm: mat.adhesion.defaultWallMm,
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
    const font = await loadFont(p.fontId);
    if (gen !== generation) return;
    const layout = layoutText(font, p.text, p.letterHeightMm);
    if (gen !== generation) return;
    currentLayout.value = layout;
    computePlan(layout);
    const mesh = await buildSignSolid(layout.rings, p.depthMm);
    if (gen !== generation) return;
    currentMesh.value = mesh;
  } catch (err) {
    if (gen !== generation) return;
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
    scheduleAutosave();
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => void rebuild(), 120);
  });
  void rebuild();
}
