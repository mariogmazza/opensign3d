import { useRef, useState } from 'preact/hooks';
import { project, updateProject } from '../state/project';
import { currentPermit, currentAssessment, currentLayout, currentLed, currentParts, building } from '../state/derived';
import { stageFocus, stageNight } from '../state/preview';
import {
  buildPartsScene,
  connectorPartIds,
  finishFor,
  makeGlowCanvas,
  nightGlow,
  spotStrengthForVerdict,
} from '../viewport/scene-data';
import { SettingDetails } from './studio-settings';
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
  const projectError = assessment?.verdicts.find((v) => v.level === 'error');
  const printStatus = currentPermit.value
    ? '✓ Ready to print'
    : errors.length > 0
      ? `${errors.length} finish check${errors.length === 1 ? '' : 's'} to resolve`
      : projectError?.message ?? 'Checking the pieces…';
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
    <div class="studio-settings">
      <section class="setting-section" aria-labelledby="face-colour-label">
        <h2 class="setting-label" id="face-colour-label">Front face</h2>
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
      </section>
      <section class="setting-section" aria-labelledby="shell-colour-label">
        <h2 class="setting-label" id="shell-colour-label">Letter sides</h2>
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
      </section>
      <section class="setting-section" aria-label="Preview controls">
        <div class="chip-row" style={{ marginTop: 16, alignItems: 'center' }}>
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
        {focus.kind === 'piece' && focusedPiece !== undefined && (
          <p class="scene-note">{pieceCaption(pieceInfo(focusedPiece as number))}</p>
        )}
        {focus.kind === 'connectors' && (
          <p class="scene-note">
            Joints &amp; connectors — the coral parts join your pieces together.
          </p>
        )}
        <div class="chip-row" style={{ marginTop: 8 }}>
          <button type="button" class="chip" onClick={openPresent}>
            See it in a room
          </button>
        </div>
      </section>

      <section class="setting-section" aria-label="Print status">
        <div class={`check-row ${currentPermit.value ? 'ready' : projectError ? 'error' : 'warning'}`}>
          <p>{printStatus}</p>
        </div>
        {errors.map((v) => (
          <div key={v.id + v.message} class="check-row error">
            <p>{v.message}</p>
            <FixButtons verdict={v} />
          </div>
        ))}
      </section>

      <SettingDetails title="Assembled sign preview" reveal={focus.kind === 'none' ? undefined : focus}>
        <button
          type="button"
          class="chip"
          aria-pressed={lookLifted}
          onClick={() => setLookLifted(!lookLifted)}
        >
          {lookLifted ? 'Close the faces' : 'Lift the faces'}
        </button>
        <div style={{ marginTop: 10 }}>
          <SceneLazy
            spec={lookSpec}
            label="Your sign in 3D in the colours you picked"
            night={night}
            legend={lookLifted ? ['Faces lifted — see the hollow letters'] : ['Your sign, faces on']}
          />
        </div>
        {night && (
          <>
            <p class="scene-note">Predicted from LED spacing · {verdictWord}</p>
            {p.colors.face === '#21303E' && (
              <p class="scene-note">Dark face colours reduce the glow.</p>
            )}
          </>
        )}
      </SettingDetails>

      <SettingDetails title="Print pieces and inspection">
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
                  · {pi.roles} · {pi.bedArea} mm² bed contact
                  {pi.n === 1 ? ' · fit test' : ''}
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
                {connectorIds.length > 1 ? 's' : ''}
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
        </div>
      </SettingDetails>
    </div>
  );
}
