import type { SignProject } from '../state/project';
import type { LedLayoutResult } from '../led/layout';
import { ledProduct, PSU_MAX_LOAD_PCT, DROP_TARGET_PCT, DROP_BLOCK_PCT } from '../led/products';

/**
 * checks — Step 3 slice: the electronics fit gate EL-01…07 (ENG §3.6).
 * Every verdict carries the letter it blames and a plain-words fix; the
 * UI turns `fix` ids into buttons. Levels match the wizard's semantics:
 * error blocks, warning needs a look, ready is a pass worth showing.
 */
export interface LedVerdict {
  id: 'EL-01' | 'EL-02' | 'EL-03' | 'EL-04' | 'EL-05' | 'EL-06' | 'EL-07' | 'R7' | 'DROP' | 'JOINTS';
  level: 'ready' | 'warning' | 'error';
  message: string;
  /** Machine-readable fix the UI can offer as a button. */
  fix?: 'narrower-strip' | 'bigger-letters' | 'deeper' | 'denser-strip' | 'auto-psu' | 'psu-outside' | 'neon' | 'match-voltage';
}

/** Clear room a strip needs beyond its own width (research §4.4). */
export const STRIP_CLEARANCE_MM = 2;
/** Neon groove side wall minimum (ENG §3.6 EL-02). */
export const NEON_WALL_MIN_MM = 1.2;

export function assessStep3(p: SignProject, led: LedLayoutResult | null): LedVerdict[] {
  const out: LedVerdict[] = [];
  if (p.lightingMode === 'none') {
    out.push({ id: 'EL-03', level: 'ready', message: 'No lights in this sign — nothing electrical to check.' });
    return out;
  }
  const product = ledProduct(p.ledProductId);

  if (product.id !== p.ledProductId) {
    return [{
      id: 'R7',
      level: 'error',
      message: 'Your saved LED selection is no longer in the catalog. Choose a current product in Step 3 before building or buying hardware.',
    }];
  }

  // R7 — one voltage, locked. The picker enforces this; a hand-edited or
  // old file that disagrees gets stopped here, not at the workbench.
  if (product.voltage !== p.voltage) {
    out.push({
      id: 'R7',
      level: 'error',
      message: `Your light runs on ${product.voltage} V but the sign is set to ${p.voltage} V — mixing voltages kills LEDs. We'll lock the sign to ${product.voltage} V.`,
      fix: 'match-voltage',
    });
  }

  if (!led) {
    out.push({ id: 'EL-03', level: 'warning', message: 'Drafter is still tracing the light path…' });
    return out;
  }

  // EL-01 / EL-02 — the strip (or neon groove) must fit the narrowest
  // clear width of every letter it runs through.
  if (product.kind === 'neon') {
    const grooveW = product.widthMm + 0.4; // groove = tube + 0.4 (ENG §3.1)
    for (const g of led.glyphs) {
      if (g.totalLengthMm <= 0) continue;
      const sideWall = (g.narrowestStrokeMm - grooveW) / 2;
      if (sideWall < NEON_WALL_MIN_MM) {
        out.push({
          id: 'EL-02',
          level: 'error',
          message: `Letter ${g.char}: the neon groove would leave only ${Math.max(0, sideWall).toFixed(1)} mm of wall beside it — it needs ${NEON_WALL_MIN_MM} mm or the groove breaks through. Make the letters bigger or bolder.`,
          fix: 'bigger-letters',
        });
      }
    }
  } else {
    const need = product.widthMm + STRIP_CLEARANCE_MM;
    for (const g of led.glyphs) {
      if (g.totalLengthMm <= 0) continue;
      if (g.minClearWidthMm < need) {
        out.push({
          id: 'EL-01',
          level: 'error',
          message: `Letter ${g.char} is too narrow inside for the ${product.widthMm} mm strip — it needs ${need} mm of clear room and has ${g.minClearWidthMm.toFixed(1)} mm. Fixes: a narrower strip, bigger letters, a bolder style, or the neon look.`,
          fix: 'narrower-strip',
        });
      }
    }
  }

  // EL-03 — every lit letter must actually get a layout.
  for (const g of led.glyphs) {
    if (g.runs.length === 0) {
      out.push({
        id: 'EL-03',
        level: 'error',
        message: `Letter ${g.char}: we couldn't trace a light path through it at all — its strokes are too fine at this size. Make the letters bigger or pick a bolder style.`,
        fix: 'bigger-letters',
      });
    }
  }

  // EL-06 — every lit letter needs a wire hole somewhere.
  for (const g of led.glyphs) {
    if (g.totalLengthMm > 0 && !g.wireHole) {
      out.push({
        id: 'EL-06',
        level: 'error',
        message: `Letter ${g.char} has nowhere to drill the wire hole — it's too thin everywhere. Bigger letters or a bolder style fix it.`,
        fix: 'bigger-letters',
      });
    }
  }

  // EL-07 — diffusion (ENG §3.3): D/P < 1.0 shows dots; it only blocks
  // when the user asked for an even glow.
  const { ratio, verdict } = led.diffusion;
  if (product.kind !== 'neon') {
    if (verdict === 'dots') {
      out.push({
        id: 'EL-07',
        level: p.qualityTarget === 'even' ? 'error' : 'warning',
        message:
          p.qualityTarget === 'even'
            ? `Bright dots will show through the face — the light sits ${led.diffusion.dMm.toFixed(0)} mm from the face but the LEDs are ${led.diffusion.pMm.toFixed(0)} mm apart, and you asked for an even glow. Make the letters deeper or pick a denser strip.`
            : `Bright dots will show through the face (light ${led.diffusion.dMm.toFixed(0)} mm from the face, LEDs ${led.diffusion.pMm.toFixed(0)} mm apart). Pretty if you like the dotted look — or deepen the letters to smooth it out.`,
        fix: 'deeper',
      });
    } else if (verdict === 'scallop') {
      out.push({
        id: 'EL-07',
        level: 'warning',
        message: `The glow may ripple a little — light ${led.diffusion.dMm.toFixed(0)} mm from the face, LEDs ${led.diffusion.pMm.toFixed(0)} mm apart (ratio ${ratio.toFixed(1)}; even starts at 1.5). Deeper letters or a denser strip smooth it fully.`,
        fix: 'deeper',
      });
    }
  }

  // EL-04 applies to both automatic and overridden supplies. Never
  // approve an undersized catalog fallback or suggest an impossible fix.
  if (led.psu.loadPct > PSU_MAX_LOAD_PCT) {
    out.push({
      id: 'EL-04',
      level: 'error',
      message: `The ${led.psu.watts} W supply would run at ${led.psu.loadPct.toFixed(1)}% (limit ${PSU_MAX_LOAD_PCT}%). ${led.psu.overridden ? 'Remove the manual override to check available supplies.' : 'No catalog supply has enough capacity. Reduce the load or have a larger supply system professionally specified.'}`,
      ...(led.psu.overridden ? { fix: 'auto-psu' as const } : {}),
    });
  }

  // EL-05 — PSU physical fit inside the largest letter (ENG §3.4): the
  // brick must fit the letter's interior box with 5 mm clearance, fit
  // the depth, and not shadow more than a quarter of the lit letter.
  if (p.psuLocation === 'inside-largest-letter' && led.glyphs.length > 0) {
    const [bw, bh, bt] = led.psu.dims;
    let host = led.glyphs[0]!;
    for (const g of led.glyphs) {
      if (g.innerWidthMm * g.innerHeightMm > host.innerWidthMm * host.innerHeightMm) host = g;
    }
    const fitsFootprint =
      (bw + 5 <= host.innerWidthMm && bh + 5 <= host.innerHeightMm) ||
      (bh + 5 <= host.innerWidthMm && bw + 5 <= host.innerHeightMm);
    const fitsDepth = bt + 5 <= p.depthMm;
    if (!fitsFootprint || !fitsDepth) {
      out.push({
        id: 'EL-05',
        level: 'error',
        message: `The ${led.psu.watts} W supply (${bw} × ${bh} × ${bt} mm) doesn't fit inside letter ${host.char} with 5 mm to spare. Put the supply outside the letters instead — it can hide behind the sign or sit by the plug.`,
        fix: 'psu-outside',
      });
    } else {
      const shadowPct =
        (bw * bh) / Math.max(1, host.innerWidthMm * host.innerHeightMm) * 100;
      if (shadowPct > 25) {
        out.push({
          id: 'EL-05',
          level: 'warning',
          message: `The supply fits inside letter ${host.char} but covers ${Math.round(shadowPct)}% of it — expect a dimmer patch there. Outside the letters keeps the glow even.`,
          fix: 'psu-outside',
        });
      }
    }
  }

  // Voltage drop on the longest feed (R9 / ENG §3.4).
  if (led.drop.pct > DROP_BLOCK_PCT) {
    out.push({
      id: 'DROP',
      level: 'error',
      message: `The far end of your longest wire run would lose ${led.drop.pct.toFixed(1)}% of its voltage — the far letters would glow dimmer and warmer. ${led.drop.injectionPoints > 0 ? `Feed the strip at ${led.drop.injectionPoints + 1} points along the run, or ` : ''}switch to a 24 V strip.`,
      fix: 'denser-strip',
    });
  } else if (led.drop.pct > DROP_TARGET_PCT) {
    out.push({
      id: 'DROP',
      level: 'warning',
      message: `Voltage drop on the longest run is ${led.drop.pct.toFixed(1)}% (we aim for ${DROP_TARGET_PCT}% or less). ${led.drop.injectionPoints > 0 ? `We'll add ${led.drop.injectionPoints} extra feed point${led.drop.injectionPoints > 1 ? 's' : ''} along the run.` : 'A feed at both ends evens it out.'}`,
    });
  }

  // Fiddly letters: too many fold/solder joints (ENG §3.2.3).
  for (const g of led.glyphs) {
    if (g.joints > 6) {
      out.push({
        id: 'JOINTS',
        level: 'warning',
        message: `Letter ${g.char} needs about ${g.joints} fold-and-solder joints — fiddly work. LED modules follow corners on their wire and skip most of them.`,
      });
    }
  }

  if (out.length === 0) {
    out.push({
      id: 'EL-01',
      level: 'ready',
      message: `✓ Drafter's check passed — the ${product.widthMm} mm ${product.kind === 'neon' ? 'neon tube' : 'strip'} fits every letter, the glow will be ${led.diffusion.verdict === 'even' ? 'even' : 'smooth'}, and the ${led.psu.watts} W supply runs at ${Math.round(led.psu.loadPct)}%.`,
    });
  }
  return out;
}
