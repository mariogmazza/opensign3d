import { useEffect, useState } from 'preact/hooks';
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
import { SettingDetails, SettingIcon } from './studio-settings';
import { SceneLazy } from './scene-lazy';
import type { SceneSpec } from '../viewport/Scene3D';
import {
  contextScene,
  exitMarker,
  psuSceneFocus,
  weatherScene,
  wiringScene,
} from '../viewport/scene-data';
import { stageContext, stageFocus, stageView } from '../state/preview';

import { FixButtons } from './fix-buttons';
import type { Environment } from '../weather/weatherproof';

const ENV_CARDS: Array<{ id: Environment; name: string; sub: string }> = [
  { id: 'indoor', name: 'Indoors', sub: 'Dry interior' },
  { id: 'sheltered', name: 'Sheltered outdoors', sub: 'Under a porch or awning' },
  { id: 'exposed', name: 'Outdoors, open weather', sub: 'Direct sun and rain' },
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
  // Wave 8C minis + rain overlay ride their own lazy chunk (bundle cap).
  const [m8, setM8] = useState<typeof import('./minis8c') | null>(null);
  useEffect(() => {
    let live = true;
    void import('./minis8c').then((m) => { if (live) setM8(m); });
    return () => { live = false; };
  }, []);
  const [weatherPulseSeq, setWeatherPulseSeq] = useState(0);

  const verdicts = (assessment?.verdicts ?? []).filter((v) => v.step === 4);
  const outdoor = p.environment !== 'indoor';

  /* Wave 7: friendly 3D replaces the FIG. 4 / FIG. 5 plates. */
  const displayReady = !!currentDisplay.value && !building.value;
  const weatherSpec: SceneSpec | null =
    displayReady && weather && led
      ? {
          key: `weather-${p.material}-${p.environment}-${p.depthMm}-${weather.totalDrains}-${weather.glandGlyphIndex}-${p.colors.face}-${p.colors.shell}-${layout?.widthMm ?? 0}`,
          glyphs: 'all',
          view: 'front',
          flipBack: true,
          weather: weatherScene(weather, led.glyphs),
          weatherPulseSeq,
          depthMm: p.depthMm,
        }
      : null;
  /* Wave 8C §4.1: the environment context scene — sign meshes
   *  unchanged, the storytelling layer (wall/roof/light) around them. */
  const ctxScene = contextScene(p.environment);
  const envSpec: SceneSpec | null = displayReady
    ? {
        key: `env-${p.material}-${p.environment}-${p.depthMm}-${p.colors.face}-${p.colors.shell}-${layout?.widthMm ?? 0}`,
        glyphs: 'all',
        view: 'front',
        contextScene: ctxScene,
        depthMm: p.depthMm,
      }
    : null;
  /* Wave 8C §4.2/§4.3: PSU + cable-exit selections steer this same
   *  wiring stage (focus = material/camera writes only). When a
   *  focus is active the stage uses the un-flipped back preset so
   *  sign-space targets (psuPos, wire holes) frame exactly. */
  const focus = stageFocus.value;
  const psuFocus = focus.kind === 'psu';
  const exitFocus = focus.kind === 'glyph' ? focus.glyphIndex : null;
  let wiring = displayReady && power && led
    ? wiringScene(power, led.glyphs, weather?.glandGlyphIndex ?? null, p.depthMm, p.psuLocation)
    : null;
  const hostGlyph =
    power?.psuHost && layout ? layout.glyphs[power.psuHost.hostGlyphIndex] : undefined;
  const psuDoesntFit = psuFocus && p.psuLocation === 'inside-largest-letter' && power?.psuHost && !power.psuHost.fits;
  if (wiring && psuDoesntFit && hostGlyph && power?.psuHost) {
    // §4.2: a brick that doesn't fit is NEVER drawn inside — coral
    // outline beside the host letter instead.
    const bw = wiring.psu.dims[0];
    wiring = {
      ...wiring,
      psu: {
        ...wiring.psu,
        centre: {
          x: hostGlyph.minX + hostGlyph.widthMm + bw / 2 + 24,
          y: hostGlyph.minY + hostGlyph.heightMm / 2,
          z: p.depthMm / 2,
        },
      },
    };
  }
  const psuPlan =
    psuFocus && power && layout ? psuSceneFocus(p.psuLocation, power, layout.glyphs) : null;
  const exitMark =
    exitFocus != null && led && layout?.glyphs[exitFocus]
      ? exitMarker(led.glyphs[exitFocus]!, layout.glyphs[exitFocus]!)
      : null;
  const glyphOpacity: Record<number, number> | null =
    exitFocus != null && layout
      ? Object.fromEntries(layout.glyphs.map((g, i) => [i, i === exitFocus ? 1 : 0.35]))
      : null;
  const wiringSpec: SceneSpec | null = wiring
    ? {
        key: `wiring-${p.material}-${p.psuLocation}-${p.depthMm}-${power?.psu.watts ?? 0}-${power?.psuPos.x ?? ''},${power?.psuPos.y ?? ''}-${weather?.glandGlyphIndex ?? ''}-${p.colors.face}-${p.colors.shell}-${layout?.widthMm ?? 0}-f${focus.kind}${exitFocus ?? ''}${psuDoesntFit ? '-nofit' : ''}`,
        glyphs: 'all',
        view: psuFocus || exitFocus != null ? (psuPlan?.view ?? 'back') : 'front',
        flipBack: !(psuFocus || exitFocus != null),
        wiring,
        depthMm: p.depthMm,
        frameBox:
          psuPlan && psuPlan.radius != null
            ? { cx: psuPlan.target.x, cy: psuPlan.target.y, radius: psuPlan.radius }
            : exitMark
              ? { cx: exitMark.pos.x, cy: exitMark.pos.y, radius: 130 }
              : null,
        glyphOpacity,
        faceOpacityMap:
          psuFocus && p.psuLocation === 'inside-largest-letter' && power?.psuHost?.fits
            ? { [power.psuHost.hostGlyphIndex]: 0.35 }
            : null,
        psuPlatform: psuFocus && p.psuLocation === 'remote',
        psuOutline: !!psuDoesntFit,
        exitMarker: exitMark && layout?.glyphs[exitFocus!]
          ? { ...exitMark, char: layout.glyphs[exitFocus!]!.char }
          : null,
        weather: exitFocus != null && weather && led ? weatherScene(weather, led.glyphs) : null,
      }
    : null;
  const psuCaption: string | null =
    psuFocus && power && power.psuHost
      ? p.psuLocation === 'inside-largest-letter'
        ? !power.psuHost.fits
          ? `The ${power.psu.watts} W brick is ${led ? led.psu.dims.join(' × ') : ''} mm — it doesn't fit inside letter ${power.psuHost.hostChar}`
          : `It fits inside letter ${power.psuHost.hostChar}${
              power.psuHost.shadowPct > 25
                ? ` — but it would shade about ${Math.round(power.psuHost.shadowPct)}% of that letter's glow`
                : ''
            }`
        : p.psuLocation === 'remote'
          ? `Only the low-voltage cable runs out — about ${(power.totalWireMm / 1000).toFixed(1)} m of wire in the whole plan`
          : 'The supply sits behind the sign, below its centre — every letter keeps its own fused wire.'
      : null;
  const exitCaption: string | null =
    exitFocus != null && layout?.glyphs[exitFocus]
      ? !exitMark?.hasHole
        ? `No room for a cable hole in letter ${layout.glyphs[exitFocus]!.char} — pick another letter`
        : outdoor
          ? `The cable leaves through the PG7 gland on letter ${layout.glyphs[exitFocus]!.char} — it enters from below, so rain can't follow it in`
          : `The cable leaves through letter ${layout.glyphs[exitFocus]!.char}`
      : null;
  const pickEnvironment = (env: Environment) => {
    stageContext.value = env === 'indoor' ? 'indoor' : env;
    if (env !== 'indoor') setWeatherPulseSeq((n) => n + 1);
    if (env === 'exposed' && p.material === 'pla') {
      // ASA is forced for open weather (ENG §4.3): PLA is blocked
      // there, so the choice itself makes the switch — said out loud.
      updateProject({ environment: env, material: 'asa' });
      setEnvNote(
        'Switched to UV-resistant ASA for open weather.',
      );
    } else {
      updateProject({ environment: env,material:env==='indoor'?'petg':'asa' });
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
    <div class="studio-settings">
      <section class="setting-section" aria-labelledby="environment-label">
        <h2 class="setting-label" id="environment-label">Environment</h2>
        <div class="setting-options">
          {ENV_CARDS.map((c) => (
            <button
              key={c.id}
              type="button"
              class="setting-option"
              aria-pressed={p.environment === c.id}
              onClick={() => pickEnvironment(c.id)}
            >
              <SettingIcon name={c.id} />
              <span><strong>{c.name}</strong><small>{c.sub}</small></span>
              {p.environment === c.id && <span class="setting-selected" aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
        {envNote && (
          <div class="heads-up" style={{ marginTop: 12 }}>
            {envNote}
          </div>
        )}
      </section>

      <section class="setting-section" aria-labelledby="material-label">
        <h2 class="setting-label" id="material-label">Print material</h2>
        <div class="setting-options">
          {(Object.keys(MATERIALS) as MaterialId[]).map((id) => {
            const m = MATERIALS[id];
            const v = m.environment[p.environment];
            const plaBlocked = p.environment === 'exposed' && id === 'pla';
            return (
              <button
                key={id}
                type="button"
                class="setting-option"
                aria-pressed={p.material === id}
                disabled={plaBlocked}
                onClick={() => updateProject({ material: id })}
              >
                <span>
                  <strong>{m.name}{id === (outdoor ? 'asa' : 'petg') ? ' · Recommended' : ''}</strong>
                  <small>{m.finish.label} finish ·{' '}
                  {plaBlocked
                    ? 'Softens in direct sun'
                    : v === 'block'
                      ? 'Unavailable in this environment'
                      : v === 'warn'
                        ? 'Works, but slowly yellows in UV'
                        : m.environmentNote}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {p.lightingMode !== 'none' && (
        <section class="setting-section" aria-labelledby="power-location-label">
          <h2 class="setting-label" id="power-location-label">Power supply location</h2>
          <div class="setting-options">
            {PSU_CARDS.map((c) => {
              const isInside = c.id === 'inside-largest-letter';
              const fit = power?.psuHost;
              const blockedOutdoor = outdoor && isInside;
              return (
                <button
                  key={c.id}
                  type="button"
                  class="setting-option"
                  aria-pressed={p.psuLocation === c.id}
                  disabled={blockedOutdoor}
                  onClick={() => {
                    updateProject({ psuLocation: c.id });
                    stageFocus.value = { kind: 'psu' };
                  }}
                >
                  <span>
                    <strong>{c.name}</strong>
                    <small>
                    {blockedOutdoor
                      ? 'Unavailable outdoors'
                      : isInside && fit
                        ? fit.fits
                          ? `Fits inside letter ${fit.hostChar} with room to spare${fit.shadowPct > 25 ? ` — but it would dim ${Math.round(fit.shadowPct)}% of that letter` : ''}`
                          : `Doesn't fit letter ${fit.hostChar} — the brick is ${led ? `${led.psu.dims.join(' × ')} mm` : 'too big'}`
                        : c.id === 'external' && outdoor
                          ? 'IP67 weatherproof supply'
                          : c.sub}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
          <p class="try-label" style={{ marginTop: 16 }}>
            Cable exit letter
          </p>
          <div class="chip-row">
            {(layout?.glyphs ?? []).map((g, i) => (
              <button
                key={i}
                type="button"
                class="chip"
                aria-pressed={p.cableExit.letterIndex === i}
                onClick={() => {
                  updateProject({ cableExit: { ...p.cableExit, letterIndex: i } });
                  stageFocus.value = { kind: 'glyph', glyphIndex: i };
                  stageView.value = 'back';
                }}
              >
                {g.char}
              </button>
            ))}
          </div>
        </section>
      )}

      <section class="setting-section" aria-labelledby="installation-checks">
        <h2 class="setting-label" id="installation-checks">Installation checks</h2>
        {building.value && verdicts.length === 0 ? (
          <p class="lede">Checking the power and the weather kit…</p>
        ) : (
          <>
            {verdicts.length === 0 && (
              <div class="check-row ready">
                <p>✓ No lighting or weather checks required.</p>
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
          {material(p.material).name} · {p.environment} · {p.voltage} V · Resolve errors before downloading the print kit.
        </p>
      </section>
      <SettingDetails title="Site preview">
        <div class={`env-stage ${p.environment === 'exposed' ? 'storm' : ''}`} style={{ marginTop: 14 }}>
          <SceneLazy
            spec={envSpec}
            label="Your sign in the place it will live"
            legend={['Installation context preview']}
          />
          {ctxScene.rainZone !== 'none' && m8 && (
            <m8.RainOverlay zone={ctxScene.rainZone} slantDeg={ctxScene.rainSlantDeg} />
          )}
        </div>
        <p class="scene-note env-caption">{ctxScene.caption}</p>
      </SettingDetails>

      {outdoor && weather && (
        <SettingDetails title="Weatherproofing details">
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
              below through a PG7 gland, with a drip loop in the build steps.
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
        </SettingDetails>
      )}

      {p.lightingMode !== 'none' && power && layout && led && (
        <SettingDetails title="Wiring and branch fuses">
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
          {psuCaption && <p class="scene-note psu-caption">{psuCaption}</p>}
          {exitCaption && <p class="scene-note exit-caption">{exitCaption}</p>}
          {focus.kind !== 'none' && (
            <div class="chip-row" style={{ marginTop: 10 }}>
              <button
                type="button"
                class="chip"
                onClick={() => (stageFocus.value = { kind: 'none' })}
              >
                Show everything
              </button>
            </div>
          )}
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
            The print kit includes the supply, fuses, wire, gland and sealant.
          </p>
        </SettingDetails>
      )}

    </div>
  );
}
