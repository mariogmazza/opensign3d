import { useState } from 'preact/hooks';
import {
  project,
  updateProject,
  clampLetterHeight,
  clampDepth,
} from '../state/project';
import { currentLayout, building, buildError } from '../state/derived';
import { FONTS, fontDef } from '../text-layout/fonts';
import { Card, StepBar, DimensionPlate, StepperSheet, STEP_NAMES } from './components';
import { Viewport3D } from '../viewport/Viewport3D';
import { step, goToStep, backToLanding, cutEditorOpen, facesLifted } from '../state/ui';
import { StepSize } from './step-size';
import { StepLight } from './step-light';
import { StepLook } from './step-look';
import { StepPrint } from './step-print';
import { CutEditor } from './cut-editor';

export function Wizard() {
  const s = step.value;
  return (
    <>
      <div class="chip-row" role="navigation" aria-label="Steps" style={{ marginBottom: 16 }}>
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

      {cutEditorOpen.value && s === 2 ? (
        <CutEditor />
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

      <StepBar
        step={s}
        onBack={() => (s === 1 ? backToLanding() : goToStep(s - 1))}
        onNext={() => (s === 6 ? backToLanding() : goToStep(s + 1))}
        nextLabel={s === 6 ? 'Done — back to start' : undefined}
        isLast={s === 6}
      />
    </>
  );
}

/* ---------------- Step 1 — Words (functional, Phase 1) ---------------- */

function StepWords() {
  const p = project.value;
  const layout = currentLayout.value;
  const def = fontDef(p.fontId);
  const [sheetOpen, setSheetOpen] = useState(false);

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
        <div class="font-grid" style={{ marginTop: 14 }}>
          {FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              class="font-card"
              aria-pressed={p.fontId === f.id}
              onClick={() => updateProject({ fontId: f.id })}
            >
              <span class="sample" style={{ fontFamily: `'${f.cssFamily}', sans-serif` }}>
                {p.text.trim() || 'OPEN'}
              </span>
              <span class="fname">{f.cardName}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="viewport-card">
        <Viewport3D />
        {buildError.value ? (
          <div class="heads-up" style={{ background: 'var(--coral-wash)' }}>
            Heads-up: we couldn't build that in 3D ({buildError.value}). Try different words.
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
        </div>
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          Measured, like a drawing
        </h2>
        <p class="lede">Tap a blue measurement on the drawing to change it.</p>
        <DimensionPlate
          figLabel="FIG. 1 — FRONT ELEVATION"
          layout={layout}
          letterHeightMm={p.letterHeightMm}
          fallbackText={p.text}
          fontFamily={`'${def.cssFamily}', sans-serif`}
          onTapDimension={() => setSheetOpen(true)}
          note={
            building.value ? (
              <>Drafter is redrawing…</>
            ) : layout ? (
              <>
                <b>✓ Drafter's check passed</b> — {layout.glyphCount} letters, real outlines,{' '}
                {Math.round(layout.widthMm)} × {Math.round(layout.heightMm)} mm.
              </>
            ) : (
              <>Drafter is warming up…</>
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
              onClick={() => updateProject({ depthMm: clampDepth(p.depthMm - 4) })}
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
              onClick={() => updateProject({ depthMm: clampDepth(p.depthMm + 4) })}
            >
              +
            </button>
          </div>
        </div>
      </Card>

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

/* ---------------- Steps 2–6 — honest placeholders ---------------- */

function Placeholder(props: {
  question: string;
  lede: string;
  phase: string;
  phaseTitle: string;
  bullets: string[];
  children?: preact.ComponentChildren;
}) {
  return (
    <Card>
      <h2 class="question">{props.question}</h2>
      <p class="lede">{props.lede}</p>
      <div class="phase-note">
        <b>Coming in {props.phase}</b> — {props.phaseTitle}. This step is a placeholder in the
        current build, not a fake control.
      </div>
      <ul class="coming-list">
        {props.bullets.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      {props.children}
    </Card>
  );
}

function StepPlace() {
  const p = project.value;
  return (
    <Placeholder
      question="Where will it live?"
      lede={`So far we know: ${p.environment}, ${p.material.toUpperCase()} letters, ${p.voltage}V light.`}
      phase="Phases 5–7"
      phaseTitle="power picture first, then the outdoor kit"
      bullets={[
        'The power picture: supply size, wire runs and plug points drawn on the back of your sign.',
        'Outdoors is a mode, not a checkbox — it changes the material, adds drain holes and seals.',
        'The outdoor choice only switches on after the weatherproof shapes exist (Phase 6), so the app never promises what it can’t print.',
      ]}
    />
  );
}

