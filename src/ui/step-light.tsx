import { useState } from 'preact/hooks';
import { project, updateProject, clampDepth, clampLetterHeight } from '../state/project';
import { currentLayout, currentLed, currentWeather, building } from '../state/derived';
import { assessStep3, type LedVerdict } from '../checks/step3';
import {
  LED_PRODUCTS,
  ledProduct,
  productsForMode,
  ledPitchMm,
  type LedProduct,
} from '../led/products';
import { material } from '../data/materials';
import type { GlyphLedLayout } from '../led/layout';
import { Card, StepperSheet } from './components';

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

/* ---------------- Section plate (Blueprint, set into a B card) -------- */

// The section draws the REAL shell the kernel builds (Phase 4): wall,
// base and face thickness all come from the same constants the Manifold
// parts are built with — the drawing cannot promise a different letter.
import { FACE_T_MM } from '../kernel/build-parts';
const FACE_T = FACE_T_MM;

function SectionPlate(props: {
  glyph: GlyphLedLayout;
  product: LedProduct;
  depthMm: number;
  baseMm: number;
  wallMm: number;
  night: boolean;
  ratio: number;
  verdict: 'even' | 'scallop' | 'dots';
  onTapDepth: () => void;
  note?: preact.ComponentChildren;
}) {
  const { glyph, product, depthMm, baseMm } = props;
  const section = glyph.section;
  if (!section) {
    return (
      <div class="plate">
        <div class="plate-head">
          <span>FIG. 3 — SECTION A–A′</span>
          <span>Units: MM</span>
        </div>
        <p class="plate-note">No letter to cut open yet — the drafter needs your words first.</p>
      </div>
    );
  }
  const [a, b] = section.widest;
  const strokeW = b - a;
  const centre = (a + b) / 2;
  const isNeon = product.kind === 'neon';
  const emitterH = product.heightMm;
  const emitterW = product.widthMm;
  const emitterZ0 = isNeon ? depthMm - FACE_T - emitterH : baseMm;
  const diffuserZ = depthMm - FACE_T;
  const lightRoom = Math.max(0, diffuserZ - (emitterZ0 + (isNeon ? 0 : emitterH)));
  const pitch = ledPitchMm(product);

  // Drawing space: x across the stroke, y = z (flipped for SVG).
  const marginL = 16;
  const marginR = 52; // room for the light-room dimension
  const marginT = 16;
  const marginB = 30; // wire exit below the back
  const W = strokeW + marginL + marginR;
  const H = depthMm + marginT + marginB;
  const X = (x: number) => marginL + (x - a);
  const Y = (z: number) => marginT + (depthMm - z);
  const fs = Math.max(5.5, Math.min(9.5, W * 0.045));

  // Emitters across the interior at the real pitch (night hot spots sit
  // exactly here — drawn from the D/P rule, not decoration).
  const emitters: number[] = [];
  if (!isNeon) {
    const inner = Math.max(0, strokeW - 2 * props.wallMm - 4);
    const n = Math.max(1, Math.floor(inner / pitch));
    for (let i = 0; i <= n; i++) emitters.push(centre - inner / 2 + (inner * i) / Math.max(1, n));
  }
  const spotOpacity = props.verdict === 'dots' ? 0.9 : props.verdict === 'scallop' ? 0.4 : 0;

  return (
    <div class={`plate ${props.night ? 'plate-night' : ''}`}>
      <div class="plate-head">
        <span>FIG. 3 — SECTION · LETTER {glyph.char}</span>
        <span>{props.night ? 'NIGHT' : 'DAY'}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Cut-open letter ${glyph.char}: the ${product.name} sits inside a ${Math.round(strokeW)} mm wide, ${depthMm} mm deep letter. Light room ${Math.round(lightRoom)} mm.`}
      >
        <defs>
          <radialGradient id="hotspot" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FFF7DE" stop-opacity="1" />
            <stop offset="55%" stop-color="#FFE9A8" stop-opacity="0.55" />
            <stop offset="100%" stop-color="#FFE9A8" stop-opacity="0" />
          </radialGradient>
        </defs>

        {/* shell walls */}
        <rect x={X(a)} y={Y(depthMm)} width={props.wallMm} height={depthMm} fill="rgba(234,244,255,0.28)" stroke="#3FD6FF" stroke-width="0.8" />
        <rect x={X(b - props.wallMm)} y={Y(depthMm)} width={props.wallMm} height={depthMm} fill="rgba(234,244,255,0.28)" stroke="#3FD6FF" stroke-width="0.8" />
        {/* back plate */}
        <rect x={X(a)} y={Y(baseMm)} width={strokeW} height={baseMm} fill="rgba(234,244,255,0.4)" stroke="#3FD6FF" stroke-width="0.8" />
        {/* face plate */}
        <rect
          x={X(a)}
          y={Y(depthMm)}
          width={strokeW}
          height={FACE_T}
          fill={props.night ? '#FFEFC4' : 'rgba(255,246,224,0.75)'}
          stroke="#3FD6FF"
          stroke-width="0.8"
        />
        {/* night: even glow wash + predicted hot spots on the face */}
        {props.night && (
          <>
            <rect x={X(a)} y={Y(depthMm)} width={strokeW} height={Math.max(3, FACE_T + 2)} fill="#FFDF8E" opacity={0.35} />
            {spotOpacity > 0 &&
              emitters.map((ex) => (
                <ellipse
                  key={ex}
                  cx={X(ex)}
                  cy={Y(depthMm) + 1}
                  rx={pitch * 0.52}
                  ry={Math.max(2.5, FACE_T + 2)}
                  fill="url(#hotspot)"
                  opacity={spotOpacity}
                />
              ))}
          </>
        )}

        {/* the emitter: strip / module on the back, or neon tube in its face groove */}
        {isNeon ? (
          <>
            <rect x={X(centre - emitterW / 2 - 1)} y={Y(depthMm)} width={emitterW + 2} height={emitterH + 1} fill="none" stroke="#FFD98A" stroke-width="0.8" stroke-dasharray="3 2" />
            <rect x={X(centre - emitterW / 2)} y={Y(diffuserZ)} width={emitterW} height={emitterH} rx={emitterW / 2} fill="#FF8A75" stroke="#FFD98A" stroke-width="0.8" />
          </>
        ) : (
          <>
            <rect
              x={X(centre - emitterW / 2)}
              y={Y(baseMm + emitterH)}
              width={emitterW}
              height={emitterH}
              fill="#FFC53D"
              stroke="#FFD98A"
              stroke-width="0.7"
            />
            {emitters.map((ex) => (
              <circle key={ex} cx={X(ex)} cy={Y(baseMm + emitterH + 1)} r={1.1} fill={props.night ? '#FFF3C4' : '#B9D6F7'} />
            ))}
            {/* light rays in day view */}
            {!props.night &&
              emitters.slice(0, 7).map((ex) => (
                <line key={ex} x1={X(ex)} y1={Y(baseMm + emitterH)} x2={X(ex)} y2={Y(diffuserZ)} stroke="rgba(255,217,138,0.4)" stroke-width="0.7" stroke-dasharray="2.5 2" />
              ))}
          </>
        )}

        {/* wire exit through the back, beside the strip end */}
        <line x1={X(centre + emitterW / 2 + 5)} y1={Y(0)} x2={X(centre + emitterW / 2 + 5)} y2={Y(-marginB + 8)} stroke="#5DF0A5" stroke-width="1.4" />
        <circle cx={X(centre + emitterW / 2 + 5)} cy={Y(0)} r={1.8} fill="#5DF0A5" />
        <text x={W - 4} y={Y(-marginB + 14)} text-anchor="end" font-family="var(--font-mono)" font-size={fs * 0.85} fill="#5DF0A5">
          WIRE OUT Ø{glyph.wireHole?.diameterMm ?? 5}
        </text>

        {/* stroke width dimension (top) */}
        <line x1={X(a)} y1={Y(depthMm) - 5} x2={X(b)} y2={Y(depthMm) - 5} stroke="#3FD6FF" stroke-width="0.9" />
        <text x={W / 2} y={Y(depthMm) - 8} text-anchor="middle" font-family="var(--font-mono)" font-size={fs * 0.85} fill="#3FD6FF">
          STROKE {Math.round(strokeW)} · CLEAR {Math.round(Math.max(0, strokeW - 2 * props.wallMm))}
        </text>

        {/* light-room dimension (right) — tappable, opens the depth stepper */}
        <g class="dim-hit" onClick={props.onTapDepth} role="button" aria-label={`Light room ${Math.round(lightRoom)} millimetres. Tap to change letter depth.`}>
          <rect x={X(b) + 6} y={Y(depthMm)} width={42} height={depthMm} fill="transparent" />
          <line x1={X(b) + 4} y1={Y(diffuserZ)} x2={X(b) + 16} y2={Y(diffuserZ)} stroke="#FFD98A" stroke-width="0.8" />
          <line x1={X(b) + 4} y1={Y(emitterZ0 + (isNeon ? 0 : emitterH))} x2={X(b) + 16} y2={Y(emitterZ0 + (isNeon ? 0 : emitterH))} stroke="#FFD98A" stroke-width="0.8" />
          <line x1={X(b) + 13} y1={Y(diffuserZ)} x2={X(b) + 13} y2={Y(emitterZ0 + (isNeon ? 0 : emitterH))} stroke="#FFD98A" stroke-width="1.1" />
          <text
            x={X(b) + 20}
            y={(Y(diffuserZ) + Y(emitterZ0)) / 2}
            transform={`rotate(-90 ${X(b) + 20} ${(Y(diffuserZ) + Y(emitterZ0)) / 2})`}
            text-anchor="middle"
            font-family="var(--font-mono)"
            font-size={fs * 0.9}
            fill="#FFD98A"
          >
            {Math.round(lightRoom)} ✎
          </text>
        </g>
        <text x={X(b) + 7} y={Y(-7)} font-family="var(--font-mono)" font-size={fs * 0.75} fill="#FFD98A">
          LIGHT ROOM
        </text>
        <text x={X(a)} y={Y(-marginB + 14)} font-family="var(--font-mono)" font-size={fs * 0.85} fill="#B9D6F7">
          DEPTH {depthMm}
        </text>
      </svg>
      {props.note ? <p class="plate-note">{props.note}</p> : null}
    </div>
  );
}

/* ---------------- Step 3 — Light ---------------- */

export function StepLight() {
  const p = project.value;
  const layout = currentLayout.value;
  const led = currentLed.value;
  const product = ledProduct(p.ledProductId);
  const mat = material(p.material);
  const [night, setNight] = useState(false);
  const [depthSheet, setDepthSheet] = useState(false);
  const verdicts = assessStep3(p, led);
  const firstChar = (p.text.trim() || 'O').charAt(0).toUpperCase();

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
      const strip = ledProduct('strip-8mm-60');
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

  return (
    <>
      <Card>
        <h2 class="question">Pick the glow</h2>
        <p class="lede">One decision: how the light lives in your letters. Everything else follows from it.</p>
        <div class="mode-grid">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              class="mode-card"
              aria-pressed={p.lightingMode === m.id}
              onClick={() => pickMode(m.id)}
            >
              <ModeGlyph mode={m.id} char={firstChar} />
              <span class="mode-name">{m.name}</span>
              <span class="mode-sub">{m.sub}</span>
            </button>
          ))}
        </div>
      </Card>

      {p.lightingMode !== 'none' && (
        <Card>
          <h2 class="question" style={{ fontSize: 22 }}>
            Which light goes inside?
          </h2>
          <p class="lede">
            Real products, real sizes — the checks below use these exact numbers. Picking one locks
            the whole sign to its voltage ({product.voltage} V), so nothing can mismatch.
          </p>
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
          </div>
        </Card>
      )}

      {p.lightingMode !== 'none' && (
        <Card>
          <h2 class="question" style={{ fontSize: 22 }}>
            Inside your narrowest letter
          </h2>
          <p class="lede">
            Cut open and drawn to scale — the narrowest letter is where light gets tight, so it's
            the one we check. Tap the amber measurement to change the depth.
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
            <SectionPlate
              glyph={featured}
              product={product}
              depthMm={p.depthMm}
              baseMm={mat.adhesion.baseMinMm}
              wallMm={currentWeather.value?.wallMm ?? mat.adhesion.defaultWallMm}
              night={night}
              ratio={led?.diffusion.ratio ?? 0}
              verdict={led?.diffusion.verdict ?? 'even'}
              onTapDepth={() => setDepthSheet(true)}
              note={
                building.value ? (
                  <>Drafter is re-tracing the light path…</>
                ) : led ? (
                  <>
                    {night ? (
                      <>
                        <b>Preview, honestly labelled:</b> the bright spots are drawn where the
                        spacing rule predicts them (light room {Math.round(led.diffusion.dMm)} mm,
                        LEDs {led.diffusion.pMm.toFixed(0)} mm apart — ratio{' '}
                        {led.diffusion.ratio.toFixed(1)}).{' '}
                      </>
                    ) : (
                      <>
                        The {product.widthMm} mm {product.kind} runs down the middle of the stroke,{' '}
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
                  <>Drafter is warming up…</>
                )
              }
            />
          ) : (
            <p class="lede">Type your words in Step 1 and the drafter will cut a letter open here.</p>
          )}
          {layout && <span hidden>{layout.glyphCount}</span>}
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
                <b>{led.totalWatts.toFixed(1)} W</b> total — the app fits a{' '}
                <b>{led.psu.watts} W supply</b> (running at {Math.round(led.psu.loadPct)}%,{' '}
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
              : 'Drafter is still tracing…'}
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
