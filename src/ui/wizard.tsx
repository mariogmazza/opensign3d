import { useState } from 'preact/hooks';
import {
  project,
  updateProject,
  clampLetterHeight,
  clampDepth,
} from '../state/project';
import { currentLayout, building, buildError } from '../state/derived';
import { FONTS, fontDef } from '../text-layout/fonts';
import { Card, BigButton, StepBar, DimensionPlate, StepperSheet, STEP_NAMES } from './components';
import { Viewport3D } from '../viewport/Viewport3D';
import { step, goToStep, backToLanding } from '../state/ui';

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

      {s === 1 && <StepWords />}
      {s === 2 && <StepSize />}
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
            That's your real sign in 3D — drag with a finger to spin it, pinch to zoom.
          </div>
        )}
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

function StepSize() {
  const p = project.value;
  const layout = currentLayout.value;
  return (
    <Placeholder
      question="How big, and what's your printer?"
      lede={
        layout
          ? `Right now your sign is ${Math.round(layout.widthMm)} × ${Math.round(layout.heightMm)} mm, letters ${p.letterHeightMm} mm tall.`
          : 'Your sign size so far.'
      }
      phase="Phase 2"
      phaseTitle="printer bed plate + split plan"
      bullets={[
        'Pick your printer once — we remember it (Voron, VzBot, Bambu, Prusa and more).',
        'Your sign is drawn sitting on your printer’s bed plate, dimensions and all.',
        'Too big for the bed? The split plan appears here — numbered pieces, connectors drawn in, never an export surprise.',
      ]}
    />
  );
}

function StepLight() {
  return (
    <Placeholder
      question="Pick the glow"
      lede="How the light lives inside your letters."
      phase="Phase 3"
      phaseTitle="LED layout, cutaway view and hot-spot preview"
      bullets={[
        'Picture cards for each light style — glowing front, halo, sides, neon look.',
        'A cut-open letter shows the real LED strip inside your letters, wire holes and all.',
        'Day/night preview shows bright spots before you print, with the one-tap fix.',
      ]}
    />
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

const FACE_SWATCHES = ['#FFF6E0', '#FFFFFF', '#FFD98A', '#FF6B57', '#2E7CF6', '#21303E'];
const SHELL_SWATCHES = ['#2E7CF6', '#21303E', '#FF6B57', '#2FBF9B', '#FFC53D', '#FFFFFF'];

function StepLook() {
  const p = project.value;
  return (
    <>
      <Card>
        <h2 class="question">Pick the colours</h2>
        <p class="lede">These are live — watch the 3D sign in Step 1 change its face.</p>
        <p class="try-label" style={{ marginTop: 0 }}>Front face</p>
        <div class="swatch-row">
          {FACE_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              class="swatch"
              style={{ background: c }}
              aria-label={`Face colour ${c}`}
              aria-pressed={p.colors.face === c}
              onClick={() => updateProject({ colors: { ...p.colors, face: c } })}
            />
          ))}
        </div>
        <p class="try-label">Letter sides</p>
        <div class="swatch-row">
          {SHELL_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              class="swatch"
              style={{ background: c }}
              aria-label={`Shell colour ${c}`}
              aria-pressed={p.colors.shell === c}
              onClick={() => updateProject({ colors: { ...p.colors, shell: c } })}
            />
          ))}
        </div>
      </Card>
      <Placeholder
        question="Then we check it together"
        lede="A short guided look-over before anything is downloaded."
        phase="Phase 8"
        phaseTitle="guided inspection walk"
        bullets={[
          'The app walks the camera around your sign: split map, cutaway, print poses.',
          'Every part is posed so nothing prints in the air.',
          'Red checks stop you, with the fix as a button — never a paragraph.',
        ]}
      />
    </>
  );
}

function StepPrint() {
  return (
    <Placeholder
      question="Print & build"
      lede="One download with everything in it."
      phase="Phase 4"
      phaseTitle="checked print kit"
      bullets={[
        'One download: the pieces, the assembly map, the parts shopping list, build cards in order.',
        'Nothing downloads until every check has passed — the gate is built into the app, not a warning you can click past.',
        'Build order matters: print, dry-fit, wire, test the light — then seal.',
      ]}
    >
      <div style={{ marginTop: 16 }}>
        <BigButton disabled>Download the print kit (Phase 4)</BigButton>
      </div>
    </Placeholder>
  );
}
