import {Scale} from './scale'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { project, updateProject, clampLetterHeight } from '../state/project';
import {
  currentLayout,
  currentPlan,
  currentDisplay,
  currentParts,
  building,
} from '../state/derived';
import { PRINTERS, resolvePrinter } from '../data/printers';
import { MATERIALS, MATERIAL_IDS, material } from '../data/materials';
import { assessStep2 } from '../checks/step2';
import { CONNECTORS, type SplitPlan } from '../splitting/planner';
import { Card, BigButton, StepperSheet } from './components';
type BedPlateComponent = typeof import('./bedplate').BedPlate;
/** The flat bed plan rides its own chunk (bundle cap) — it is a
 *  below-the-stage detail view; a same-size note shows while it lands. */
function BedPlateLazy(props: Parameters<BedPlateComponent>[0]) {
  const [Comp, setComp] = useState<BedPlateComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('./bedplate').then((m) => { if (live) setComp(() => m.BedPlate); });
    return () => { live = false; };
  }, []);
  if (!Comp) return <p class="lede">Loading the flat bed plan…</p>;
  return <Comp {...props} />;
}
import { SceneLazy } from './scene-lazy';
import type { SceneSpec } from '../viewport/Scene3D';
import {
  bedLoads,
  connectorVisibility,
  cutPlanes,
  finishFor,
  plansByPrinter,
  wallScene,
} from '../viewport/scene-data';
import { BedMini, FinishStrip } from './minis';
import { stageView } from '../state/preview';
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
  const [bedLoadIdx, setBedLoadIdx] = useState(0);
  const [pulseSeq, setPulseSeq] = useState(0);
  const verdicts = assessStep2(p, plan);
  const finish = finishFor(p.material);

  /* Wave 8B §2.4: flipping the flush toggle while the stage shows the
   * back pulses the connector parts (Scene3D runs the 600ms pulse;
   * it is skipped under reduced motion). */
  const prevFlush = useRef(p.flushMount);
  useEffect(() => {
    if (prevFlush.current !== p.flushMount) {
      prevFlush.current = p.flushMount;
      if (stageView.value === 'back') setPulseSeq((s) => s + 1);
    }
  }, [p.flushMount]);

  /* Wave 8B §0/§2: the stage context for this step, steered by the
   * context chip row (and by size/printer/back selections below). */
  const sv = stageView.value;
  const ctx: 'sign' | 'wall' | 'bed' | 'back' =
    sv === 'wall' || sv === 'bed' || sv === 'back' ? sv : 'sign';
  const displayReady = !!currentDisplay.value && !building.value;
  const glyphKey = `${plan?.planKey ?? ''}-${p.depthMm}-${p.colors.face}-${p.colors.shell}-${p.colors.base}-${p.material}`;

  /* Wave 7: the split, in 3D — amber sheets are the real cut planes.
   * Wave 8B §2.3: the whole-glyph stage also wears the material finish. */
  const splitSpec: SceneSpec | null =
    plan && layout && displayReady
      ? {
          key: `split-${plan.planKey ?? ''}-${plan.cuts.map((c) => `${c.glyphIndex}${c.axis}${Math.round(c.atMm)}`).join(',')}-${glyphKey}`,
          glyphs: 'all',
          view: 'front',
          cuts: cutPlanes(plan, layout.glyphs),
          depthMm: p.depthMm,
          finishRoughness: finish.roughness,
          keyLightScale: finish.lightBoost,
        }
      : null;

  /* Wave 8B §2.1: the wall scene — the same whole glyphs, mounted at
   * true scale between a door and a person. No cut planes here. */
  const wallSpec: SceneSpec | null =
    layout && displayReady
      ? {
          key: `wall-${glyphKey}-${Math.round(layout.widthMm)}`,
          glyphs: 'all',
          view: 'wall',
          wallScene: wallScene(layout),
          depthMm: p.depthMm,
          finishRoughness: finish.roughness,
          keyLightScale: finish.lightBoost,
        }
      : null;

  // Per-printer plans: the same planner, run per preset — Wave 8B
  // keeps the FULL SplitPlan per printer (8A's predecessor kept only
  // pieces.length) so the bed scene and card minis read real plans.
  // No planner runs beyond what this memo already did.
  const planByPrinter = useMemo(() => {
    if (!layout) return new Map<string, SplitPlan>();
    const plans = plansByPrinter(layout.glyphs, {
      depthMm: p.depthMm,
      environment: p.environment,
      flushMount: p.flushMount,
      manualCuts: p.manualCuts,
      customBed: p.customBed,
    });
    if (plan) plans.set(printer.id, plan);
    return plans;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, printer.id, layout, p.depthMm, p.environment, p.flushMount, p.manualCuts, p.customBed]);
  const badgeByPrinter = useMemo(() => {
    const map = new Map<string, number>();
    for (const [id, pl] of planByPrinter) map.set(id, pl.pieces.length);
    return map;
  }, [planByPrinter]);

  /* Wave 8B §2.2: the bed scene for the SELECTED printer — slabs are
   * the planner's real piece footprints, shelf-packed by the same
   * shelfPack the flat BedPlate uses. */
  const bedPlan = plan ?? planByPrinter.get(printer.id);
  const loads = bedPlan ? bedLoads(bedPlan, printer) : null;
  const loadIdx = loads ? Math.min(bedLoadIdx, loads.bands - 1) : 0;
  const bedSpec: SceneSpec | null =
    loads && bedPlan && !building.value
      ? {
          key: `bed-${printer.id}-${loadIdx}-${bedPlan.planKey ?? ''}-${p.colors.shell}`,
          glyphs: [],
          view: 'bed',
          bedScene: {
            bedX: printer.bed.x,
            bedY: printer.bed.y,
            usableX: loads.usable.x,
            usableY: loads.usable.y,
            margin: printer.margin,
            slabs: (loads.loads[loadIdx] ?? []).map((pp) => ({
              number: pp.number,
              x: pp.x,
              y: pp.y,
              w: pp.w,
              h: pp.h,
              color: pp.isFitTest ? '#FFC53D' : p.colors.shell,
              isFitTest: pp.isFitTest,
            })),
          },
        }
      : null;

  /* Wave 8B §2.4: the back — whole glyphs plus the connector KitParts
   * at assembled positions (glyphMin offset; preRotZ is the bed pose
   * and is never applied here). */
  const connectorItems = (currentParts.value ?? [])
    .filter((pt) => pt.role === 'connector')
    .map((pt) => ({ id: pt.id, mesh: pt.mesh, glyphMin: pt.glyphMin, color: '#FF6B57' }));
  const backSpec: SceneSpec | null = displayReady
    ? {
        key: `back-${glyphKey}-${connectorItems.map((i) => i.id).join(',')}`,
        glyphs: 'all',
        view: 'back',
        connectors: { items: connectorItems },
        connectorPulseSeq: pulseSeq,
        finishRoughness: finish.roughness,
        keyLightScale: finish.lightBoost,
      }
    : null;

  const stageSpec = ctx === 'wall' ? wallSpec : ctx === 'bed' ? bedSpec : ctx === 'back' ? backSpec : splitSpec;
  const stageLegend =
    ctx === 'wall'
      ? ['Door and person at true height', 'Sign centre mounted 1,500 mm up']
      : ctx === 'bed'
        ? [
            `${(loads?.loads[loadIdx] ?? []).length} piece outlines on this load`,
            ...(loads?.loads[loadIdx]?.some((pp) => pp.isFitTest)
              ? ['Gold slab ★ = piece 1, your fit-test piece']
              : []),
            'Dashed = the full bed · solid = the usable area inside the margin',
          ]
        : ctx === 'back'
          ? ['Coral = the connector parts that join the pieces', 'The sign reads mirrored — this is its back']
          : plan
            ? [
                `${plan.pieces.length} piece${plan.pieces.length === 1 ? '' : 's'}`,
                ...(plan.cuts.length > 0
                  ? [`Amber sheets = the ${plan.cuts.length} cut${plan.cuts.length === 1 ? '' : 's'}`]
                  : ['No cuts — it fits whole']),
                'Piece 1 is your fit-test piece',
              ]
            : [];

  /* §2.4 caption: count only 'back'-class connectors as sticking out;
   * 'edge' joins are worded honestly as seam-edge only. */
  const vis = plan ? connectorVisibility(plan) : [];
  const backCount = vis.filter((v) => v.visibility === 'back').length;
  const edgeCount = vis.filter((v) => v.visibility === 'edge').length;
  const backCaption =
    plan && plan.cuts.length > 0
      ? backCount === 0 && edgeCount === 0
        ? 'Nothing sticks out — every join is hidden, the sign sits flat'
        : [
            backCount > 0
              ? `${backCount} join${backCount === 1 ? '' : 's'} stick${backCount === 1 ? 's' : ''} out from the back — the sign stands off the wall by their thickness`
              : '',
            edgeCount > 0
              ? `${edgeCount} join${edgeCount === 1 ? '' : 's'} show${edgeCount === 1 ? 's' : ''} only at the seam edge — nothing extra on the back face`
              : '',
          ]
            .filter(Boolean)
            .join('. ')
      : null;

  const pickSize = (mm: number) => {
    updateProject({ letterHeightMm: clampLetterHeight(mm) });
    stageView.value = 'wall';
  };
  const pickPrinter = (id: string) => {
    updateProject({ printerId: id });
    setBedLoadIdx(0);
    stageView.value = 'bed';
  };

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
              onClick={() => pickSize(s.mm)}
            >
              <Scale kind={s.label}/><span class="size-name">{s.label}</span>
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
            onClick={() => pickSize(p.letterHeightMm - 10)}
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
            onClick={() => pickSize(p.letterHeightMm + 10)}
          >
            +
          </button>
        </div>
      </Card>

      <Card>
        <h2 class="question">Printer fit</h2>
<p>{p.printerId==='a1-mini'?'Any modern printer · 180 mm bed':printer.name} · Automatic splitting</p><details><summary>I know my exact printer</summary>        <p class="lede">Pick it once — we remember it. The badge is the real piece count on that bed.</p>
        <div class="printer-grid">
          {PRINTERS.map((pr) => {
            const pieces = badgeByPrinter.get(pr.id);
            return (
              <button
                key={pr.id}
                type="button"
                class="printer-card"
                aria-pressed={p.printerId === pr.id}
                onClick={() => pickPrinter(pr.id)}
              >
                <span class="p-name">{pr.name}</span>
                <span class="p-maker">{pr.maker}</span>
                <span class="p-bed">
                  {pr.bed.x} × {pr.bed.y} × {pr.bed.z} mm
                </span>
                <BedMini printer={pr} plan={planByPrinter.get(pr.id)} selected={p.printerId === pr.id} />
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
              class="chip mat-chip"
              aria-pressed={p.material === id}
              onClick={() => updateProject({ material: id })}
            >
              <span>{MATERIALS[id].name}</span>
              <FinishStrip materialId={id} />
            </button>
          ))}
        </div>
        <p class="lede" style={{ margin: '10px 0 0' }}>
          {mat.name} · {finish.label} finish: {mat.environmentNote} Seams glue with:{' '}
          {mat.seamAdhesive.toLowerCase()}.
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
        {plan && plan.cuts.length > 0 && (
          <button
            type="button"
            class="chip"
            style={{ marginTop: 10 }}
            aria-pressed={ctx === 'back'}
            onClick={() => (stageView.value = 'back')}
          >
            See the back of the sign
          </button>
        )}</details>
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
        <div class="chip-row context-row" role="group" aria-label="Stage context">
          {(
            [
              ['sign', 'Just the sign'],
              ['wall', 'On a wall'],
              ['bed', 'On the bed'],
              ['back', 'The back'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              class="chip"
              aria-pressed={ctx === id}
              onClick={() =>
                (stageView.value =
                  id === 'sign' ? 'three-quarter' : id === 'wall' ? 'wall' : id === 'bed' ? 'bed' : 'back')
              }
            >
              {label}
            </button>
          ))}
        </div>
        {ctx === 'bed' && loads && (
          <div class="bed-load-row">
            <button
              type="button"
              class="step-btn"
              aria-label="Previous bed load"
              onClick={() => setBedLoadIdx(Math.max(0, loadIdx - 1))}
            >
              −
            </button>
            <span class="bed-load-label">
              Bed load {loadIdx + 1} of {loads.bands} — {printer.name}
            </span>
            <button
              type="button"
              class="step-btn"
              aria-label="Next bed load"
              onClick={() => setBedLoadIdx(Math.min(loads.bands - 1, loadIdx + 1))}
            >
              +
            </button>
          </div>
        )}
        <SceneLazy
          spec={stageSpec}
          label={
            ctx === 'wall'
              ? 'Your sign on a wall, next to a door and a person, at true scale'
              : ctx === 'bed'
                ? `Piece outlines packed on the ${printer.name} bed at true scale`
                : ctx === 'back'
                  ? 'The back of your sign with the connector parts in coral'
                  : 'Your sign in 3D with the cut planes where it splits'
          }
          legend={stageLegend}
        />
        {ctx === 'wall' && layout && (
          <>
            <span class="honesty-chip preview">Preview — for scale</span>
            <p class="scene-note wall-caption">
              Preview — for scale: door 2,040 mm, person 1,700 mm. Your sign is{' '}
              {Math.round(layout.widthMm)} × {Math.round(layout.heightMm)} mm.
            </p>
          </>
        )}
        {ctx === 'bed' && loads && (
          <>
            <span class="honesty-chip">Exact — your real shapes</span>
            <p class="scene-note bed-caption">
              Exact sizes — piece outlines at true scale on the {printer.name}&rsquo;s usable
              bed, {Math.round(loads.usable.x)} × {Math.round(loads.usable.y)} mm. Tap a piece
              in Step 5 to see it in 3D.
            </p>
          </>
        )}
        {ctx === 'back' && backCaption && (
          <>
            <span class="honesty-chip">Exact — your real shapes</span>
            <p class="scene-note back-caption">{backCaption}</p>
          </>
        )}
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
          <BedPlateLazy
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
        onChange={(v) => pickSize(v)}
        onClose={() => setSheetOpen(false)}
      />
    </>
  );
}
