import { PSU_MAX_LOAD_PCT } from '../led/products';
import type { SignProject } from '../state/project';
import type { LedLayoutResult } from '../led/layout';
import type { PowerPlan } from '../led/power';
import type { WeatherResolution } from '../weather/weatherproof';
import { material } from '../data/materials';
import type { PartsBuildResult } from '../kernel/build-parts';

/**
 * checks — Step 4 slice: the power picture (PW) and the weatherproofing
 * gate WP-01…06 (ENG §4.4). Same contract as EL: every verdict names
 * the letter/fact it blames and carries a fix the UI makes a button.
 * Levels: error blocks Next and export; warning needs a look.
 *
 * Wording rule (ENG §4, binding): outdoor copy speaks of design intent
 * — "built for outdoor weather" — never a certified IP rating.
 */
export interface Step4Verdict {
  id: string;
  level: 'ready' | 'warning' | 'error';
  message: string;
  fix?:
    | 'use-asa'
    | 'use-petg'
    | 'psu-outside'
    | 'psu-remote'
    | 'bigger-letters'
    | 'move-exit'
    | 'standoffs'
    | 'use-24v';
}

export function assessStep4(args: {
  project: SignProject;
  led: LedLayoutResult | null;
  power: PowerPlan | null;
  weather: WeatherResolution | null;
  kernel: PartsBuildResult | null;
}): Step4Verdict[] {
  const { project: p, led, power, weather, kernel } = args;
  const out: Step4Verdict[] = [];
  const lit = p.lightingMode !== 'none';

  /* ---------------- power picture (PW) ---------------- */
  if (lit && power) {
    if (power.worstDropPct > 5) {
      out.push({
        id: 'PW-01',
        level: 'error',
        message: `Even with extra feed points, one letter's branch would lose ${power.worstDropPct.toFixed(1)}% of its voltage — its far end would glow dim and warm. A 24 V light run fixes this properly.`,
        fix: p.voltage === 12 ? 'use-24v' : undefined,
      });
    } else if (power.worstDropPct > 3) {
      out.push({
        id: 'PW-01',
        level: 'warning',
        message: `The hungriest branch drops ${power.worstDropPct.toFixed(1)}% of its voltage (we aim for 3% or less). The plan already feeds it extra points — expect a slightly softer far end.`,
      });
    } else if (power.branches.length > 0 && power.psu.loadPct <= PSU_MAX_LOAD_PCT) {
      out.push({
        id: 'PW-01',
        level: 'ready',
        message: `✓ Power check passed — ${power.branches.length} fused branch${power.branches.length > 1 ? 'es' : ''} in parallel, worst voltage drop ${power.worstDropPct.toFixed(1)}%, the ${power.psu.watts} W supply runs at ${Math.round(power.psu.loadPct)}%.`,
      });
    }
    if (power.totalInjectionPoints > 0) {
      out.push({
        id: 'PW-02',
        level: 'ready',
        message: `The light is re-fed at ${power.totalInjectionPoints} extra point${power.totalInjectionPoints > 1 ? 's' : ''} along the way, so no stretch of strip runs hungry (12 V strips get a fresh feed at least every 5 m).`,
      });
    }
  }

  /* ---------------- weatherproofing (WP-01…06) ---------------- */
  const env = p.environment;
  const mat = material(p.material);
  if (env === 'indoor' || !weather) {
    return out;
  }
  const profile = weather.profile;

  // WP-01 — material vs environment (ENG §4.3 matrix). The matrix is
  // lit-aware for PLA under shelter: block for lit letters (their own
  // heat + trapped moisture), warn unlit — the material table's single
  // 'warn' can't express that, so the case is spelled out here.
  const verdict =
    env === 'sheltered' && p.material === 'pla' && lit ? 'block' : mat.environment[env];
  if (verdict === 'block') {
    out.push({
      id: 'WP-01',
      level: 'error',
      message:
        env === 'exposed'
          ? `${mat.name} can't live in open weather — sun and heat soften it (from ~52 °C) and rain finds the layer lines. ASA is built for this.`
          : `${mat.name} can't run lit letters under shelter — its own LED heat plus trapped moisture ages it fast. PETG or ASA handles it.`,
      fix: env === 'exposed' ? 'use-asa' : 'use-petg',
    });
  } else if (env === 'sheltered' && p.material === 'pla' && !lit) {
    out.push({
      id: 'WP-01',
      level: 'warning',
      message: 'Unlit PLA under shelter just survives — but it is on borrowed time in sun pockets. PETG is the safer print.',
      fix: 'use-petg',
    });
  } else if (verdict === 'warn') {
    out.push({
      id: 'WP-01',
      level: 'warning',
      message: `${mat.name} works ${env === 'exposed' ? 'in open weather' : 'under shelter'} but slowly yellows in UV over the years. ASA stays white — your call.`,
      fix: 'use-asa',
    });
  } else {
    out.push({
      id: 'WP-01',
      level: 'ready',
      message: `✓ ${mat.name} is a sound choice for ${env === 'exposed' ? 'open weather' : 'a sheltered spot'}.`,
    });
  }

  // WP-05 — PSU rating/location (checked before geometry: it's a
  // placement decision, not a shape).
  if (p.psuLocation === 'inside-largest-letter') {
    out.push({
      id: 'WP-05',
      level: 'error',
      message: 'The power supply can\'t live inside a letter outdoors — a letter is weather-resistant, not a sealed electrical box, and the supply isn\'t rated for it. Put an IP67 brick outside, or keep the supply indoors (remote) and run only low-voltage cable out.',
      fix: 'psu-outside',
    });
  } else if (p.psuLocation === 'external') {
    out.push({
      id: 'WP-05',
      level: 'ready',
      message: '✓ The outdoor supply is an IP67-rated brick (it\'s on the buy list) — the letters themselves never house mains-side electronics.',
    });
  }

  if (!kernel) {
    out.push({
      id: 'WP-02',
      level: 'warning',
      message: 'Drafter is still cutting the weather kit (drains, gland, gasket)…',
    });
    return out;
  }

  // WP-02 — every letter got its drains at a true low point. The
  // authoritative "want" is the resolved plan's per-glyph count.
  const drainShort: string[] = [];
  weather.drainsPerGlyph.forEach((drains, gi) => {
    const got = kernel.weather[gi]?.drainsApplied ?? 0;
    if (got < drains.length) {
      drainShort.push(led?.glyphs[gi]?.char ?? `#${gi + 1}`);
    }
  });
  if (drainShort.length > 0) {
    out.push({
      id: 'WP-02',
      level: 'error',
      message: `Letter${drainShort.length > 1 ? 's' : ''} ${drainShort.join(', ')} couldn't take a drain hole at a low point — the low spot lands on a seam or the wall is too thin there. Bigger letters give the drafter room.`,
      fix: 'bigger-letters',
    });
  } else if (weather.totalDrains > 0) {
    out.push({
      id: 'WP-02',
      level: 'ready',
      message: `✓ ${weather.totalDrains} weep hole${weather.totalDrains > 1 ? 's' : ''} drilled at the letters' true low points — rain that gets in, gets out. Hang the sign as designed, not rotated, or the low points move.`,
    });
  }

  // WP-03 — gland boss fit at the sign exit.
  if (profile.glandBoss) {
    const gi = weather.glandGlyphIndex;
    const outcome = gi != null ? kernel.weather[gi] : undefined;
    if (!outcome?.glandApplied) {
      out.push({
        id: 'WP-03',
        level: 'error',
        message: `${outcome?.glandReason ?? 'The cable gland boss could not be fitted at the exit.'} Move the cable exit to a chunkier letter, or make the letters bigger.`,
        fix: 'move-exit',
      });
    } else {
      out.push({
        id: 'WP-03',
        level: 'ready',
        message: `✓ The power cable leaves through a printed gland boss (PG7 gland, on the buy list) entering from below, with a drip loop in the build steps — water runs off the cable, not into the sign.`,
      });
    }
  }

  // WP-04 — gasket present AND the face is screwed down (not snap-only).
  if (profile.faceGasket) {
    const bad = weather.screwPointsPerGlyph
      .map((pts, gi) => ({ gi, want: pts.length, got: kernel.weather[gi]?.screwsApplied ?? 0, gasket: kernel.weather[gi]?.gasketApplied ?? false }))
      .filter((r) => !r.gasket || r.got < Math.min(2, r.want));
    if (bad.length > 0) {
      out.push({
        id: 'WP-04',
        level: 'error',
        message: `A weather gasket only seals if the face is screwed down onto it — letter${bad.length > 1 ? 's' : ''} ${bad.map((b) => led?.glyphs[b.gi]?.char ?? `#${b.gi + 1}`).join(', ')} couldn't take enough rim screws. Bigger or bolder letters give the rim room.`,
        fix: 'bigger-letters',
      });
    } else {
      out.push({
        id: 'WP-04',
        level: 'ready',
        message: '✓ Every face sits on a printed gasket cord in a rim groove, screwed down through the rim — that compression is what keeps the weather out.',
      });
    }
  }

  // WP-06 — drains need a standoff gap behind the sign (warn only).
  if (weather.totalDrains > 0 && p.flushMount) {
    out.push({
      id: 'WP-06',
      level: 'warning',
      message: 'Flush mounting blocks the drain holes — they need at least 10 mm of air behind the sign to weep into. Use standoff mounts instead.',
      fix: 'standoffs',
    });
  }

  return out;
}
