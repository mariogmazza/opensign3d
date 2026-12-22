import { signal, effect } from '@preact/signals';
import { project, scheduleAutosave } from './project';
import { loadFont } from '../text-layout/fonts';
import { layoutText, type TextLayoutResult } from '../text-layout/layout';
import { buildSignSolid } from '../kernel/geometry-client';
import type { BuiltMesh } from '../kernel/build-solid';

/**
 * Derived data (TECH-PLAN §3.1): layout and meshes are computed from the
 * project object and never stored in it. One rebuild pipeline watches the
 * project, so the landing plate, Step 1 plate and the 3D viewport can
 * never disagree.
 */
export const currentLayout = signal<TextLayoutResult | null>(null);
export const currentMesh = signal<BuiltMesh | null>(null);
export const building = signal(false);
export const buildError = signal<string | null>(null);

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
    scheduleAutosave();
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => void rebuild(), 120);
  });
  void rebuild();
}
