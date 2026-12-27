import { useEffect, useRef, useState } from 'preact/hooks';
import { project, updateProject } from '../state/project';
import { currentLayout, building } from '../state/derived';
import { fontDef } from '../text-layout/fonts';
import { BigButton, Card, DimensionPlate } from './components';
import { startWizard } from '../state/ui';

declare module 'preact' {
  namespace JSX {
    interface IntrinsicElements {
      'os3d-install': JSX.HTMLAttributes<HTMLElement>;
    }
  }
}

/**
 * ui-landing (TECH-PLAN §2, module 13; Phase 8 full build per UX §5) —
 * the landing is step 0, inside the app. Bright Studio layout; the hero
 * is the user's own word, glowing; under it the same word as a Blueprint
 * Atelier front-elevation plate. No WebGL up here: the hero glow is
 * CSS/SVG from the real font pipeline, so the first screen is fast and
 * safe on any phone. Hand-off is a deep link: ?words=… (or #words=…)
 * lands here with the words already in the hero, and Start carries the
 * same project straight into Step 1 — the landing IS step 0.
 */
const SAMPLES = ['OPEN', 'CAFE', 'BAKERY', 'PIZZA'];

const HOW_IT_WORKS: Array<[string, string]> = [
  ['Words', 'Type your words, pick a lettering style.'],
  ['Size', 'Set the height and your printer — too big is fine, we split it.'],
  ['Light', 'Choose how it glows; the strip is fitted inside your letters on screen.'],
  ['Place', 'Indoors or out, and where the power comes from.'],
  ['Look', 'Colours, then a guided inspection of every piece.'],
  ['Print', 'One kit download: pieces, assembly map and build cards in order.'],
];



/** §7.2 gallery, lazy-loaded (its own chunk) so the landing's
 *  initial bundle stays lean — the gallery is below the fold. */
type GalleryComponent = typeof import('./minis8c').GalleryMinis;
function GalleryLazy() {
  const [Comp, setComp] = useState<GalleryComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('./minis8c').then((m) => { if (live) setComp(() => m.GalleryMinis); });
    return () => { live = false; };
  }, []);
  if (!Comp) return <p class="lede">Previews — tap one to make it yours; the glow is drawn properly in Step 3.</p>;
  return <Comp />;
}

export function Landing() {
  const p = project.value;
  const [heroNight, setHeroNight] = useState(false);
  const def = fontDef(p.fontId);
  const layout = currentLayout.value;

  // Deep-link hand-off (UX §5): words in the URL become the hero words.
  useEffect(() => {
    try {
      const fromQuery = new URLSearchParams(window.location.search).get('words');
      const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('words');
      const words = (fromQuery ?? fromHash)?.slice(0, 24);
      if (words && words !== project.value.text) updateProject({ text: words });
    } catch {
      /* a malformed link never blocks the front door */
    }
  }, []);

  // A design in progress (created earlier, edited since) earns a quiet
  // resume chip — autosave means it is exactly where they left it.
  const hasDraft = p.updatedAt > p.createdAt && p.text.trim().length > 0;

  return (
    <>
      <Card>
        <div class={`hero-plaque ${heroNight ? 'night' : ''}`}>
          <span class="glow-word" style={{ fontFamily: `'${def.cssFamily}', sans-serif` }}>
            {p.text.trim() || 'OPEN'}
          </span>
          <p class="hero-sub">
            Your words, glowing — printed at home, lit with <b>real LEDs</b>
          </p>
          <div class="hero-night-row">
            <button type="button" class="chip" aria-pressed={!heroNight} onClick={() => setHeroNight(false)}>
              Day
            </button>
            <button type="button" class="chip" aria-pressed={heroNight} onClick={() => setHeroNight(true)}>
              Night
            </button>
          </div>
          <p class="hero-sub" style={{ fontSize: 12.5 }}>
            Preview — the real glow depends on your strip and depth; Step 3 shows the prediction
            for your letters.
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
        {hasDraft && (
          <button
            type="button"
            class="chip"
            style={{ width: '100%', marginTop: 10 }}
            onClick={startWizard}
          >
            Continue your last sign — “{p.text.trim()}” (autosaved on this device)
          </button>
        )}
        <p style={{ textAlign: 'center', color: 'var(--muted)', fontWeight: 700, fontSize: 13.5, margin: '12px 0 0' }}>
          Free to design · No account · Works on your phone
        </p>
        <os3d-install />
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          How it works
        </h2>
        <p class="lede">Six steps, five real decisions. Everything else is checked for you.</p>
        <ol class="num-list">
          {HOW_IT_WORKS.map(([name, line], i) => (
            <li key={name}>
              <b>
                {i + 1}. {name}
              </b>{' '}
              — {line}
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          See what's possible
        </h2>
        <GalleryLazy />
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          Your sign, drawn to scale
        </h2>
        <p class="lede">
          The same word as a drawing — tap a measurement in the wizard to change it.
        </p>
        <DimensionPlate
          figLabel="Your sign, to scale"
          layout={layout}
          letterHeightMm={p.letterHeightMm}
          fallbackText={p.text}
          fontFamily={`'${def.cssFamily}', sans-serif`}
          note={
            building.value ? (
              <>Building…</>
            ) : layout ? (
              <>
                <b>✓ Check passed</b> — drawn from your real letter outlines,{' '}
                {Math.round(layout.widthMm)} × {Math.round(layout.heightMm)} mm.
              </>
            ) : (
              <>Building…</>
            )
          }
        />
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          What we check — and what we can't promise
        </h2>
        <p class="lede">
          No sign leaves this app on a hope. Before any download unlocks, the design has
          passed the same checks a careful maker would run by hand:
        </p>
        <ul class="num-list">
          <li>
            <b>Every piece fits your printer</b> — or the sign is split into numbered pieces
            with real connectors, and piece 1 is a fit-test piece.
          </li>
          <li>
            <b>The light is fitted, not guessed</b> — the LED strip is laid out inside your
            actual letters, the power supply is sized with headroom, and the wiring plan
            keeps the voltage drop in bounds.
          </li>
          <li>
            <b>Nothing prints in the air</b> — pieces are shaped to print without supports,
            or the export stays locked and the fix is a button.
          </li>
          <li>
            <b>Outdoor signs are designed for weather</b> — drains at the low points, a
            cable gland, a face gasket and sealed seams are built into the shapes. That is
            a design intent, not a certified IP rating: no lab has tested your printed
            sign, and printed plastic is only as waterproof as the print itself.
          </li>
          <li>
            <b>Your design stays yours</b> — everything runs on your phone or tablet, works
            fully offline, and there is no account and no upload.
          </li>
        </ul>
      </Card>
    </>
  );
}
