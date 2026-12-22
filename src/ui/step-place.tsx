import { useState } from 'preact/hooks';
import { project, updateProject } from '../state/project';
import {
  currentAssessment,
  currentKernel,
  currentLayout,
  currentLed,
  currentPower,
  currentWeather,
  building,
} from '../state/derived';
import { MATERIALS, material, type MaterialId } from '../data/materials';
import { ringsToSvgPath } from '../text-layout/layout';
import { Card } from './components';
import { FixButtons } from './fix-buttons';
import type { Environment } from '../weather/weatherproof';

/**
 * Step 4 — Place & power (TECH-PLAN Phases 5–7, delivered in one wave
 * per the sequencing rule: the outdoors options below are selectable
 * because Phase 6 weatherproof GEOMETRY exists in this same build —
 * drains, gland boss and gasket are cut by the kernel, and WP-01…06
 * verify them before anything can export).
 *
 * Mobile first: picture cards and chips, ≥48px targets, the wiring
 * drawn as a C-plate on the back of the sign.
 */

const ENV_CARDS: Array<{ id: Environment; name: string; sub: string }> = [
  { id: 'indoor', name: 'Indoors', sub: 'Dry room, no weather to fight' },
  { id: 'sheltered', name: 'Sheltered outdoors', sub: 'Under a porch or awning — rain mostly kept off' },
  { id: 'exposed', name: 'Outdoors, open weather', sub: 'Full sun and rain. The sign gets the whole weather kit' },
];

const PSU_CARDS: Array<{
  id: 'inside-largest-letter' | 'external' | 'remote';
  name: string;
  sub: string;
}> = [
  { id: 'inside-largest-letter', name: 'Inside the biggest letter', sub: 'Hidden in the sign itself' },
  { id: 'external', name: 'Behind the sign', sub: 'Tucked out of sight by the wall' },
  { id: 'remote', name: 'Indoors, away from the sign', sub: 'Only the low-voltage cable runs out' },
];

export function StepPlace() {
  const p = project.value;
  const power = currentPower.value;
  const weather = currentWeather.value;
  const kernel = currentKernel.value;
  const led = currentLed.value;
  const layout = currentLayout.value;
  const assessment = currentAssessment.value;
  const [envNote, setEnvNote] = useState<string | null>(null);

  const verdicts = (assessment?.verdicts ?? []).filter((v) => v.step === 4);
  const outdoor = p.environment !== 'indoor';

  const pickEnvironment = (env: Environment) => {
    if (env === 'exposed' && p.material === 'pla') {
      // ASA is forced for open weather (ENG §4.3): PLA is blocked
      // there, so the choice itself makes the switch — said out loud.
      updateProject({ environment: env, material: 'asa' });
      setEnvNote(
        'Material switched to ASA for you — PLA is blocked in open weather (sun softens it). ASA is the outdoor material: UV-stable and heat-tough.',
      );
    } else {
      updateProject({ environment: env });
      setEnvNote(null);
    }
  };

  const glandChar =
    weather?.glandGlyphIndex != null
      ? (layout?.glyphs[weather.glandGlyphIndex]?.char ?? null)
      : null;
  const drainsApplied = kernel?.weather.reduce((s, o) => s + o.drainsApplied, 0) ?? 0;
  const screwsApplied = kernel?.weather.reduce((s, o) => s + o.screwsApplied, 0) ?? 0;
  const gasketApplied = kernel?.weather.some((o) => o.gasketApplied) ?? false;

  return (
    <>
      <Card>
        <h2 class="question">Where will it live?</h2>
        <p class="lede">
          One decision that changes real things: the material, the walls, and — outdoors — drain
          holes, a cable gland and a face gasket get built into the shapes themselves.
        </p>
        <div class="mode-grid">
          {ENV_CARDS.map((c) => (
            <button
              key={c.id}
              type="button"
              class="mode-card"
              aria-pressed={p.environment === c.id}
              onClick={() => pickEnvironment(c.id)}
            >
              <span class="mode-name">{c.name}</span>
              <span class="mode-sub">{c.sub}</span>
            </button>
          ))}
        </div>
        {envNote && (
          <div class="heads-up" style={{ marginTop: 12 }}>
            {envNote}
          </div>
        )}
        <p class="try-label" style={{ marginTop: 16 }}>
          Printed in
        </p>
        <div class="mode-grid">
          {(Object.keys(MATERIALS) as MaterialId[]).map((id) => {
            const m = MATERIALS[id];
            const v = m.environment[p.environment];
            const plaBlocked = p.environment === 'exposed' && id === 'pla';
            return (
              <button
                key={id}
                type="button"
                class="mode-card"
                aria-pressed={p.material === id}
                disabled={plaBlocked}
                onClick={() => updateProject({ material: id })}
              >
                <span class="mode-name">{m.name}</span>
                <span class="mode-sub">
                  {plaBlocked
                    ? 'Blocked in open weather — it softens in sun (from ~52 °C)'
                    : v === 'block'
                      ? 'Blocked here — see the fix below'
                      : v === 'warn'
                        ? 'Works, but slowly yellows in UV'
                        : m.environmentNote}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {outdoor && weather && (
        <Card>
          <h2 class="question" style={{ fontSize: 22 }}>
            What the weather kit changed
          </h2>
          <p class="lede">
            Drawn as a section through one letter. These are shapes in your print files, not
            advice — the checks below verify every one of them.
          </p>
          <WeatherSectionPlate depthMm={p.depthMm} drainDia={weather.profile.drainDiaMm} />
          <ul class="num-list" style={{ marginTop: 12 }}>
            <li>
              <b>{weather.totalDrains} weep holes</b> (Ø{weather.profile.drainDiaMm} mm) at the
              letters' true low points — rain that gets in, gets out. Drainage, not sealing.
              {kernel && drainsApplied !== weather.totalDrains
                ? ` (${drainsApplied} confirmed in the shapes so far.)`
                : ''}
            </li>
            <li>
              <b>Cable gland boss</b> on letter {glandChar ?? '—'} — the power cable enters from
              below through an M12 / PG7 gland, with a drip loop in the build steps.
            </li>
            <li>
              <b>Face gasket</b> — a TPU cord in a groove around every rim
              {gasketApplied ? ', already cut into the shells' : ''}, faces screwed down with{' '}
              {screwsApplied} rim screws so the cord actually seals.
            </li>
            <li>
              <b>Walls {weather.wallMm.toFixed(1)} mm</b> and{' '}
              {weather.profile.seamSeal === 'full' ? 'every seam sealed from inside' : 'rear seams sealed'}
              {' '}— water wicks along thin layer lines, so outdoor walls have a floor.
            </li>
          </ul>
          <div class="heads-up">
            Built for outdoor weather is a design intent, done properly — a home-printed sign
            carries no certified IP rating, and the app won't claim one.
          </div>
        </Card>
      )}

      {p.lightingMode !== 'none' && (
        <Card>
          <h2 class="question" style={{ fontSize: 22 }}>
            Where does the power go?
          </h2>
          <p class="lede">
            The supply ({power ? `${power.psu.watts} W, ${power.voltage} V` : '…'}) feeds every
            letter on its own fused branch — parallel, never in series, so one letter can never
            take the rest down.
          </p>
          <div class="mode-grid">
            {PSU_CARDS.map((c) => {
              const isInside = c.id === 'inside-largest-letter';
              const fit = power?.psuHost;
              const blockedOutdoor = outdoor && isInside;
              return (
                <button
                  key={c.id}
                  type="button"
                  class="mode-card"
                  aria-pressed={p.psuLocation === c.id}
                  disabled={blockedOutdoor}
                  onClick={() => updateProject({ psuLocation: c.id })}
                >
                  <span class="mode-name">{c.name}</span>
                  <span class="mode-sub">
                    {blockedOutdoor
                      ? 'Not outdoors — a letter is not a sealed electrical box. The outdoor supply is an IP67 brick.'
                      : isInside && fit
                        ? fit.fits
                          ? `Fits inside letter ${fit.hostChar} with room to spare${fit.shadowPct > 25 ? ` — but it would dim ${Math.round(fit.shadowPct)}% of that letter` : ''}`
                          : `Doesn't fit letter ${fit.hostChar} — the brick is ${led ? `${led.psu.dims.join(' × ')} mm` : 'too big'}`
                        : c.id === 'external' && outdoor
                          ? 'An IP67 weatherproof brick outdoors (it\'s on the buy list)'
                          : c.sub}
                  </span>
                </button>
              );
            })}
          </div>
          <p class="try-label" style={{ marginTop: 16 }}>
            The cable leaves the sign from letter
          </p>
          <div class="chip-row">
            {(layout?.glyphs ?? []).map((g, i) => (
              <button
                key={i}
                type="button"
                class="chip"
                aria-pressed={p.cableExit.letterIndex === i}
                onClick={() => updateProject({ cableExit: { ...p.cableExit, letterIndex: i } })}
              >
                {g.char}
              </button>
            ))}
          </div>
        </Card>
      )}

      {p.lightingMode !== 'none' && power && layout && led && (
        <Card>
          <h2 class="question" style={{ fontSize: 22 }}>
            The wiring, drawn
          </h2>
          <p class="lede">
            The back of your sign, as the drafter plans it: one fused branch per letter, extra
            feed points where the strip would otherwise run hungry.
          </p>
          <WiringPlate />
          <ul class="num-list" style={{ marginTop: 12 }}>
            {power.branches.map((b) => (
              <li key={b.glyphIndex}>
                <b>Letter {b.char}</b> — {b.stripMm} mm of light · fuse {b.fuseA} A · wire{' '}
                {b.gauge.awg} AWG ({(b.wireMm / 1000).toFixed(1)} m) · drop {b.dropPct.toFixed(1)}%
                {b.injectionPoints > 0 ? ` · +${b.injectionPoints} extra feed` : ''}
              </li>
            ))}
          </ul>
          <p class="lede" style={{ marginTop: 8 }}>
            The full buy list (supply, fuses, wire, gland, sealant) is in the print kit at Step 6.
          </p>
        </Card>
      )}

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          Place & power checks
        </h2>
        {building.value && verdicts.length === 0 ? (
          <p class="lede">Drafter is checking the power and the weather kit…</p>
        ) : (
          <>
            {verdicts.length === 0 && (
              <div class="check-row ready">
                <p>✓ Nothing to check here — no lights, no weather.</p>
              </div>
            )}
            {verdicts.map((v) => (
              <div key={v.id + v.message} class={`check-row ${v.level}`}>
                <p>{v.level === 'error' ? '✕ ' : ''}{v.message}</p>
                {v.level !== 'ready' && <FixButtons verdict={v} />}
              </div>
            ))}
          </>
        )}
        <p class="lede" style={{ marginTop: 6 }}>
          {material(p.material).name} · {p.environment} · {p.voltage} V — every red check blocks
          the download at Step 6 until it's fixed.
        </p>
      </Card>
    </>
  );
}

/* ---------------- FIG. 4 — weather section (schematic) ---------------- */

function WeatherSectionPlate(props: { depthMm: number; drainDia: number }) {
  const D = Math.min(90, Math.max(40, props.depthMm));
  const W = 340;
  const x0 = 110;
  const x1 = 230;
  const faceY = 34;
  const baseY = faceY + D; // bottom of the letter (SVG y down)
  const H = baseY + 66;
  const bossCx = x1 - 47;
  return (
    <div class="plate">
      <div class="plate-head">
        <span>FIG. 4 — SECTION · WEATHER</span>
        <span>SCHEMATIC</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Section through a letter showing the drain hole, gland boss and gasket">
        {/* gasket callout, above the face */}
        <text x={x0 + 4} y={16} font-family="var(--font-mono)" font-size={10} fill="#FFD98A">
          GASKET CORD + RIM SCREWS
        </text>
        <line x1={x0 + 4} y1={20} x2={x0 + 3.5} y2={faceY + 6} stroke="#FFD98A" stroke-width={0.8} />
        {/* shell walls + face + base */}
        <rect x={x0} y={faceY} width={x1 - x0} height={6} fill="#EAF4FF" />
        <rect x={x0} y={faceY} width={7} height={D} fill="#3FD6FF" opacity={0.75} />
        <rect x={x1 - 7} y={faceY} width={7} height={D} fill="#3FD6FF" opacity={0.75} />
        <rect x={x0} y={baseY - 6} width={x1 - x0} height={6} fill="#EAF4FF" />
        {/* gasket dots at the rim */}
        <circle cx={x0 + 3.5} cy={faceY + 10} r={3} fill="#FFD98A" />
        <circle cx={x1 - 3.5} cy={faceY + 10} r={3} fill="#FFD98A" />
        {/* drain: gap in the base at the low point + arrow */}
        <rect x={x0 + 30} y={baseY - 6} width={7} height={6} fill="#0E2A47" />
        <line x1={x0 + 33.5} y1={baseY + 2} x2={x0 + 33.5} y2={baseY + 14} stroke="#3FD6FF" stroke-width={1.4} />
        <polygon points={`${x0 + 33.5},${baseY + 19} ${x0 + 29.5},${baseY + 12} ${x0 + 37.5},${baseY + 12}`} fill="#3FD6FF" />
        {/* gland boss under the base */}
        <rect x={bossCx - 11} y={baseY} width={22} height={12} fill="#12395E" stroke="#FF6B57" stroke-width={1.2} />
        <rect x={bossCx - 4} y={baseY} width={8} height={20} fill="none" stroke="#FF6B57" stroke-width={1} />
        {/* callouts, staggered so they never collide */}
        <text x={x0 + 33.5} y={baseY + 34} text-anchor="middle" font-family="var(--font-mono)" font-size={10} fill="#3FD6FF">
          WEEP Ø{props.drainDia} — TRUE LOW POINT
        </text>
        <text x={bossCx} y={baseY + 52} text-anchor="middle" font-family="var(--font-mono)" font-size={10} fill="#FF6B57">
          GLAND BOSS M12 — ENTRY FROM BELOW
        </text>
      </svg>
      <p class="plate-note">
        <b>Drafter's note:</b> drainage, not sealing — water that gets in must have a way out, or
        it stays forever.
      </p>
    </div>
  );
}

/* ---------------- FIG. 5 — wiring plate (from live signals) ---------------- */

function WiringPlate() {
  const layout = currentLayout.value;
  const led = currentLed.value;
  const power = currentPower.value;
  const weather = currentWeather.value;
  if (!layout || !led || !power) return null;
  const W = Math.max(1, layout.widthMm);
  const H = Math.max(1, layout.heightMm);
  const psuSx = power.psuPos.x;
  const psuSy = H - power.psuPos.y;
  const x0 = Math.min(-14, psuSx - 60);
  const x1 = Math.max(W + 14, psuSx + 60);
  const y0 = Math.min(-14, psuSy - 30);
  const y1 = Math.max(H + 14, psuSy + 30);
  const fs = Math.max(7, H * 0.055);
  return (
    <div class="plate">
      <div class="plate-head">
        <span>FIG. 5 — WIRING · BACK OF SIGN</span>
        <span>Units: MM</span>
      </div>
      <svg
        viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`}
        role="img"
        aria-label="Wiring diagram: the supply and one fused branch per letter"
      >
        <path
          d={ringsToSvgPath(layout.rings, H)}
          fill="rgba(234,244,255,0.10)"
          fill-rule="evenodd"
          stroke="#EAF4FF"
          stroke-width={Math.max(0.8, H * 0.004)}
        />
        {power.branches.map((b) => {
          const hole = led.glyphs[b.glyphIndex]?.wireHole;
          if (!hole) return null;
          const hx = hole.x;
          const hy = H - hole.y;
          const isGland = weather?.glandGlyphIndex === b.glyphIndex;
          return (
            <g key={b.glyphIndex}>
              <line x1={psuSx} y1={psuSy} x2={hx} y2={hy} stroke="#FFD98A" stroke-width={Math.max(0.7, H * 0.003)} />
              <circle
                cx={hx}
                cy={hy}
                r={Math.max(2.4, H * 0.016)}
                fill="none"
                stroke={isGland ? '#FF6B57' : '#3FD6FF'}
                stroke-width={Math.max(0.8, H * 0.004)}
              />
              <text x={(psuSx + hx) / 2 + 3} y={(psuSy + hy) / 2 - 2} font-family="var(--font-mono)" font-size={fs * 0.8} fill="#FFD98A">
                {b.fuseA}A
              </text>
              {b.injectionPoints > 0 && (
                <text x={hx + 6} y={hy - 5} font-family="var(--font-mono)" font-size={fs * 0.75} fill="#FF6B57">
                  +{b.injectionPoints} FEED
                </text>
              )}
              {isGland && (
                <text x={hx + 6} y={hy + fs} font-family="var(--font-mono)" font-size={fs * 0.75} fill="#FF6B57">
                  GLAND M12
                </text>
              )}
            </g>
          );
        })}
        <rect x={psuSx - 26} y={psuSy - 11} width={52} height={22} fill="#12395E" stroke="#FFD98A" stroke-width={1.2} />
        <text x={psuSx} y={psuSy + fs * 0.35} text-anchor="middle" font-family="var(--font-mono)" font-size={fs * 0.85} fill="#FFD98A">
          PSU {power.psu.watts}W
        </text>
      </svg>
      <p class="plate-note">
        <b>Drafter's note:</b> branches in parallel, each fused at the supply — the amber numbers
        are the fuse sizes. Worst drop {power.worstDropPct.toFixed(1)}% (aim ≤ 3%).
      </p>
    </div>
  );
}
