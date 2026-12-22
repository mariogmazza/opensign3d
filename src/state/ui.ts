import { signal } from '@preact/signals';

/** Which top-level surface is showing: the landing (step 0) or the wizard. */
export const view = signal<'landing' | 'wizard'>('landing');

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
