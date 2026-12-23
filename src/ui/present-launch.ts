import { project } from '../state/project';
import {
  presentOpen,
  presentScene,
  presentSceneTouched,
} from '../state/ui';
import { suggestScene } from '../viewport/present-suggest';

/**
 * Wave 9 — open Present my sign. The first open runs the context
 * suggestion (the sign's own words + size + Step 4 environment) so
 * the suggested scene is the one on stage; once the user picks a
 * scene by hand, later opens keep their pick. Tiny on purpose: the
 * heavy scene builders load with the overlay chunk, not from here.
 */
export function openPresent(): void {
  if (!presentSceneTouched.value) {
    const p = project.value;
    presentScene.value = suggestScene(p.text, p.letterHeightMm, p.environment, p.lightingMode);
  }
  presentOpen.value = true;
}
