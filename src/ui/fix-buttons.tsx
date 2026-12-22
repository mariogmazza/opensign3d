import { project, updateProject, clampDepth, clampLetterHeight } from '../state/project';
import { LED_PRODUCTS, ledProduct } from '../led/products';
import type { GateVerdict } from '../checks/assess';

/**
 * The fix buttons a verdict can carry (ENG: guardrails are a picture
 * and a fix button, never a paragraph). Shared by Step 3 and the
 * Step 5 inspection so a fix does the same thing wherever it appears.
 * Every button is a real project change — the pipeline rebuilds and
 * the checks re-run, so a fix that doesn't fix stays red.
 */
export function FixButtons(props: { verdict: GateVerdict }) {
  const v = props.verdict;
  const p = project.value;
  const product = ledProduct(p.ledProductId);

  switch (v.fix) {
    case 'resplit': {
      if (!v.data) return null;
      const { glyphIndex, axis, atMm } = v.data;
      return (
        <button
          type="button"
          class="fix-btn"
          onClick={() =>
            updateProject({ manualCuts: [...p.manualCuts, { glyphIndex, axis, atMm }] })
          }
        >
          Split this piece in two
        </button>
      );
    }
    case 'deeper':
      return (
        <button
          type="button"
          class="fix-btn"
          onClick={() => updateProject({ depthMm: clampDepth(p.depthMm + 10) })}
        >
          Make letters deeper (+10 mm)
        </button>
      );
    case 'shallower':
      return (
        <button
          type="button"
          class="fix-btn"
          onClick={() => updateProject({ depthMm: clampDepth(p.depthMm - 10) })}
        >
          Make letters shallower (−10 mm)
        </button>
      );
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
    case 'narrower-strip': {
      const narrower = LED_PRODUCTS.filter(
        (c) => c.kind === product.kind && c.widthMm < product.widthMm,
      ).sort((a, b) => b.widthMm - a.widthMm)[0];
      return (
        <>
          {narrower && (
            <button
              type="button"
              class="fix-btn"
              onClick={() => updateProject({ ledProductId: narrower.id, voltage: narrower.voltage })}
            >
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
    case 'denser-strip': {
      const denser = LED_PRODUCTS.filter(
        (c) => c.kind === 'strip' && c.ledsPerM > product.ledsPerM && c.widthMm <= product.widthMm + 2,
      ).sort((a, b) => a.widthMm - b.widthMm)[0];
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
            <button
              type="button"
              class="fix-btn"
              onClick={() => updateProject({ ledProductId: denser.id, voltage: denser.voltage })}
            >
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
        <button
          type="button"
          class="fix-btn"
          onClick={() => {
            const neon = ledProduct('neon-6x12');
            updateProject({ lightingMode: 'neon', ledProductId: neon.id, voltage: neon.voltage });
          }}
        >
          Switch to the neon look
        </button>
      );
    default:
      return null;
  }
}
