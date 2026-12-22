import { project, updateProject } from '../state/project';
import { currentLayout, building } from '../state/derived';
import { fontDef } from '../text-layout/fonts';
import { BigButton, Card, DimensionPlate } from './components';
import { startWizard } from '../state/ui';

/**
 * ui-landing (TECH-PLAN §2, module 13) — the landing is step 0, inside the
 * app. Bright Studio layout; the hero is the user's own word, glowing;
 * under it the same word as a Blueprint Atelier front-elevation plate.
 */
const SAMPLES = ['OPEN', 'CAFE', 'BAKERY', 'PIZZA'];

export function Landing() {
  const p = project.value;
  const def = fontDef(p.fontId);
  const layout = currentLayout.value;

  return (
    <>
      <Card>
        <div class="hero-plaque">
          <span class="glow-word" style={{ fontFamily: `'${def.cssFamily}', sans-serif` }}>
            {p.text.trim() || 'OPEN'}
          </span>
          <p class="hero-sub">
            Your words, glowing — printed at home, lit with <b>real LEDs</b>
          </p>
        </div>

        <p class="try-label">Try it — type your words</p>
        <input
          class="word-input"
          type="text"
          value={p.text}
          maxLength={24}
          aria-label="Your words"
          onInput={(e) => updateProject({ text: (e.target as HTMLInputElement).value })}
        />
        <div class="chip-row" style={{ marginTop: 10 }}>
          {SAMPLES.map((s) => (
            <button
              key={s}
              type="button"
              class="chip"
              aria-pressed={p.text.toUpperCase() === s}
              onClick={() => updateProject({ text: s })}
            >
              {s}
            </button>
          ))}
        </div>

        <div class="promise-row">
          <div class="promise">
            <b>6 steps</b>That's all. Really.
          </div>
          <div class="promise">
            <b>No skills</b>We check every fit
          </div>
          <div class="promise">
            <b>Any printer</b>Big sign? We split it
          </div>
        </div>

        <BigButton onClick={startWizard}>Start my sign →</BigButton>
        <p style={{ textAlign: 'center', color: 'var(--muted)', fontWeight: 700, fontSize: 13.5, margin: '12px 0 0' }}>
          Free to design · No account · Works on your phone
        </p>
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          Your sign, drawn to scale
        </h2>
        <p class="lede">
          The same word as a drawing — tap a measurement in the wizard to change it.
        </p>
        <DimensionPlate
          figLabel="FIG. 1 — FRONT ELEVATION"
          layout={layout}
          letterHeightMm={p.letterHeightMm}
          fallbackText={p.text}
          fontFamily={`'${def.cssFamily}', sans-serif`}
          note={
            building.value ? (
              <>Drafter is redrawing…</>
            ) : layout ? (
              <>
                <b>✓ Drafter's check passed</b> — drawn from your real letter outlines,{' '}
                {Math.round(layout.widthMm)} × {Math.round(layout.heightMm)} mm.
              </>
            ) : (
              <>Drafter is warming up…</>
            )
          }
        />
      </Card>
    </>
  );
}
