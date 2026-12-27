import { signal } from '@preact/signals';
import { reducedMotion } from './preview';

/** Which top-level surface is showing: the landing (step 0) or the wizard. */
export const view = signal<'landing' | 'magic' | 'wizard'>('landing');

/** Current wizard step, 1..6. */
export const step = signal(1);

/** Touch cut editor overlay (Step 2, Phase 2). */
export const cutEditorOpen = signal(false);

/** Step 1/5 inspection: lift the face plates off the shells in the 3D
 *  view so the hollow channel (and the strip's home) is visible. */
export const facesLifted = signal(false);

export function goToStep(n: number): void {
  step.value = Math.min(6, Math.max(1, n));
}

export function startWizard(): void {
  view.value = 'wizard';
  step.value = 1;
}

export function backToLanding(): void {
  view.value = 'landing';
}

/* ---------------- Wave 9 — Present my sign ----------------
 * Session state ONLY (spec §1): scene / mode / camera choices live
 * here, never in the project file, and Present never writes to the
 * project — it is a read-only presentation of the current design. */
export type PresentSceneId =
  | 'bakery' | 'retail' | 'living' | 'bar' | 'playroom' | 'office'
  | 'bedroom' | 'studio' | 'brick' | 'greenery';
export type PresentPreset = 'front' | 'three-quarter' | 'street' | 'closeup';

export const presentOpen = signal(false);
export const presentScene = signal<PresentSceneId>('living');
/** True once the user picks a scene by hand — later opens keep their
 *  pick instead of re-running the auto-suggestion. */
export const presentSceneTouched = signal(false);
/** Per-scene bright/dark choice, remembered for the session (§5). */
export const presentDarkByScene = signal<Partial<Record<PresentSceneId, boolean>>>({});
export const presentPreset = signal<PresentPreset>('three-quarter');
/** Bumped on every preset tap (re-tapping re-frames). */
export const presentPresetSeq = signal(0);
export const presentSpin = signal(!reducedMotion);
/** Bumped when the user re-enables spin after touching the canvas. */
export const presentSpinSeq = signal(0);
