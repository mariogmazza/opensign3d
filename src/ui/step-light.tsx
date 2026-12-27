import { useState } from 'preact/hooks';
import { project, updateProject, clampDepth, clampLetterHeight } from '../state/project';
import { currentLayout, currentLed, currentDisplay, building } from '../state/derived';
import { assessStep3, type LedVerdict } from '../checks/step3';
import {
  LED_PRODUCTS,
  PSU_MAX_LOAD_PCT,
  ledProduct,
  productsForMode,
  type LedProduct,
} from '../led/products';
import { material } from '../data/materials';
import type { GlyphLedLayout } from '../led/layout';
import { Card, StepperSheet } from './components';
import { SceneLazy } from './scene-lazy';
import type { SceneSpec } from '../viewport/Scene3D';
import {
  ledScenePoints,
  lightRoomMm,
  stripSample,
  wireOutRun,
} from '../viewport/scene-data';

const lightDisplayGenerations = new WeakMap<object, number>();
let nextLightDisplayGeneration = 0;
function lightDisplayGeneration(display: object | null | undefined): number {
  if (!display) return 0;
  let generation = lightDisplayGenerations.get(display);
  if (generation === undefined) {
    generation = ++nextLightDisplayGeneration;
    lightDisplayGenerations.set(display, generation);
  }
  return generation;
}


type Mode = 'front' | 'halo' | 'sides' | 'front-sides' | 'neon' | 'none';

const MODES: Array<{ id: Mode; name: string; sub: string }> = [
  { id: 'front', name: 'Glowing front', sub: 'The classic lit-up letter face' },
  { id: 'halo', name: 'Halo', sub: 'Light spills out behind, onto the wall' },
  { id: 'sides', name: 'Glowing sides', sub: 'The letter edges glow, face stays solid' },
  { id: 'front-sides', name: 'Front + sides', sub: 'Face and edges together — brightest' },
  { id: 'neon', name: 'Neon look', sub: 'A glowing tube, like real neon' },
  { id: 'none', name: 'No lights', sub: 'A plain sign — skip the wiring' },
];

/** Tiny pictogram: the user's own first letter, lit the mode's way. */
function ModeGlyph(props: { mode: Mode; char: string }) {
  const c = props.char || 'A';
  const glow = (fill: string, blur: number, opacity: number) => (
    <text
      x="30"
      y="44"
      text-anchor="middle"
      font-family="'Anton', sans-serif"
      font-size="44"
      fill={fill}
      opacity={opacity}
      class="glow-anim"
      style={{ filter: `blur(${blur}px)` }}
    >
      {c}
    </text>
  );
  return (
    <svg viewBox="0 0 60 56" class="mode-glyph" aria-hidden="true">
      {props.mode === 'halo' && glow('#FFC53D', 5, 0.95)}
      {props.mode === 'front' && glow('#FFD98A', 3.5, 0.9)}
      {props.mode === 'front-sides' && glow('#FFD98A', 4, 0.95)}
      {props.mode === 'sides' && glow('#3FD6FF', 3, 0.8)}
      <text
        x="30"
        y="44"
        text-anchor="middle"
        font-family="'Anton', sans-serif"
        font-size="44"
        fill={
          props.mode === 'none'
            ? '#71808E'
            : props.mode === 'neon'
              ? 'none'
              : props.mode === 'halo' || props.mode === 'sides'
                ? '#21303E'
                : '#FFF3D6'
        }
        stroke={props.mode === 'neon' ? '#FF6B57' : 'none'}
        stroke-width={props.mode === 'neon' ? 2.4 : 0}
      >
        {c}
      </text>
    </svg>
  );
}

/** Animated mini sample in a product card (SVG only — never WebGL):
 *  dots at the product's RELATIVE pitch so densities compare honestly. */
function ProdMini(props: { prod: LedProduct }) {
  const prod = props.prod;
  if (prod.kind === 'neon') {
    return (
      <svg viewBox="0 0 120 16" class="prod-mini" aria-hidden="true">
        <rect x="2" y="4" width="116" height="8" rx="4" fill="#FF6B57" opacity="0.3" />
        <rect x="2" y="6.5" width="116" height="3" rx="1.5" fill="#FF6B57" class="dot-anim" />
      </svg>
    );
  }
  if (prod.kind === 'module') {
    const pitchPx = Math.max(18, (prod.modulePitchMm ?? 110) * 0.55);
    const blocks = [];
    for (let x = 4; x < 116; x += pitchPx) blocks.push(x);
    return (
      <svg viewBox="0 0 120 16" class="prod-mini" aria-hidden="true">
        <rect x="2" y="7" width="116" height="2" fill="#33475B" />
        {blocks.map((x, i) => (
          <rect
            key={x}
            x={x}
            y="3"
            width="13"
            height="10"
            rx="2"
            fill="#FFC53D"
            class="dot-anim"
            style={{ animationDelay: `${i * 0.3}s` }}
          />
        ))}
      </svg>
    );
  }
  const pitchPx = Math.min(16, Math.max(4, (1000 / prod.ledsPerM) * 0.55));
  const dots = [];
  for (let x = 5; x < 118; x += pitchPx) dots.push(x);
  return (
    <svg viewBox="0 0 120 16" class="prod-mini" aria-hidden="true">
      <rect x="2" y="6.5" width="116" height="3" fill="#33475B" />
      {dots.map((x, i) => (
        <circle
          key={x}
          cx={x}
          cy="8"
          r="2.1"
          fill="#FFC53D"
          class="dot-anim"
          style={{ animationDelay: `${(i % 6) * 0.25}s` }}
        />
      ))}
    </svg>
  );
}

const CONTEXTS: Array<{ id: 'dark' | 'living' | 'outside'; name: string; wall: string }> = [
  { id: 'dark', name: 'Dark room', wall: '#26313D' },
  { id: 'living', name: 'Living room wall', wall: '#E9DFCE' },
  { id: 'outside', name: 'Outside wall', wall: '#AFC3CE' },
];

/* ---------------- Step 3 — Light ---------------- */

export function StepLight() {
  const p = project.value;
  const layout = currentLayout.value;
  const led = currentLed.value;
  const product = ledProduct(p.ledProductId);
  const mat = material(p.material);
  const [night, setNight] = useState(false);
  const [glowNight, setGlowNight] = useState(true);
  const [ctx, setCtx] = useState<'dark' | 'living' | 'outside'>('dark');
  const [depthSheet, setDepthSheet] = useState(false);
  const verdicts = assessStep3(p, led);

  const featured: GlyphLedLayout | null = led
    ? (led.glyphs[led.narrowest?.glyphIndex ?? 0] ?? led.glyphs[0] ?? null)
    : null;

  const pickMode = (mode: Mode) => {
    const patch: Parameters<typeof updateProject>[0] = { lightingMode: mode };
    if (mode === 'neon' && product.kind !== 'neon') {
      const neon = ledProduct('neon-6x12');
      patch.ledProductId = neon.id;
      patch.voltage = neon.voltage;
    }
    if (mode !== 'neon' && mode !== 'none' && product.kind === 'neon') {
      const strip = ledProduct('strip-10mm-60-5v');
      patch.ledProductId = strip.id;
      patch.voltage = strip.voltage;
    }
    updateProject(patch);
  };

  const pickProduct = (prod: LedProduct) => {
    // One voltage, locked (R7): the product brings its voltage with it.
    updateProject({ ledProductId: prod.id, voltage: prod.voltage });
  };

  const fixButton = (v: LedVerdict) => {
    switch (v.fix) {
      case 'narrower-strip': {
        const narrower = LED_PRODUCTS.filter(
          (c) => c.kind === product.kind && c.widthMm < product.widthMm,
        ).sort((x, y) => y.widthMm - x.widthMm)[0];
        return (
          <>
            {narrower && (
              <button type="button" class="fix-btn" onClick={() => pickProduct(narrower)}>
                Use the {narrower.widthMm} mm {narrower.kind}
              </button>
            )}
            <button
              type="button"
              class="fix-btn"
              onClick={() => updateProject({ letterHeightMm: clampLetterHeight(p.letterHeightMm + 25) })}
            >
              Make letters bigger (+25 mm)
            </button>
          </>
        );
      }
      case 'bigger-letters':
        return (
          <button
            type="button"
            class="fix-btn"
            onClick={() => updateProject({ letterHeightMm: clampLetterHeight(p.letterHeightMm + 25) })}
          >
            Make letters bigger (+25 mm)
          </button>
        );
      case 'deeper': {
        const denser = LED_PRODUCTS.filter(
          (c) => c.kind === 'strip' && c.ledsPerM > product.ledsPerM && c.widthMm <= product.widthMm + 2,
        ).sort((x, y) => x.widthMm - y.widthMm)[0];
        return (
          <>
            <button
              type="button"
              class="fix-btn"
              onClick={() => updateProject({ depthMm: clampDepth(p.depthMm + 10) })}
            >
              Make letters deeper (+10 mm)
            </button>
            {denser && (
              <button type="button" class="fix-btn" onClick={() => pickProduct(denser)}>
                Or use the denser strip ({denser.ledsPerM} LED/m)
              </button>
            )}
          </>
        );
      }
      case 'auto-psu':
        return (
          <button type="button" class="fix-btn" onClick={() => updateProject({ psuOverrideW: undefined })}>
            Let the app size the supply
          </button>
        );
      case 'psu-outside':
        return (
          <button type="button" class="fix-btn" onClick={() => updateProject({ psuLocation: 'external' })}>
            Put the supply outside
          </button>
        );
      case 'match-voltage':
        return (
          <button type="button" class="fix-btn" onClick={() => updateProject({ voltage: product.voltage })}>
            Lock the sign to {product.voltage} V
          </button>
        );
      case 'neon':
        return (
          <button type="button" class="fix-btn" onClick={() => pickMode('neon')}>
            Switch to the neon look
          </button>
        );
      default:
        return null;
    }
  };

  const products = productsForMode(p.lightingMode);

  /* ---- Wave 7 stages: friendly 3D samples for the selections ---- */
  const baseMm = mat.adhesion.baseMinMm;
  const display = currentDisplay.value;
  const displayReady = !!display && !building.value;
  const generation = lightDisplayGeneration(display);
  const wall = CONTEXTS.find((c) => c.id === ctx)!;
  const mode = p.lightingMode;
  const showDots =
    glowNight && led?.diffusion.verdict === 'dots' && p.qualityTarget === 'standard';
  const faceDots = showDots && led
    ? {
        points: led.glyphs.flatMap((g) =>
          ledScenePoints(g, product, p.depthMm, baseMm).points.map((pt) => ({
            ...pt,
            z: p.depthMm + 0.5,
          })),
        ),
        size: Math.max(3, (led.diffusion.pMm || 10) * 0.55),
        color: '#FFE9A8',
      }
    : null;
  const glowSpec: SceneSpec | null = displayReady
    ? {
        key: `glow-${generation}-${mode}-${product.id}-${glowNight}-${ctx}-${p.qualityTarget}-${led?.diffusion.verdict ?? ''}-${p.depthMm}-${p.colors.face}-${p.colors.shell}-${layout?.widthMm ?? 0}`,
        glyphs: 'all',
        view: 'front',
        night: glowNight,
        wall: { color: wall.wall, haloColor: mode === 'halo' ? '#FFC53D' : undefined },
        faceColor: mode === 'halo' ? '#33475B' : undefined,
        faceEmissive:
          mode === 'front' || mode === 'front-sides' ? (glowNight ? 1.0 : 0.3) : 0,
        shellEmissive: mode === 'sides' || mode === 'front-sides' ? 0.85 : 0,
        ledSets:
          mode === 'neon' && led
            ? led.glyphs.map((g) => ({
                scene: ledScenePoints(g, product, p.depthMm, baseMm),
                pointSize: Math.max(3, product.widthMm * 0.8),
                color: '#FF8A75',
              }))
            : [],
        faceDots,
        depthMm: p.depthMm,
      }
    : null;

  const featuredGlyph = featured ? layout?.glyphs[featured.glyphIndex] : undefined;
  const lightRoom = lightRoomMm(product, p.depthMm, baseMm);
  const insideSpec: SceneSpec | null =
    displayReady && featured && featuredGlyph
      ? {
          key: `inside-${generation}-${featured.glyphIndex}-${product.id}-${p.depthMm}-${night}-${p.colors.face}-${p.colors.shell}`,
          glyphs: [featured.glyphIndex],
          view: 'closeup',
          night,
          shellOpacity: 0.35,
          faceLifted: true,
          // Design review 2026-12-22: half the lift, straight over
          // the footprint — the face reads as the letter's own lid,
          // not a stray slab — and a tight frame on the letter so it
          // fills the stage (the sample may run edge-to-edge below).
          faceLiftMm: 12,
          frameBox: {
            cx: featuredGlyph.minX + featuredGlyph.widthMm / 2,
            cy: featuredGlyph.minY + featuredGlyph.heightMm * 0.36,
            radius: Math.max(featuredGlyph.widthMm, featuredGlyph.heightMm) * 0.66,
          },
          faceOpacity: 0.5,
          faceEmissive: night ? 0.75 : 0.1,
          ledSets: [
            {
              scene: ledScenePoints(featured, product, p.depthMm, baseMm),
              pointSize: Math.max(2.4, product.widthMm * 0.5),
              color: product.kind === 'neon' ? '#FF8A75' : '#FFC53D',
            },
          ],
          wireOut: wireOutRun(featured),
          sample: {
            sample: stripSample(product),
            // Wave 8C nit: the sample sits BELOW the letter, clear of
            // its bbox and at the base plane — it used to float in
            // front of the letter (z = depth + 22) and cross it.
            origin: {
              x: featuredGlyph.minX + featuredGlyph.widthMm / 2 - 60,
              y: featuredGlyph.minY - 42,
              z: 2,
            },
            color: product.kind === 'neon' ? '#FF6B57' : '#FFC53D',
          },
          depthMm: p.depthMm,
        }
      : null;

  return (
    <>
      <Card>
        <h2 class="question">Pick the glow</h2>
        <p class="lede">Choose a light effect to see it on your sign.</p>
        <div class="mode-grid">
          {MODES.map((m,i) => (
            <button
              key={m.id}
              type="button"
              class="mode-card"
              aria-pressed={p.lightingMode === m.id}
              onClick={() => pickMode(m.id)}
            >
              <span aria-hidden="true" class="lit-demo" style={{backgroundPosition: `${i%3*50}% ${i<3?0:100}%`}} />
              <span class="mode-name">{m.name}</span>
              <span class="mode-sub">{m.sub}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          See it like this
        </h2>
        <p class="lede">
          Your real sign on a wall — tap a glow style above and watch it change. Spin it, and try
          it in different rooms.
        </p>
        <div class="chip-row" style={{ marginBottom: 10 }}>
          <button type="button" class="chip" aria-pressed={!glowNight} onClick={() => setGlowNight(false)}>
            ☀ Day
          </button>
          <button type="button" class="chip" aria-pressed={glowNight} onClick={() => setGlowNight(true)}>
            ☾ Night
          </button>
        </div>
        <div class="chip-row" style={{ marginBottom: 12 }}>
          {CONTEXTS.map((c) => (
            <button
              key={c.id}
              type="button"
              class="chip"
              aria-pressed={ctx === c.id}
              onClick={() => setCtx(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
        <SceneLazy
          spec={glowSpec}
          night={glowNight}
          label="Your sign on a wall, lit the way you picked"
          legend={[
            mode === 'halo'
              ? 'Light spills behind the letters onto the wall'
              : mode === 'sides'
                ? 'The edges glow — the face stays solid'
                : mode === 'neon'
                  ? 'A glowing tube follows every letter'
                  : mode === 'none'
                    ? 'No lights — a plain, handsome sign'
                    : 'The faces glow',
            showDots
              ? 'Dots showing — that is the honest night prediction'
              : led?.diffusion.verdict === 'scallop'
                ? 'Slight ripple expected at night'
                : 'Smooth glow',
          ]}
        />
      </Card>

      {p.lightingMode !== 'none' && (
        <Card>
<details><summary>Recommended LED strip</summary>          <h2 class="question" style={{ fontSize: 22 }}>
            Which light goes inside?
          </h2>
          <p class="lede">
            Real products, real sizes — the checks below use these exact numbers. Picking one locks
            the whole sign to its voltage ({product.voltage} V), so nothing can mismatch.
          </p>
          {product.id !== p.ledProductId && (
            <p class="check-row error" role="alert">Saved light is retired or unknown. Preview only — select a current product below to unlock fabrication.</p>
          )}
          <div class="mode-grid">
            {products.map((prod) => (
              <button
                key={prod.id}
                type="button"
                class="mode-card product-card"
                aria-pressed={p.ledProductId === prod.id}
                onClick={() => pickProduct(prod)}
              >
                <span class="mode-name">{prod.name}</span>
                <span class="mode-sub">{prod.plain}</span>
                <ProdMini prod={prod} />
                <span class="prod-specs">
                  {prod.kind === 'module'
                    ? `${prod.wattsPerModule} W each · ${prod.modulePitchMm} mm apart`
                    : `${prod.wattsPerM} W/m · cut every ${prod.cutEveryMm} mm`}{' '}
                  · {prod.ipRating.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
          <p class="try-label" style={{ marginTop: 16 }}>How smooth should the glow be?</p>
          <div class="chip-row">
            <button
              type="button"
              class="chip"
              aria-pressed={p.qualityTarget === 'even'}
              onClick={() => updateProject({ qualityTarget: 'even' })}
            >
              Even glow — no dots
            </button>
            <button
              type="button"
              class="chip"
              aria-pressed={p.qualityTarget === 'standard'}
              onClick={() => updateProject({ qualityTarget: 'standard' })}
            >
              Dots are fine
            </button>
          </div></details>
        </Card>
      )}

      {p.lightingMode !== 'none' && (
        <Card>
<details><summary>Inside the letter</summary>          <h2 class="question" style={{ fontSize: 22 }}>
            Inside your narrowest letter
          </h2>
          <p class="lede">
            Your narrowest letter, see-through — it's where light gets tight, so it's the one we
            check. The strip sample below the letter is the real product at real size. Drag to
            spin.
          </p>
          <div class="chip-row" style={{ marginBottom: 12 }}>
            <button type="button" class="chip" aria-pressed={!night} onClick={() => setNight(false)}>
              ☀ Day
            </button>
            <button type="button" class="chip" aria-pressed={night} onClick={() => setNight(true)}>
              ☾ Night
            </button>
          </div>
          {featured ? (
            <>
              <SceneLazy
                spec={insideSpec}
                night={night}
                label={`Inside your narrowest letter ${featured.char}: the light, the wire, and a sample of the strip`}
                legend={[
                  product.kind === 'neon'
                    ? 'Orange tube = the neon, up near the face'
                    : 'Glowing dots = the light inside, at its real spacing',
                  'Green = the wire, out through the back',
                  ...(product.kind === 'strip' ? ['Coral marks on the sample = cut here only'] : []),
                ]}
              />
              <button type="button" class="depth-chip" onClick={() => setDepthSheet(true)}>
                Room for the light to spread: {Math.round(lightRoom)} mm — tap to change depth
              </button>
              <p class="scene-note">
                {building.value ? (
                  <>Building the light path…</>
                ) : led ? (
                  <>
                    {night ? (
                      <>
                        <b>Preview, honestly labelled:</b> the glow is drawn where the spacing
                        rule predicts it (light room {Math.round(led.diffusion.dMm)} mm, LEDs{' '}
                        {led.diffusion.pMm.toFixed(0)} mm apart — ratio{' '}
                        {led.diffusion.ratio.toFixed(1)}).{' '}
                      </>
                    ) : (
                      <>
                        The {product.widthMm} mm {product.kind} runs down the middle of the
                        stroke,{' '}
                      </>
                    )}
                    {led.diffusion.verdict === 'even' ? (
                      <>
                        <b>✓ Even glow</b> — the cones overlap before they reach the face.
                      </>
                    ) : led.diffusion.verdict === 'scallop' ? (
                      <>
                        <b>⚠ Slight ripple likely</b> — deepen the letters or pick a denser strip
                        to smooth it fully.
                      </>
                    ) : (
                      <>
                        <b>⚠ Dots will show</b> — the fix is below, as a button.
                      </>
                    )}
                  </>
                ) : (
                  <>Building…</>
                )}
              </p>
            </>
          ) : (
            <p class="lede">Type your words in Step 1 and your letter will appear here, opened up.</p>
          )}
          {layout && <span hidden>{layout.glyphCount}</span>}</details>
        </Card>
      )}

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          The light, in numbers
        </h2>
        {led && p.lightingMode !== 'none' ? (
          <>
            <ul class="num-list">
              <li>
                <b>{(led.fittedLengthMm / 1000).toFixed(2)} m</b> of {product.name.toLowerCase()} gets
                fitted ({(led.totalLengthMm / 1000).toFixed(2)} m traced,{' '}
                {(led.offcutMm / 1000).toFixed(2)} m of offcuts at the cut points)
              </li>
              {led.glyphs.map((g) => (
                <li key={g.glyphIndex}>
                  Letter <b>{g.char}</b> — {(g.fittedLengthMm / 1000).toFixed(2)} m
                  {g.runs.length > 1 ? ` in ${g.runs.length} runs` : ''}
                  {g.joints > 0 ? `, ~${g.joints} fold/solder joints` : ''}
                  {g.runs.some((r) => r.shortRun) ? ', one run shorter than a cut interval' : ''}
                </li>
              ))}
              <li>
                <b>{led.totalWatts.toFixed(1)} W</b> total — {led.psu.loadPct > PSU_MAX_LOAD_PCT ? 'rejected: ' : 'proposed: '}
                <b>{led.psu.watts} W supply</b> (running at {led.psu.loadPct.toFixed(1)}%,{' '}
                {led.psu.dims.join(' × ')} mm)
              </li>
              <li>
                Longest wire run {(led.longestFeedMm / 1000).toFixed(1)} m — voltage drop about{' '}
                {led.drop.pct.toFixed(1)}%
                {led.drop.injectionPoints > 0
                  ? `, so the strip gets fed at ${led.drop.injectionPoints + 1} points`
                  : ''}
              </li>
            </ul>
            <div style={{ marginTop: 12 }}>
              {verdicts.map((v) => (
                <div key={v.id + v.message} class={`check-row ${v.level}`}>
                  <p>
                    {v.level === 'error' ? '✕ ' : v.level === 'warning' ? '⚠ ' : ''}
                    {v.message}
                  </p>
                  {v.level !== 'ready' && fixButton(v)}
                </div>
              ))}
            </div>
          </>
        ) : (
          <p class="lede">
            {p.lightingMode === 'none'
              ? 'No lights in this sign — nothing to wire, nothing to check. The letters still split and print in Step 2.'
              : 'Building…'}
          </p>
        )}
      </Card>

      <StepperSheet
        open={depthSheet}
        title="Letter depth"
        sub="Deeper letters give the light more room to spread out — that's what smooths the glow."
        value={p.depthMm}
        unit="mm"
        min={24}
        max={120}
        step={4}
        onChange={(v) => updateProject({ depthMm: clampDepth(v) })}
        onClose={() => setDepthSheet(false)}
      />
    </>
  );
}
