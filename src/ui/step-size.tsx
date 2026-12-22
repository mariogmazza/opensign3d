import { useMemo, useState } from 'preact/hooks';
import { project, updateProject, clampLetterHeight } from '../state/project';
import { currentLayout, currentPlan, currentDisplay, building } from '../state/derived';
import { PRINTERS, resolvePrinter, usableBed } from '../data/printers';
import { MATERIALS, MATERIAL_IDS, material } from '../data/materials';
import { planSplits } from '../splitting/planner';
import { assessStep2 } from '../checks/step2';
import { CONNECTORS } from '../splitting/planner';
import { Card, BigButton, StepperSheet } from './components';
import { BedPlate } from './bedplate';
import { SceneLazy } from './scene-lazy';
import type { SceneSpec } from '../viewport/Scene3D';
import { cutPlanes } from '../viewport/scene-data';
import { cutEditorOpen } from '../state/ui';

const SIZE_CARDS = [
  { label: 'Desk', mm: 100, sub: 'A name plate, a shelf sign' },
  { label: 'Wall', mm: 150, sub: 'The classic shop-wall size' },
  { label: 'Shopfront', mm: 250, sub: 'Big and readable from the street' },
];

/** Step 2 — Size & printer (Phase 2, fully functional). */
export function StepSize() {
  const p = project.value;
  const layout = currentLayout.value;
  const plan = currentPlan.value;
  const printer = resolvePrinter(p);
  const mat = material(p.material);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [bedPlanOpen, setBedPlanOpen] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 760,
  );
  const verdicts = assessStep2(p, plan);

  /* Wave 7: the split, in 3D — amber sheets are the real cut planes. */
  const splitSpec: SceneSpec | null =
    plan && layout && currentDisplay.value && !building.value
      ? {
          key: `split-${plan.planKey ?? ''}-${plan.cuts.map((c) => `${c.glyphIndex}${c.axis}${Math.round(c.atMm)}`).join(',')}-${p.depthMm}-${p.colors.face}-${p.colors.shell}`,
          glyphs: 'all',
          view: 'front',
          cuts: cutPlanes(plan, layout.glyphs),
          depthMm: p.depthMm,
        }
      : null;

  // Pieces-per-printer badges: the same planner, run per preset, so the
  // card you tap never promises a fit the planner wouldn't give you.
  const badgeByPrinter = useMemo(() => {
    const map = new Map<string, number>();
    if (!layout) return map;
    for (const pr of PRINTERS) {
      const usable = usableBed(pr);
      const pl = planSplits(layout.glyphs, {
        usable: { x: usable.x, y: usable.y },
        depthMm: p.depthMm,
        environment: p.environment,
        flushMount: p.flushMount,
        manualCuts: p.manualCuts,
        planKey: '',
      });
      map.set(pr.id, pl.pieces.length);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, p.depthMm, p.environment, p.flushMount, p.manualCuts]);

  return (
    <>
      <Card>
        <h2 class="question">How big?</h2>
        <p class="lede">Pick a size card, or tap the measurement on the drawing below.</p>
        <div class="size-grid">
          {SIZE_CARDS.map((s) => (
            <button
              key={s.label}
              type="button"
              class="size-card"
              aria-pressed={p.letterHeightMm === s.mm}
              onClick={() => updateProject({ letterHeightMm: s.mm })}
            >
              <span class="size-name">{s.label}</span>
              <span class="size-mm">{s.mm} mm letters</span>
              <span class="size-sub">{s.sub}</span>
            </button>
          ))}
        </div>
        <div class="stepper-row" style={{ marginTop: 14 }}>
          <button
            type="button"
            class="step-btn"
            aria-label="Smaller letters"
            onClick={() => updateProject({ letterHeightMm: clampLetterHeight(p.letterHeightMm - 10) })}
          >
            −
          </button>
          <div class="step-value">
            {p.letterHeightMm} mm<small>Letter height</small>
          </div>
          <button
            type="button"
            class="step-btn"
            aria-label="Bigger letters"
            onClick={() => updateProject({ letterHeightMm: clampLetterHeight(p.letterHeightMm + 10) })}
          >
            +
          </button>
        </div>
      </Card>

      <Card>
        <h2 class="question">What's your printer?</h2>
        <p class="lede">Pick it once — we remember it. The badge is the real piece count on that bed.</p>
        <div class="printer-grid">
          {PRINTERS.map((pr) => {
            const pieces = badgeByPrinter.get(pr.id);
            return (
              <button
                key={pr.id}
                type="button"
                class="printer-card"
                aria-pressed={p.printerId === pr.id}
                onClick={() => updateProject({ printerId: pr.id })}
              >
                <span class="p-name">{pr.name}</span>
                <span class="p-maker">{pr.maker}</span>
                <span class="p-bed">
                  {pr.bed.x} × {pr.bed.y} × {pr.bed.z} mm
                </span>
                <span class={`p-badge ${pieces === layout?.glyphCount ? 'whole' : ''}`}>
                  {pieces === undefined
                    ? '…'
                    : pieces <= (layout?.glyphs.length ?? 0)
                      ? 'Fits whole'
                      : `${pieces} pieces`}
                </span>
              </button>
            );
          })}
        </div>
        <p class="try-label" style={{ marginTop: 16 }}>What are the letters printed from?</p>
        <div class="chip-row">
          {MATERIAL_IDS.map((id) => (
            <button
              key={id}
              type="button"
              class="chip"
              aria-pressed={p.material === id}
              onClick={() => updateProject({ material: id })}
            >
              {MATERIALS[id].name}
            </button>
          ))}
        </div>
        <p class="lede" style={{ margin: '10px 0 0' }}>
          {mat.name}: {mat.environmentNote} Seams glue with: {mat.seamAdhesive.toLowerCase()}.
        </p>
        <label class="flush-toggle">
          <input
            type="checkbox"
            checked={p.flushMount}
            onChange={(e) => updateProject({ flushMount: (e.target as HTMLInputElement).checked })}
          />
          <span class="check-box" aria-hidden="true" />
          <span>My sign mounts flat against the wall (flush) — picks hidden flat connectors</span>
        </label>
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          See how it splits
        </h2>
        <p class="lede">
          {plan?.oversize
            ? `Your sign is bigger than the ${printer.name} bed — no problem. It prints in ${plan.pieces.length} pieces and joins like this.`
            : `Everything fits the ${printer.name} bed whole — no cuts needed.`}
        </p>
        <SceneLazy
          spec={splitSpec}
          label="Your sign in 3D with the cut planes where it splits"
          legend={
            plan
              ? [
                  `${plan.pieces.length} piece${plan.pieces.length === 1 ? '' : 's'}`,
                  ...(plan.cuts.length > 0
                    ? [`Amber sheets = the ${plan.cuts.length} cut${plan.cuts.length === 1 ? '' : 's'}`]
                    : ['No cuts — it fits whole']),
                  'Piece 1 is your fit-test piece',
                ]
              : []
          }
        />
        <button
          type="button"
          class="bed-toggle"
          aria-expanded={bedPlanOpen}
          onClick={() => setBedPlanOpen(!bedPlanOpen)}
        >
          {bedPlanOpen ? '▴ Hide the flat bed plan' : '▾ See the flat bed plan'}
        </button>
        {bedPlanOpen && (
        <div
          onClick={(e) => {
            if ((e.target as Element).closest('.plate')) setSheetOpen(true);
          }}
        >
          <BedPlate
            layout={layout}
            plan={plan}
            printer={printer}
            note={
              building.value ? (
                <>Building…</>
              ) : (
                verdicts.map((v) => (
                  <span key={v.message} class={`verdict ${v.level}`}>
                    {v.level === 'error' ? '✕ ' : v.level === 'warning' ? '⚠ ' : ''}
                    {v.message}{' '}
                  </span>
                ))
              )
            }
          />
        </div>
        )}
        {plan && plan.cuts.length > 0 && (
          <>
            <p class="try-label">The joins, already chosen for you</p>
            <ul class="cut-list">
              {plan.cuts.map((cut) => {
                const g = layout?.glyphs[cut.glyphIndex];
                return (
                  <li key={cut.id}>
                    <b>
                      {CONNECTORS[cut.connector].code} · {CONNECTORS[cut.connector].name}
                    </b>{' '}
                    — letter {g?.char ?? ''},{' '}
                    {cut.axis === 'x' ? 'vertical' : 'horizontal'} cut at{' '}
                    {Math.round(cut.axis === 'x' ? cut.atMm - (g?.minX ?? 0) : cut.atMm - (g?.minY ?? 0))}{' '}
                    mm{cut.manual ? ' · pinned by you' : ''}
                  </li>
                );
              })}
            </ul>
            <BigButton blue onClick={() => (cutEditorOpen.value = true)}>
              Adjust the cuts
            </BigButton>
          </>
        )}
      </Card>

      {plan && (
        <Card>
          <h2 class="question" style={{ fontSize: 22 }}>
            The pieces, in print order
          </h2>
          <p class="lede">
            Piece 1 is always your fit-test piece — print it first, test a joint and the LED
            strip fit, then print the rest largest-first.
          </p>
          <ol class="piece-list">
            {plan.pieces.map((piece) => (
              <li key={piece.number} class={piece.isFitTest ? 'fit-test' : ''}>
                <span class="piece-num">{piece.number}</span>
                <span class="piece-body">
                  <b>
                    Letter {piece.char}
                    {piece.isFitTest ? ' — fit test first ★' : ''}
                  </b>
                  <small>
                    {Math.round(piece.widthMm)} × {Math.round(piece.heightMm)} mm
                    {piece.rotated ? ' · prints turned 90°' : ''} ·{' '}
                    {Math.round(piece.volumeMm3 / 1000)} cm³ of {mat.name}
                  </small>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <StepperSheet
        open={sheetOpen}
        title="Letter height"
        sub="Tap Done and the bed plate redraws — watch the piece count change."
        value={p.letterHeightMm}
        unit="mm"
        min={50}
        max={400}
        step={10}
        onChange={(v) => updateProject({ letterHeightMm: clampLetterHeight(v) })}
        onClose={() => setSheetOpen(false)}
      />
    </>
  );
}
