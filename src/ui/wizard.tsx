import {Showcase} from './showcase'
import { FontPicker } from './font-picker';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  project,
  updateProject,
  clampLetterHeight,
  clampDepth, starterProject,
} from '../state/project';
import { currentLayout, currentLed, building, buildError } from '../state/derived';
import { FONTS, fontDef, fontSample } from '../text-layout/fonts';
import { Card, StepBar, DimensionPlate, StepperSheet, STEP_NAMES } from './components';
import { step, goToStep, backToLanding, cutEditorOpen, facesLifted, presentOpen } from '../state/ui';
import { stageFocus, stageView } from '../state/preview';
import { spotStrengthForVerdict } from '../viewport/scene-data';
import type { DiffusionVerdict } from '../led/layout';
import { StepSize } from './step-size';
import { StepLight } from './step-light';
import { StepPlace } from './step-place';
import { StepLook } from './step-look';
import { StepPrint } from './step-print';
type CutEditorComponent = typeof import('./cut-editor').CutEditor;
type PresentComponent = typeof import('./present').PresentOverlay;
/** Wave 9: the Present overlay rides its own chunk — it opens only
 *  from Step 5's "See it in a room" or Step 6's "Present my sign". */
function PresentLazy() {
  const [Comp, setComp] = useState<PresentComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('./present').then((m) => { if (live) setComp(() => m.PresentOverlay); });
    return () => { live = false; };
  }, []);
  if (!Comp) return null;
  return <Comp />;
}

/** The cut editor rides its own chunk (bundle cap) — it opens only
 *  from Step 2's "Adjust the cuts". */
function CutEditorLazy() {
  const [Comp, setComp] = useState<CutEditorComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('./cut-editor').then((m) => { if (live) setComp(() => m.CutEditor); });
    return () => { live = false; };
  }, []);
  if (!Comp) return <p class="lede">Loading the cut editor…</p>;
  return <Comp />;
}

/**
 * Three.js is the heaviest thing in the app and the landing + Step 1
 * text entry must never wait on it (TECH-PLAN §1.1, Phase 9 diet): the
 * viewport chunk loads on first wizard render, behind a same-size
 * placeholder so the layout never jumps.
 */
type ViewportComponent = typeof import('../viewport/Viewport3D').Viewport3D;

function Viewport3DLazy() {
  const [Comp, setComp] = useState<ViewportComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('../viewport/Viewport3D').then((m) => {
      if (live) setComp(() => m.Viewport3D);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!Comp) {
    return (
      <div class="viewport-box" role="status" aria-label="Loading the 3D view">
        <p class="viewport-status">Warming up the 3D view…</p>
      </div>
    );
  }
  return <Comp />;
}

export function Wizard() {
  const s = step.value;
  useEffect(()=>{window.scrollTo(0,0)},[s]);
  const lastStepRef = useRef(1);
  // Wave 8 §0.2: stage focus never leaks across steps.
  useEffect(() => {
    stageFocus.value = { kind: 'none' };
    lastStepRef.current = s;
  }, [s]);
  return (
    <>
      <div class="journey" role="navigation" aria-label="Steps" style={{ marginBottom: 16 }}>
        {STEP_NAMES.map((name, i) => (
          <button
            key={name}
            type="button"
            class="chip"
            aria-pressed={s === i + 1}
            onClick={() => goToStep(i + 1)}
          >
            {i + 1} {name}
          </button>
        ))}
      </div>

      {/* Motion (Canva pass 2, §2.3 step change): the 3D stage above
       * is the persistent shared element; the panel below it slides
       * 12 px in the direction of travel + fades, keyed per step so
       * every step change replays it. Direction from the step delta. */}
      <div class="step-panel" key={s} data-dir={s >= lastStepRef.current ? 'fwd' : 'back'}>
        {cutEditorOpen.value && s === 2 ? (
          <CutEditorLazy />
        ) : (
          <>
            {s === 1 && <StepWords />}
            {s === 2 && <StepSize />}
          </>
        )}
        {s === 3 && <StepLight />}
        {s === 4 && <StepPlace />}
        {s === 5 && <StepLook />}
        {s === 6 && <StepPrint />}
      </div>

      <StepBar
        step={s}
        onBack={() => (s === 1 ? backToLanding() : goToStep(s - 1))}
        onNext={() => {
          if (s < 6) return goToStep(s + 1);
          if (!confirm('Start another sign? This will replace the current autosaved design.')) return;
          history.replaceState(null, '', location.pathname);
          project.value = starterProject();
          backToLanding();
          window.scrollTo(0, 0);
        }}
        nextLabel={s === 6 ? 'Done — start another sign' : undefined}
        isLast={s === 6}
      />
      {presentOpen.value && <PresentLazy />}
    </>
  );
}

/* ---------------- Step 1 — Words (functional, Phase 1) ---------------- */

/** §1.2 glow-evenness strip (Type B): a warm gradient bar with dots
 *  at the real LED pitch scaled to the strip width; blur/opacity come
 *  from the verdict table (even 0, scallop 0.35 blurred, dots 0.85). */
function GlowStrip(props: { verdict: DiffusionVerdict; pitchMm: number; widthMm: number }) {
  const W = 300;
  const strength = spotStrengthForVerdict(props.verdict);
  const spacing = props.widthMm > 0 && props.pitchMm > 0 ? (W * props.pitchMm) / props.widthMm : 0;
  const dots: number[] = [];
  if (strength > 0 && spacing >= 3) {
    for (let x = spacing / 2; x < W; x += spacing) dots.push(x);
  }
  return (
    <svg class="glow-strip" viewBox={`0 0 ${W} 14`} height="14" role="img" aria-label="Glow evenness preview">
      <defs>
        <linearGradient id="depth-glow-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#FFE9A8" />
          <stop offset="0.5" stop-color="#FFC53D" />
          <stop offset="1" stop-color="#FFE9A8" />
        </linearGradient>
        <filter id="depth-glow-blur" x="-20%" y="-60%" width="140%" height="220%">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
      </defs>
      <rect x="0" y="1" width={W} height="12" rx="6" fill="url(#depth-glow-grad)" />
      {dots.map((x) => (
        <circle
          key={x}
          cx={x}
          cy="7"
          r={Math.max(1.6, Math.min(4.2, spacing * 0.46))}
          fill="#FFFFFF"
          opacity={strength}
          filter={props.verdict === 'scallop' ? 'url(#depth-glow-blur)' : undefined}
        />
      ))}
    </svg>
  );
}

/* Round 8 (critic, font cards): the sample must NEVER truncate.
 * fontSample() sizes by character count only, but faces differ
 * wildly in advance width (Archivo Black / Poppins Bold / Bungee
 * overflowed and ellipsised the user's word). After render, every
 * sample's TRUE width is measured with its loaded webfont and the
 * size shrunk until it fits the card — re-run on text change and
 * on resize. The wave10 check asserts no card ever overflows. */
function fitFontSamples(root: HTMLElement) {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  root.querySelectorAll<HTMLElement>('.font-card .sample').forEach((el) => {
    const base = Number(el.dataset.basePx || 40);
    ctx.font = `${base}px ${getComputedStyle(el).fontFamily}`;
    const w = ctx.measureText(el.textContent ?? '').width;
    if (w <= 0 || el.clientWidth <= 0) return;
    // 0.97 headroom: the 2px shadow offset + script swashes.
    el.style.fontSize = `${Math.max(9, Math.floor(base * Math.min(1, (el.clientWidth * 0.97) / w) * 2) / 2)}px`;
  });
}

function StepWords() {
  const p = project.value;
  const layout = currentLayout.value;
  const led = currentLed.value;
  const def = fontDef(p.fontId);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [expanded,expand]=useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  // Shrink-to-fit for the font-card samples (see fitFontSamples):
  // run once the webfonts are usable (a fallback face measures
  // narrower and would re-truncate on swap-in) and on resize.
  useEffect(() => {
    let live = true;
    const fit = () => { if (live && gridRef.current) fitFontSamples(gridRef.current); };
    void document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => { live = false; window.removeEventListener('resize', fit); };
  }, [p.text,p.fontId,layout,expanded]);
  // §1.2: changing depth steers the stage to the side (profile) view
  // so the channel change is visible; the chip under the stage
  // restores the front three-quarter view.
  const changeDepth = (mm: number) => {
    updateProject({ depthMm: clampDepth(mm) });
    stageView.value = 'side';
  };
  const verdictWord = !led
    ? ''
    : led.diffusion.verdict === 'even'
      ? 'Even glow'
      : led.diffusion.verdict === 'scallop'
        ? 'Slight ripple likely'
        : 'Dots will show';

  return (
    <>
      <Card>
        <h2 class="question">What should it say?</h2>
        <p class="lede">Type your words and watch the sign. Pick a lettering style below.</p>
        <input
          class="word-input"
          type="text"
          value={p.text}
          maxLength={24}
          aria-label="Your words"
          style={{ textAlign: 'left' }}
          onInput={(e) => updateProject({ text: (e.target as HTMLInputElement).value })}
        />
        <Showcase/>
        <div class="font-grid" style={{ marginTop: 14 }} ref={gridRef}>
          {FONTS.filter((f,i)=>i<3 || expanded && f.file || f.id===p.fontId).map((f) => {
            const fs = fontSample(p.text);
            return (
              <button
                key={f.id}
                type="button"
                class="font-card"
                aria-pressed={p.fontId === f.id}
                onClick={() => updateProject({ fontId: f.id })}
              >
                <span
                  class={`sample ${fs.isExample ? 'sample-example' : ''}`}
                  data-base-px={fs.fontSizePx}
                  style={{
                    fontFamily: `'${f.cssFamily}', sans-serif`,
                    fontSize: `${fs.fontSizePx}px`,
                    ['--sample-shell' as string]: p.colors.shell,
                  }}
                >
                  {fs.sample}
                </span>
                <span class="fname">{f.cardName}</span>
                <span class="fblurb">{f.blurb}</span>
              </button>
            );
          })}
        </div>
        <button class="quiet" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'Fewer styles':'More styles'}</button>
        <FontPicker />
      </Card>
      <details><summary>Inspect the hollow letters & dimensions</summary>
      <Card className="viewport-card">
        <Viewport3DLazy />
        {buildError.value ? (
          <div class="heads-up" style={{ background: 'var(--coral-wash)' }}>
            {buildError.value}
          </div>
        ) : (
          <div class="heads-up">
            That's your real sign in 3D — hollow letters, exactly as they'll print. Drag with a
            finger to spin it, pinch to zoom.
          </div>
        )}
        <div class="chip-row" style={{ marginTop: 12 }}>
          <button
            type="button"
            class="chip"
            aria-pressed={facesLifted.value}
            onClick={() => (facesLifted.value = !facesLifted.value)}
          >
            {facesLifted.value ? 'Put the faces back' : 'Lift the faces — see inside'}
          </button>
          {stageView.value === 'side' && (
            <button
              type="button"
              class="chip"
              onClick={() => (stageView.value = 'three-quarter')}
            >
              Back to the front view
            </button>
          )}
        </div>
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          Measured, like a drawing
        </h2>
        <p class="lede">Tap a blue measurement on the drawing to change it.</p>
        <DimensionPlate
          figLabel="Your sign, to scale"
          layout={layout}
          letterHeightMm={p.letterHeightMm}
          fallbackText={p.text}
          fontFamily={`'${def.cssFamily}', sans-serif`}
          onTapDimension={() => setSheetOpen(true)}
          note={
            building.value ? (
              <>Building…</>
            ) : layout ? (
              <>
                <b>✓ Check passed</b> — {layout.glyphCount} letters, real outlines,{' '}
                {Math.round(layout.widthMm)} × {Math.round(layout.heightMm)} mm.
              </>
            ) : (
              <>Building…</>
            )
          }
        />
        <div style={{ marginTop: 16 }}>
          <p class="try-label" style={{ margin: '0 0 8px' }}>
            How deep are the letters?
          </p>
          <div class="stepper-row">
            <button
              type="button"
              class="step-btn"
              aria-label="Less deep"
              onClick={() => changeDepth(p.depthMm - 4)}
            >
              −
            </button>
            <div class="step-value">
              {p.depthMm} mm<small>Deeper letters glow more evenly</small>
            </div>
            <button
              type="button"
              class="step-btn"
              aria-label="Deeper"
              onClick={() => changeDepth(p.depthMm + 4)}
            >
              +
            </button>
          </div>
          {p.lightingMode !== 'none' && led && (
            <>
              <p class="scene-note depth-glow-line">
                Depth {p.depthMm} mm · room for the light to spread{' '}
                {Math.round(led.diffusion.dMm)} mm · {verdictWord}
              </p>
              <GlowStrip verdict={led.diffusion.verdict} pitchMm={led.diffusion.pMm} widthMm={layout?.widthMm ?? 0} />
              <p class="scene-note">Preview — glow prediction, checked properly in Step 3</p>
            </>
          )}
        </div>
      </Card></details>

      <StepperSheet
        open={sheetOpen}
        title="Letter height"
        sub="How tall each letter is. Bigger letters need a bigger printer — we'll split them if we have to."
        value={p.letterHeightMm}
        unit="mm"
        min={50}
        max={400}
        step={10}
        onChange={(v) => updateProject({ letterHeightMm: clampLetterHeight(v) })}
        onClose={() => setSheetOpen(false)}
      />
    </>
  );
}



