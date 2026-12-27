import { signal } from '@preact/signals';

/**
 * Wave 8 stage intents (§0.2 of docs/WAVE8-INTERACTIVE-PREVIEWS.md).
 * Signals only — NO three import — so this module stays in the initial
 * bundle at ~0 cost. Selections anywhere in a step steer that step's
 * ONE shared stage through these signals; the stage applies them as
 * material / visibility / camera writes only (never a kernel rebuild,
 * never touching currentDisplay / currentParts).
 */
export type StageView =
  | 'front'
  | 'three-quarter'
  | 'side'
  | 'back'
  | 'top'
  | 'bed'
  | 'wall';

export type StageFocus =
  | { kind: 'none' }
  | { kind: 'glyph'; glyphIndex: number }
  | { kind: 'piece'; pieceNumber: number }
  | { kind: 'parts'; partIds: string[] }
  | { kind: 'psu' }
  | { kind: 'connectors' };

export const stageView = signal<StageView>('three-quarter');
export const stageFocus = signal<StageFocus>({ kind: 'none' });
/** Step 5 night mode (§5.1). Step 3 keeps its own local toggle. */
export const stageNight = signal(false);
export const stageContext = signal<'none' | 'indoor' | 'sheltered' | 'exposed'>('none');
/** Step 6 build timeline (§6.1): 0..1, 1 = fully assembled. */
export const assemblyT = signal(1);

/** Read once (§0.5.5): no autoplay, instant part drops, camera jumps. */
export const reducedMotion: boolean =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
