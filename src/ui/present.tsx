import { useEffect, useRef, useState } from 'preact/hooks';
import { project } from '../state/project';
import { buildError, currentDisplay, currentLayout } from '../state/derived';
import {
  presentDarkByScene,
  presentOpen,
  presentPreset,
  presentPresetSeq,
  presentScene,
  presentSceneTouched,
  presentSpin,
  presentSpinSeq,
  type PresentPreset,
  type PresentSceneId,
} from '../state/ui';
import {
  PRESENT_SCENES,
  presentSceneMeta,
  suggestScene,
} from '../viewport/present-suggest';
import { SceneLazy } from './scene-lazy';
import { BigButton } from './components';
import type { SceneSpec } from '../viewport/Scene3D';

type ScenesModule = typeof import('../viewport/present-scenes');
type StageModule = typeof import('../viewport/Scene3D');

const PRESET_LABELS: Record<PresentPreset, string> = {
  front: 'Front',
  'three-quarter': 'Three-quarter',
  street: 'From the street',
  closeup: 'Close-up',
};

/**
 * Wave 9 — Present my sign (spec §1): a full-screen overlay that puts
 * the user's real sign in a made-up place matched to its context.
 * Read-only over the project; scene/mode/camera choices are session
 * state (state/ui.ts). The heavy scene builders load on first launch
 * (this chunk), register with the shared stage, and the stage itself
 * is the app's ONE shared canvas — no second WebGL context.
 */
export function PresentOverlay() {
  const [scenes, setScenes] = useState<ScenesModule | null>(null);
  const [stage, setStage] = useState<StageModule | null>(null);
  const [saved, setSaved] = useState(false);
  const scrollRef = useRef(0);

  useEffect(() => {
    let live = true;
    void import('../viewport/present-scenes').then((m) => {
      if (live) setScenes(m);
    });
    void import('../viewport/Scene3D').then((m) => {
      if (live) setStage(m);
    });
    // Freeze the page behind and hand the scroll position back on exit.
    scrollRef.current = window.scrollY;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      window.scrollTo(0, scrollRef.current);
    };
  }, []);

  const p = project.value;
  const display = currentDisplay.value;
  const sceneId = presentScene.value;
  const meta = presentSceneMeta(sceneId);
  const dark = !!presentDarkByScene.value[sceneId];
  const suggested = suggestScene(p.text, p.letterHeightMm, p.environment);
  const orderedScenes = [
    presentSceneMeta(suggested),
    ...PRESENT_SCENES.filter((s) => s.id !== suggested),
  ];
  const signWidthM = (currentLayout.value?.widthMm ?? 0) / 1000;
  const fits =
    signWidthM === 0 ||
    signWidthM <= (meta.wallWidthM * 0.66 * 2.5);
  const buildKey = scenes && display ? scenes.presentBuildKey(sceneId) : '';
  const spec: SceneSpec | null =
    scenes && display
      ? {
          key: `present-${buildKey}`,
          glyphs: 'all',
          view: 'three-quarter',
          present: {
            buildKey,
            scene: sceneId,
            dark,
            preset: presentPreset.value,
            presetSeq: presentPresetSeq.value,
            spin: presentSpin.value,
            spinSeq: presentSpinSeq.value,
          },
        }
      : null;

  const pickScene = (id: PresentSceneId) => {
    presentScene.value = id;
    presentSceneTouched.value = true;
    setSaved(false);
  };
  const toggleDark = () => {
    presentDarkByScene.value = { ...presentDarkByScene.value, [sceneId]: !dark };
    setSaved(false);
  };
  const pickPreset = (id: PresentPreset) => {
    presentPreset.value = id;
    presentPresetSeq.value++;
  };
  const toggleSpin = () => {
    const next = !presentSpin.value;
    presentSpin.value = next;
    if (next) presentSpinSeq.value++;
  };
  const savePhoto = () => {
    if (!stage) return;
    const mode = (dark ? meta.darkLabel : meta.brightLabel).toLowerCase().replace(/\s+/g, '-');
    if (stage.captureStagePhoto(`opensign3d-present-${sceneId}-${mode}.png`)) {
      setSaved(true);
    }
  };

  return (
    <div class="present-overlay" role="dialog" aria-label="Present my sign">
      <div class="present-top">
        <button
          type="button"
          class="chip present-back"
          onClick={() => (presentOpen.value = false)}
        >
          ← Back
        </button>
        <div class="present-scenes" aria-label="Scenes">
          {orderedScenes.map((m) => (
            <button
              key={m.id}
              type="button"
              class="chip"
              aria-pressed={m.id === sceneId}
              onClick={() => pickScene(m.id)}
            >
              {m.label}
              {m.id === suggested && <span class="present-badge">Picked for your words</span>}
            </button>
          ))}
        </div>
      </div>

      {!scenes ? (
        <div class="present-stage present-loading">
          <p>Getting your room ready…</p>
        </div>
      ) : buildError.value && !display ? (
        <div class="present-stage present-loading">
          <p>Couldn't build those words — try different letters.</p>
        </div>
      ) : (
        <div class="present-stage">
          <SceneLazy
            priority
            spec={spec}
            label={`Your sign presented in a ${meta.label.toLowerCase()}`}
            night={dark}
          />
        </div>
      )}

      <div class="present-caption">
        <span class="honesty-chip preview">Preview — how it should look</span>
        <p class="present-line">
          How it should look at{' '}
          {(dark ? meta.darkLabel : meta.brightLabel).toLowerCase()}. Your real sign, in a
          made-up {meta.family === 'storefront' ? 'shop' : 'room'}.
        </p>
        <p>
          {dark && p.lightingMode === 'neon' && meta.caption.darkNeon
            ? meta.caption.darkNeon
            : dark
              ? meta.caption.dark
              : meta.caption.bright}
        </p>
        {!fits && (
          <p class="present-line">
            Your sign is wider than this {meta.family === 'storefront' ? 'shop front' : 'room'}{' '}
            at its real size — so here's a plain wall at true size instead.
          </p>
        )}
      </div>

      <div class="present-controls">
        <div class="present-ctl-row">
          <button type="button" class="chip" aria-pressed={dark} onClick={toggleDark}>
            {dark ? `☾ ${meta.darkLabel}` : `☀ ${meta.brightLabel}`}
          </button>
          <button
            type="button"
            class="chip"
            aria-pressed={presentSpin.value}
            onClick={toggleSpin}
          >
            Spin {presentSpin.value ? 'on' : 'off'}
          </button>
        </div>
        <div class="present-ctl-row" aria-label="Camera views">
          {(Object.keys(PRESET_LABELS) as PresentPreset[]).map((id) => (
            <button
              key={id}
              type="button"
              class="chip"
              aria-pressed={presentPreset.value === id}
              onClick={() => pickPreset(id)}
            >
              {id === 'street' && meta.family === 'room' ? 'From the door' : PRESET_LABELS[id]}
            </button>
          ))}
        </div>
      </div>

      <div class="present-bottom">
        <BigButton blue onClick={savePhoto} disabled={!stage || !display}>
          Save a photo
        </BigButton>
        {saved && (
          <p class="present-saved" aria-live="polite">
            Saved — it's in your downloads.
          </p>
        )}
      </div>
    </div>
  );
}
