import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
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
 * A horizontally scrolling chip row with honest edge dissolves.
 * The Round 5 fix masked the scroller itself, but Chromium
 * resolves a mask gradient against the scroller's full content
 * width, so the fade never landed on the visible edge and labels
 * still sliced mid-word in frame (Round 5 finding). Here the
 * dissolves are painted overlays on this non-scrolling wrapper
 * (.fade-row in app.css) — pinned to the row's visible edges —
 * and each is shown only while the row actually overflows that
 * edge, measured on render, scroll and resize.
 */
function ScrollRow(props: {
  wrapClass?: string;
  rowClass: string;
  label?: string;
  children: ComponentChildren;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState({ left: false, right: false });
  const measure = () => {
    const el = rowRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 4;
    setFade((f) => (f.left === left && f.right === right ? f : { left, right }));
  };
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  });
  return (
    <div
      class={`fade-row${props.wrapClass ? ` ${props.wrapClass}` : ''}`}
      data-fade-left={fade.left}
      data-fade-right={fade.right}
    >
      <div ref={rowRef} class={props.rowClass} aria-label={props.label} onScroll={measure}>
        {props.children}
      </div>
    </div>
  );
}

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
  const suggested = suggestScene(p.text, p.letterHeightMm, p.environment, p.lightingMode);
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

  /* Motion (Canva pass 2, §2.3): exit runs at 0.7× the entrance —
   * the close button starts the outro, the unmount follows it.
   * Scene and Day/Dusk/Night switches dissolve the stage through
   * its own dark (450 ms) instead of cutting. */
  const [leaving, setLeaving] = useState(false);
  const [xfading, setXfading] = useState(false);
  const xfadeRef = useRef<number | undefined>(undefined);
  const xfade = () => {
    setXfading(true);
    window.clearTimeout(xfadeRef.current);
    xfadeRef.current = window.setTimeout(() => setXfading(false), 460);
  };
  const close = () => {
    setLeaving(true);
    window.setTimeout(() => (presentOpen.value = false), 270);
  };
  const pickScene = (id: PresentSceneId) => {
    if (id !== sceneId) xfade();
    presentScene.value = id;
    presentSceneTouched.value = true;
    setSaved(false);
  };
  const toggleDark = () => {
    xfade();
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
    <div class={`present-overlay${leaving ? ' leaving' : ''}`} role="dialog" aria-label="Present my sign">
      <div class="present-top">
        <button
          type="button"
          class="chip present-back"
          onClick={close}
        >
          ← Back
        </button>
        <ScrollRow wrapClass="present-scenes-wrap" rowClass="present-scenes" label="Scenes">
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
        </ScrollRow>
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
        <div class={`present-stage${xfading ? ' xfading' : ''}`}>
          <SceneLazy
            priority
            spec={spec}
            label={`Your sign presented in a ${meta.label.toLowerCase()}`}
            night={dark}
          />
          {/* Wave 10 photographic grade: a warm vignette over the
           * stage (the references are warm-graded product photos,
           * not flat CG). Purely cosmetic, pointer-transparent; the
           * saved photo gets the same grade composited into the
           * capture itself (Scene3D.captureStagePhoto). */}
          <div class="present-vignette" aria-hidden="true" />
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
        <ScrollRow rowClass="present-ctl-row">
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
        </ScrollRow>
        <ScrollRow rowClass="present-ctl-row" label="Camera views">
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
        </ScrollRow>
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
