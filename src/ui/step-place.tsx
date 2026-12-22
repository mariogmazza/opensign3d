import { useState } from 'preact/hooks';
import { project, updateProject } from '../state/project';
import {
  currentAssessment,
  currentDisplay,
  currentKernel,
  currentLayout,
  currentLed,
  currentPower,
  currentWeather,
  building,
} from '../state/derived';
import { MATERIALS, material, type MaterialId } from '../data/materials';
import { Card } from './components';
import { FinishStrip } from './minis';
import { SceneLazy } from './scene-lazy';
import type { SceneSpec } from '../viewport/Scene3D';
import { weatherScene, wiringScene } from '../viewport/scene-data';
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

  /* Wave 7: friendly 3D replaces the FIG. 4 / FIG. 5 plates. */
  const displayReady = !!currentDisplay.value && !building.value;
  const weatherSpec: SceneSpec | null =
    displayReady && weather && led
      ? {
          key: `weather-${p.environment}-${p.depthMm}-${weather.totalDrains}-${weather.glandGlyphIndex}-${p.colors.face}-${p.colors.shell}-${layout?.widthMm ?? 0}`,
          glyphs: 'all',
          view: 'front',
          flipBack: true,
          weather: weatherScene(weather, led.glyphs),
          depthMm: p.depthMm,
        }
      : null;
  const wiring = displayReady && power && led
    ? wiringScene(power, led.glyphs, weather?.glandGlyphIndex ?? null, p.depthMm, p.psuLocation)
    : null;
  const wiringSpec: SceneSpec | null = wiring
    ? {
        key: `wiring-${p.psuLocation}-${p.depthMm}-${power?.psu.watts ?? 0}-${weather?.glandGlyphIndex ?? ''}-${p.colors.face}-${p.colors.shell}-${layout?.widthMm ?? 0}`,
        glyphs: 'all',
        view: 'front',
        flipBack: true,
        wiring,
        depthMm: p.depthMm,
      }
    : null;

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
                <span class="finish-line">
                  <FinishStrip materialId={id} />
                </span>
                <span class="mode-sub">
                  {m.finish.label} finish ·{' '}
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
            See it from behind and below — the teal dots are the weep holes, the orange piece is
            where the cable enters. These are shapes in your print files, not advice — the
            checks below verify every one of them.
          </p>
          <SceneLazy
            spec={weatherSpec}
            label="The back of your sign from below: weep holes and the cable gland"
            legend={[
              `Teal dots = ${weather.totalDrains} weep holes at the low points`,
              'Orange = cable gland, entry from below',
            ]}
          />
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
            The wiring, from behind
          </h2>
          <p class="lede">
            The back of your sign in 3D: one fused wire per letter from the supply, extra feed
            points where the strip would otherwise run hungry. Drag to spin it.
          </p>
          <SceneLazy
            spec={wiringSpec}
            label="The back of your sign: the power supply and one wire to each letter"
            legend={[
              'Power supply',
              wiring?.commonFuseA
                ? `One wire to each letter — each with its own fuse (${wiring.commonFuseA} A)`
                : 'One wire to each letter — each with its own fuse',
              ...(weather?.glandGlyphIndex != null
                ? ['Orange wire = the letter the cable leaves the sign from']
                : []),
            ]}
          />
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
          <p class="lede">Checking the power and the weather kit…</p>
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
