import type * as THREE from 'three';
import type { PresentPreset, PresentSceneId } from '../state/ui';

/**
 * Wave 9 — the bridge between the shared stage (Scene3D) and the
 * presentation scene builders (present-scenes.ts). The builders are a
 * lazy module loaded on first Present launch (spec §2); they register
 * themselves here on import, so Scene3D can call them synchronously
 * from its build path without statically importing them (which would
 * merge them into the stage chunk and load them on every step).
 *
 * Builder contract: the returned group is built in PROTOTYPE space
 * (metres, Y-up, wall front surface at z=0, room extending toward +z)
 * and the group itself carries rotation.x = +90°, which maps that
 * space into the stage's Z-up world (proto (x, y, z) → stage
 * (x, −z, y)). Camera presets are returned in prototype space;
 * Scene3D applies the same mapping to them.
 */
export interface PresentCameraPreset {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface PresentBuildResult {
  group: THREE.Group;
  /** Cross-fade the scene's lights, emissives and the sign glow to
   *  the bright (false) or dark (true) state. Material/light writes
   *  only — never a rebuild (spec §5). */
  applyMode: (dark: boolean) => void;
  presets: Record<PresentPreset, PresentCameraPreset>;
  /** Optional BRIGHT-state camera presets (design review Round 3:
   *  the bakery's passed dusk framing crops the shop out of its own
   *  day frame — a photographer reframes when the light changes).
   *  When present, the stage frames bright states from this set and
   *  dark states from `presets`, tweening between them on the
   *  Day/Dusk toggle. Scenes that frame both states alike omit it. */
  presetsBright?: Record<PresentPreset, PresentCameraPreset>;
  /** Scene background colours for the two states. */
  bg: { bright: string; dark: string };
  /** False when the sign is too wide for any room at its true size —
   *  the builder fell back to a plain wall and the caption says so. */
  fitsRoom: boolean;
  /** The sign's real size in the scene, metres (for the debug hook). */
  signSizeM: { w: number; h: number };
  /** The sign's letter body alone (stage space, once the root's
   *  rotation is applied) — the debug hook projects it to measure
   *  the sign's true frame share (design review Round 6, root
   *  cause G: fit-to-sign is MEASURED, not eyeballed). The body,
   *  not the mount: the mount's bbox includes the glow sprite and
   *  lights, which inflated every reading by ~40% in the fix
   *  round's first probe. */
  signBody: THREE.Object3D;
  /** Round 8 (root cause I, second pass): named set pieces the
   *  scene's captions make claims about — pillows, the throw, the
   *  bottle column, the power cord. The debug hook projects each
   *  anchor's world bbox into the camera so the caption audit can
   *  assert the claimed object is actually IN the exported frame
   *  (centre in frame, and for fixtures like pendants, wholly in
   *  frame) instead of keyword-matching the caption text. */
  anchors?: Record<string, THREE.Object3D>;
}

export type PresentBuilder = (scene: PresentSceneId) => PresentBuildResult | null;

let builder: PresentBuilder | null = null;

export function registerPresentBuilder(b: PresentBuilder): void {
  builder = b;
}

export function getPresentBuilder(): PresentBuilder | null {
  return builder;
}
