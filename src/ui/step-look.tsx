import { useRef, useState } from 'preact/hooks';
import { project, updateProject } from '../state/project';
import { currentPermit,currentAssessment, currentLayout, currentLed, currentParts, building } from '../state/derived';
import { stageFocus, stageNight } from '../state/preview';
import {
  buildPartsScene,
  connectorPartIds,
  finishFor,
  makeGlowCanvas,
  nightGlow,
  spotStrengthForVerdict,
} from '../viewport/scene-data';
import { Card } from './components';
import { SceneLazy } from './scene-lazy';
import { openPresent } from './present-launch';
import type { SceneSpec } from '../viewport/Scene3D';
import { FixButtons } from './fix-buttons';
import type { PartPrintReport } from '../printability/printability';

const FACE_SWATCHES = ['#FFF6E0', '#FFFFFF', '#FFD98A', '#FF6B57', '#2E7CF6', '#21303E'];
const SHELL_SWATCHES = ['#2E7CF6', '#21303E', '#FF6B57', '#2FBF9B', '#FFC53D', '#FFFFFF'];

/**
 * Step 5 — Look + the guided inspection. Colours on top; below, every
 * printed piece with its chosen pose and bed contact, and every check
 * verdict in plain words with its fix as a button.
 *
 * Wave 8A: the stage draws currentParts in assembled positions (§0.3).
 * Tapping an inspection row focuses that piece on the stage (§5.2) —
 * a material/visibility change only, never a rebuild (§0.2 contract).
 */
export function StepLook() {
  const p = project.value;
  const assessment = currentAssessment.value;
  const parts = currentParts.value;
  const reportById = new Map(
    (assessment?.print?.parts ?? []).map((r) => [r.partId, r] as const),
  );
  const verdicts = (assessment?.verdicts ?? []).filter((v) => v.step === 5);
  const errors = verdicts.filter((v) => v.level === 'error');
  const pieceNumbers = [...new Set((parts ?? []).map((pt) => pt.pieceNumber).filter((n) => n !== null))].sort(
    (a, b) => (a as number) - (b as number),
  );
  const [lookLifted, setLookLifted] = useState(false);

  interface PieceInfo {
    n: number;
    char: string;
    roles: string;
    bedArea: number;
    bad: boolean;
  }
  const pieceInfo = (pieceNumber: number): PieceInfo => {
    const pieceParts = (parts ?? []).filter((pt) => pt.pieceNumber === pieceNumber);
    const reports = pieceParts
      .map((pt) => reportById.get(pt.id))
      .filter((r): r is PartPrintReport => !!r);
    // The exact problem predicate the list has always used (§5.2).
    const bad = reports.some(
      (r) => r.resolution === 'blocked' || r.resolution === 'resplit' || !r.fitsBed,
    );
    const minBed = reports.length > 0 ? Math.min(...reports.map((r) => r.bedFace?.areaMm2 ?? 0)) : 0;
    return {
      n: pieceNumber,
      char: pieceParts[0]?.char ?? '?',
      roles: pieceParts.map((pt) => pt.role).join(' + '),
      bedArea: Math.round(minBed),
      bad,
    };
  };
  const pieceCaption = (pi: PieceInfo) =>
    `Piece ${pi.n} · ${pi.char} — ${pi.roles} · sits on ${pi.bedArea} mm² of bed${
      pi.bad ? ' · needs a fix below' : ' · ✓ ready'
    }`;

  const problemIds = new Set(
    (parts ?? [])
      .filter((pt) => {
        const r = reportById.get(pt.id);
        return !!r && (r.resolution === 'blocked' || r.resolution === 'resplit' || !r.fitsBed);
      })
      .map((pt) => pt.id),
  );
  const connectorIds = parts ? connectorPartIds(parts) : [];

  const focus = stageFocus.value;
  const sceneFocus =
    focus.kind === 'piece'
      ? ({ kind: 'piece', pieceNumber: focus.pieceNumber } as const)
      : focus.kind === 'connectors'
        ? ({ kind: 'connectors' } as const)
        : ({ kind: 'none' } as const);
  const finish = finishFor(p.material);
  /* ---- §5.1 day / night ---- */
  const led = currentLed.value;
  const layout = currentLayout.value;
  const night = stageNight.value && p.lightingMode !== 'none';
  const glowPlan =
    night && led ? nightGlow(p.lightingMode, p.colors, led.diffusion) : null;
  // Hot-spot canvas: regenerated ONLY when currentLed changes (§5.1).
  const glowCache = useRef<{ led: unknown; canvas: HTMLCanvasElement | null }>({
    led: null,
    canvas: null,
  });
  if (glowCache.current.led !== led) {
    glowCache.current = {
      led,
      canvas:
        led && layout
          ? makeGlowCanvas(
              layout.widthMm,
              layout.heightMm,
              led.diffusion.pMm,
              // Strength is a pure function of the LED layout, so the
              // cached canvas is right whenever night is toggled on.
              spotStrengthForVerdict(led.diffusion.verdict),
            )
          : null,
    };
  }
  const partsScene =
    parts && !building.value
      ? buildPartsScene(parts, {
          colors: p.colors,
          finish,
          focus: sceneFocus,
          problemIds,
          faceLifted: lookLifted,
          night: glowPlan,
          glowCanvas: night ? glowCache.current.canvas : null,
        })
      : null;
  const lookSpec: SceneSpec | null = partsScene
    ? {
        key: `look-${partsScene.buildKey}-${focus.kind}-${
          focus.kind === 'piece' ? focus.pieceNumber : ''
        }-${lookLifted}-${night}`,
        glyphs: 'all',
        view: 'three-quarter',
        parts: partsScene,
        night,
        keyLightScale: finish.lightBoost,
      }
    : null;
  const verdictWord = !led
    ? ''
    : led.diffusion.verdict === 'even'
      ? 'Even glow'
      : led.diffusion.verdict === 'scallop'
        ? 'Slight ripple likely'
        : 'Dots will show';
  const focusedPiece =
    focus.kind === 'piece' ? pieceNumbers.find((n) => n === focus.pieceNumber) : undefined;

  const togglePiece = (n: number) => {
    stageFocus.value =
      focus.kind === 'piece' && focus.pieceNumber === n
        ? { kind: 'none' }
        : { kind: 'piece', pieceNumber: n };
  };

  return (
    <>
      <Card>
        <h2 class="question">Pick the colours</h2>
        <p class="lede">Tap a colour to try it on your sign.</p>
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
        <div class="chip-row" style={{ marginTop: 16, alignItems: 'center' }}>
          <span class="honesty-chip">Exact — your real shapes</span>
          <button
            type="button"
            class="chip"
            aria-pressed={!night}
            onClick={() => (stageNight.value = false)}
          >
            Day
          </button>
          <button
            type="button"
            class="chip"
            aria-pressed={night}
            disabled={p.lightingMode === 'none'}
            onClick={() => (stageNight.value = true)}
          >
            Lit at night
          </button>
          {focus.kind !== 'none' && (
            <button
              type="button"
              class="chip"
              onClick={() => (stageFocus.value = { kind: 'none' })}
            >
              Show everything
            </button>
          )}
        </div>
        <div style={{ marginTop: 10 }}>
          <SceneLazy
            spec={lookSpec}
            label="Your sign in 3D in the colours you picked"
            night={night}
            legend={lookLifted ? ['Faces lifted — see the hollow letters'] : ['Your sign, faces on']}
          />
        </div>
        {p.lightingMode === 'none' && (
          <p class="scene-note">No lights in this sign — nothing to light up.</p>
        )}
        {night && (
          <>
            <span class="honesty-chip preview">Preview — glow is a prediction</span>
            <p class="scene-note">
              Preview — glow predicted from the LED spacing rule ({verdictWord}). The real
              strip will vary a little.
            </p>
            {p.colors.face === '#21303E' && (
              <p class="scene-note">Dark faces glow dim — that's real, not a bug.</p>
            )}
          </>
        )}
        {focus.kind === 'piece' && focusedPiece !== undefined && (
          <p class="scene-note">{pieceCaption(pieceInfo(focusedPiece as number))}</p>
        )}
        {focus.kind === 'connectors' && (
          <p class="scene-note">
            Joints &amp; connectors — the coral parts join your pieces together.
          </p>
        )}
        <div class="chip-row" style={{ marginTop: 14 }}>
          <button
            type="button"
            class="chip"
            aria-pressed={lookLifted}
            onClick={() => setLookLifted(!lookLifted)}
          >
            {lookLifted ? 'Put the faces back' : 'Lift the faces — see inside'}
          </button>
          <button type="button" class="chip" onClick={openPresent}>
            See it in a room
          </button>
        </div>
      </Card>

<p class={currentPermit.value?"soft":"heads-up"}>{currentPermit.value?'✓ Everything is ready':assessment?.verdicts.find(v=>v.level==='error')?.message??'Checking the pieces…'}</p><details><summary>Show print pieces & inspection</summary>      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          The guided inspection
        </h2>
        <p class="lede">
          We measured every piece in its print pose: flat bed contact, nothing leaning
          into the air, walls a whole number of printer lines. Pieces print in this order —
          piece 1 is always the fit test. Tap a piece to see it on the sign above.
        </p>
        {building.value || !parts ? (
          <p class="lede">Building your pieces…</p>
        ) : (
          <div>
            {pieceNumbers.map((n) => {
              const pi = pieceInfo(n as number);
              return (
                <button
                  key={pi.n}
                  type="button"
                  class={`piece-rowbtn ${pi.bad ? 'bad' : ''}`}
                  aria-pressed={focus.kind === 'piece' && focus.pieceNumber === pi.n}
                  onClick={() => togglePiece(pi.n)}
                >
                  <b>
                    Piece {pi.n} · {pi.char}
                  </b>{' '}
                  — {pi.roles} · sits on {pi.bedArea} mm² of bed
                  {pi.n === 1 ? ' · your fit-test piece, print it first' : ''}
                  {pi.bad ? ' · needs a fix below' : ' · ✓ ready'}
                </button>
              );
            })}
            {connectorIds.length > 0 && (
              <button
                type="button"
                class="piece-rowbtn"
                aria-pressed={focus.kind === 'connectors'}
                onClick={() =>
                  (stageFocus.value =
                    focus.kind === 'connectors'
                      ? { kind: 'none' }
                      : { kind: 'connectors' })
                }
              >
                <b>Joints &amp; connectors</b> — {connectorIds.length} part
                {connectorIds.length > 1 ? 's' : ''} that join the pieces · tap to see them
                on the sign
              </button>
            )}
          </div>
        )}
        <div style={{ marginTop: 12 }}>
          {verdicts.length === 0 && !building.value && (
            <div class="check-row ready">
              <p>✓ Check passed — every piece sits flat and prints clean.</p>
            </div>
          )}
          {verdicts.map((v) => (
            <div key={v.id + v.message} class={`check-row ${v.level}`}>
              <p>
                {v.level === 'error' ? '✕ ' : v.level === 'warning' ? '⚠ ' : ''}
                <b>{v.id}</b> — {v.message}
              </p>
              {v.level !== 'ready' && <FixButtons verdict={v} />}
            </div>
          ))}
          {errors.length > 0 && (
            <p class="lede" style={{ marginTop: 10 }}>
              {errors.length} red check{errors.length > 1 ? 's' : ''} — the print kit in Step 6
              stays locked until they're fixed. The fixes are buttons, right here.
            </p>
          )}
        </div>
      </Card></details>
    </>
  );
}
