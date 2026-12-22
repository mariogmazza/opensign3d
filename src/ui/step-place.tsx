import { useEffect, useRef, useState } from 'preact/hooks';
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
import { EnvMini, FinishStrip, PsuMini } from './minis';
import { SceneLazy } from './scene-lazy';
import type { SceneSpec } from '../viewport/Scene3D';
import {
  contextScene,
  exitMarker,
  psuSceneFocus,
  weatherScene,
  wiringScene,
} from '../viewport/scene-data';
import { reducedMotion, stageContext, stageFocus, stageView } from '../state/preview';
import { ringsToSvgPath } from '../text-layout/layout';
import { planPower } from '../led/power';
import { ledProduct } from '../led/products';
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


/** §4.1 Type C rain overlay: one 2D canvas over the env stage.
 *  ~60 streaks falling ~1,200px/s, 30fps cap via timestamp gate,
 *  pauses when hidden/offscreen, pointer-events:none so orbit works
 *  through it. Reduced motion → one static frame at 40% opacity. */
function RainOverlay(props: { zone: 'gutters' | 'full'; slantDeg: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = (canvas.width = canvas.clientWidth || 320);
    const H = (canvas.height = canvas.clientHeight || 240);
    interface Streak { x: number; y: number; len: number; speed: number }
    const inZone = () =>
      props.zone === 'full' ? Math.random() * W : Math.random() < 0.5 ? Math.random() * W * 0.18 : W * 0.82 + Math.random() * W * 0.18;
    const streaks: Streak[] = Array.from({ length: 60 }, () => ({
      x: inZone(),
      y: Math.random() * H,
      len: 10 + Math.random() * 6,
      speed: 1200 * (0.85 + Math.random() * 0.3),
    }));
    const slant = Math.tan((props.slantDeg * Math.PI) / 180);
    const draw = (alpha: number) => {
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(120,170,220,${alpha})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const st of streaks) {
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x + st.len * slant, st.y + st.len);
      }
      ctx.stroke();
    };
    if (reducedMotion) {
      draw(0.4);
      return;
    }
    let raf = 0;
    let last = 0;
    let prev = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) { prev = t; return; }
      const dt = Math.min(0.05, (t - prev) / 1000);
      prev = t;
      for (const st of streaks) {
        st.y += st.speed * dt;
        st.x += st.speed * dt * slant;
        if (st.y > H + 20) { st.y = -20; st.x = inZone(); }
      }
      if (t - last >= 33) { // 30fps cap
        last = t;
        draw(0.85);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [props.zone, props.slantDeg]);
  return (
    <canvas
      ref={ref}
      class="rain-canvas"
      data-anim={reducedMotion ? 'static' : 'live'}
      aria-hidden="true"
    />
  );
}

export function StepPlace() {
  const p = project.value;
  const power = currentPower.value;
  const weather = currentWeather.value;
  const kernel = currentKernel.value;
  const led = currentLed.value;
  const layout = currentLayout.value;
  const assessment = currentAssessment.value;
  const [envNote, setEnvNote] = useState<string | null>(null);
  const [weatherPulseSeq, setWeatherPulseSeq] = useState(0);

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
          weatherPulseSeq,
          depthMm: p.depthMm,
        }
      : null;
  /* Wave 8C §4.1: the environment context scene — sign meshes
   *  unchanged, the storytelling layer (wall/roof/light) around them. */
  const ctxScene = contextScene(p.environment);
  const envSpec: SceneSpec | null = displayReady
    ? {
        key: `env-${p.environment}-${p.depthMm}-${p.colors.face}-${p.colors.shell}-${layout?.widthMm ?? 0}`,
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
        key: `wiring-${p.psuLocation}-${p.depthMm}-${power?.psu.watts ?? 0}-${weather?.glandGlyphIndex ?? ''}-${p.colors.face}-${p.colors.shell}-${layout?.widthMm ?? 0}-f${focus.kind}${exitFocus ?? ''}${psuDoesntFit ? '-nofit' : ''}`,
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
          ? `The cable leaves through the M12 gland on letter ${layout.glyphs[exitFocus]!.char} — it enters from below, so rain can't follow it in`
          : `The cable leaves through letter ${layout.glyphs[exitFocus]!.char}`
      : null;
  /* Per-location PSU positions for the card minis — planPower is a
   *  pure function of the same LED layout, run per location. */
  const miniPlans =
    led && layout
      ? (() => {
          const bounds = {
            minX: Math.min(...layout.glyphs.map((g) => g.minX)),
            minY: Math.min(...layout.glyphs.map((g) => g.minY)),
            widthMm: layout.widthMm,
            heightMm: layout.heightMm,
          };
          const holes = led.glyphs.map((g) => g.wireHole);
          const product = ledProduct(p.ledProductId);
          return PSU_CARDS.map((c) => ({
            id: c.id,
            plan: planPower({
              product,
              led,
              holes,
              bounds,
              psuLocation: c.id,
              depthMm: p.depthMm,
            }),
          }));
        })()
      : [];

  const pickEnvironment = (env: Environment) => {
    stageContext.value = env === 'indoor' ? 'indoor' : env;
    if (env !== 'indoor') setWeatherPulseSeq((n) => n + 1);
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
              <EnvMini env={c.id} />
              <span class="mode-sub">{c.sub}</span>
            </button>
          ))}
        </div>
        {envNote && (
          <div class="heads-up" style={{ marginTop: 12 }}>
            {envNote}
          </div>
        )}
        <div class={`env-stage ${p.environment === 'exposed' ? 'storm' : ''}`} style={{ marginTop: 14 }}>
          <SceneLazy
            spec={envSpec}
            label="Your sign in the place it will live"
            legend={['Your sign, unchanged — only the place around it changes']}
          />
          {ctxScene.rainZone !== 'none' && (
            <RainOverlay zone={ctxScene.rainZone} slantDeg={ctxScene.rainSlantDeg} />
          )}
        </div>
        <span class="honesty-chip preview" style={{ marginTop: 10 }}>Preview — how it should look</span>
        <p class="scene-note env-caption">{ctxScene.caption}</p>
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
                  onClick={() => {
                    updateProject({ psuLocation: c.id });
                    stageFocus.value = { kind: 'psu' };
                  }}
                >
                  <span class="mode-name">{c.name}</span>
                  {layout && led && (
                    <PsuMini
                      ringsPath={ringsToSvgPath(layout.rings, layout.heightMm)}
                      heightMm={layout.heightMm}
                      widthMm={layout.widthMm}
                      psuPos={miniPlans.find((m) => m.id === c.id)?.plan.psuPos ?? { x: 0, y: 0 }}
                      dims={led.psu.dims}
                      holes={led.glyphs.map((g) => g.wireHole)}
                      disabled={blockedOutdoor}
                    />
                  )}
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
