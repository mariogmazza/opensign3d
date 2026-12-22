import { useRef, useState } from 'preact/hooks';
import { project, updateProject } from '../state/project';
import { currentLayout, currentPlan } from '../state/derived';
import { cutEditorOpen } from '../state/ui';
import { ringsToSvgPath } from '../text-layout/layout';
import { CONNECTORS, type ManualCut } from '../splitting/planner';
import { BigButton, Card } from './components';

/**
 * Touch cut editor (ENG §2.2 manual mode + UX §3): drag a cut with a
 * finger or a pen; while a PEN is down, touch input is ignored (palm
 * rejection). Every cut handle has a ≥48px hit area at any zoom, and the
 * numeric bottom sheet does the same job without dragging at all.
 * Dragging an automatic cut pins it as a manual cut — the planner then
 * works around yours.
 */

interface DragState {
  kind: 'auto' | 'manual';
  cutId?: number; // auto cut id
  manualIndex?: number; // index into project.manualCuts
  axis: 'x' | 'y';
  glyphIndex: number;
  atAbs: number; // sign-space mm, live while dragging
  pointerId: number;
}

export function CutEditor() {
  const layout = currentLayout.value;
  const plan = currentPlan.value;
  const p = project.value;
  const [glyphIndex, setGlyphIndex] = useState(0);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [selected, setSelected] = useState<DragState | null>(null);
  const penActive = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  if (!cutEditorOpen.value) return null;
  if (!layout || !plan || layout.glyphs.length === 0) {
    return (
      <div class="cut-editor">
        <Card>
          <h2 class="question">Adjust the cuts</h2>
          <p class="lede">Your sign is still being measured — one moment.</p>
          <BigButton onClick={() => (cutEditorOpen.value = false)}>Back to Step 2</BigButton>
        </Card>
      </div>
    );
  }

  const gi = Math.min(glyphIndex, layout.glyphs.length - 1);
  const glyph = layout.glyphs[gi]!;
  const glyphCuts = plan.cuts.filter((c) => c.glyphIndex === gi);
  const manualForGlyph = p.manualCuts
    .map((mc, i) => ({ mc, i }))
    .filter(({ mc }) => mc.glyphIndex === gi);

  const toMm = (e: PointerEvent): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return null;
    const loc = pt.matrixTransform(m.inverse());
    // viewBox is glyph-local with y flipped for screen.
    return { x: loc.x, y: glyph.heightMm - loc.y };
  };

  const commitDrag = (d: DragState) => {
    const local = d.axis === 'x' ? d.atAbs - glyph.minX : d.atAbs - glyph.minY;
    const clamped = Math.min(
      (d.axis === 'x' ? glyph.widthMm : glyph.heightMm) - 12,
      Math.max(12, local),
    );
    const cuts: ManualCut[] = [...p.manualCuts];
    if (d.kind === 'manual' && d.manualIndex !== undefined) {
      // Keep any connector override pinned to this cut (Phase 8).
      cuts[d.manualIndex] = { ...cuts[d.manualIndex]!, glyphIndex: gi, axis: d.axis, atMm: clamped };
    } else {
      cuts.push({ glyphIndex: gi, axis: d.axis, atMm: clamped });
    }
    updateProject({ manualCuts: cuts });
  };

  const onPointerDown = (e: PointerEvent, d: Omit<DragState, 'pointerId'>) => {
    if (e.pointerType === 'pen') penActive.current = true;
    // Palm rejection: a resting palm (touch) never moves a cut while the
    // pen is down.
    if (e.pointerType === 'touch' && penActive.current) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    const nd = { ...d, pointerId: e.pointerId };
    setDrag(nd);
    setSelected(nd);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (e.pointerType === 'touch' && penActive.current && drag.pointerId !== e.pointerId) return;
    const mm = toMm(e);
    if (!mm) return;
    const atAbs = drag.axis === 'x' ? glyph.minX + mm.x : glyph.minY + mm.y;
    setDrag({ ...drag, atAbs });
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'pen') penActive.current = false;
    if (drag && e.pointerId === drag.pointerId) {
      commitDrag(drag);
      setSelected(drag);
      setDrag(null);
    }
  };

  const liveAt = (kind: 'auto' | 'manual', cutId?: number, manualIndex?: number, fallback = 0) => {
    if (
      drag &&
      drag.kind === kind &&
      (kind === 'auto' ? drag.cutId === cutId : drag.manualIndex === manualIndex)
    ) {
      return drag.atAbs;
    }
    return fallback;
  };

  const sel = selected;
  const selLocal =
    sel && sel.glyphIndex === gi
      ? Math.round(sel.axis === 'x' ? sel.atAbs - glyph.minX : sel.atAbs - glyph.minY)
      : null;

  const nudgeSelected = (delta: number) => {
    if (!sel || selLocal === null) return;
    const at = Math.min(
      (sel.axis === 'x' ? glyph.widthMm : glyph.heightMm) - 12,
      Math.max(12, selLocal + delta),
    );
    const cuts: ManualCut[] = [...p.manualCuts];
    if (sel.kind === 'manual' && sel.manualIndex !== undefined) {
      cuts[sel.manualIndex] = { ...cuts[sel.manualIndex]!, glyphIndex: gi, axis: sel.axis, atMm: at };
    } else {
      cuts.push({ glyphIndex: gi, axis: sel.axis, atMm: at });
      setSelected({ ...sel, kind: 'manual', manualIndex: cuts.length - 1 });
    }
    updateProject({ manualCuts: cuts });
    setSelected((s) =>
      s ? { ...s, atAbs: (s.axis === 'x' ? glyph.minX : glyph.minY) + at } : s,
    );
  };

  const hitMm = Math.max(12, glyph.widthMm * 0.09); // ≥48px on phone widths

  return (
    <div class="cut-editor" role="dialog" aria-label="Adjust the cuts">
      <Card>
        <h2 class="question">Adjust the cuts</h2>
        <p class="lede">
          Drag a dashed cut with a finger or your pen. Your palm can rest — while the pen is
          down, touches are ignored. Pinning a cut makes it yours; the planner works around it.
        </p>
        <div class="chip-row" style={{ marginBottom: 12 }}>
          {layout.glyphs.map((g, i) => (
            <button
              key={i}
              type="button"
              class="chip"
              aria-pressed={i === gi}
              onClick={() => {
                setGlyphIndex(i);
                setSelected(null);
              }}
            >
              Letter {g.char}
            </button>
          ))}
        </div>

        <div class="plate">
          <div class="plate-head">
            <span>FIG. 3 — CUT EDITOR · LETTER {glyph.char}</span>
            <span>Units: MM</span>
          </div>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${glyph.widthMm} ${glyph.heightMm}`}
            style={{ touchAction: 'none', width: '100%' }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            role="img"
            aria-label={`Letter ${glyph.char} with ${glyphCuts.length} cuts`}
          >
            <path
              d={ringsToSvgPath(
                glyph.rings.map((r) => ({
                  points: r.points.map(
                    ([x, y]) => [x - glyph.minX, y - glyph.minY] as [number, number],
                  ),
                })),
                glyph.heightMm,
              )}
              fill="rgba(234,244,255,0.10)"
              fill-rule="evenodd"
              stroke="#3FD6FF"
              stroke-width={Math.max(0.8, glyph.heightMm * 0.008)}
            />
            {glyphCuts.map((cut) => {
              const atAbs = liveAt('auto', cut.id, undefined, cut.atMm);
              const local = cut.axis === 'x' ? atAbs - glyph.minX : atAbs - glyph.minY;
              const isManual = manualForGlyph.some(
                ({ mc }) => mc.axis === cut.axis && Math.abs(mc.atMm - (cut.atMm - (cut.axis === 'x' ? glyph.minX : glyph.minY))) < 0.6,
              );
              const common = {
                onPointerDown: (e: PointerEvent) =>
                  onPointerDown(e, {
                    kind: isManual ? 'manual' : 'auto',
                    cutId: cut.id,
                    manualIndex: isManual
                      ? manualForGlyph.find(
                          ({ mc }) =>
                            mc.axis === cut.axis &&
                            Math.abs(mc.atMm - (cut.atMm - (cut.axis === 'x' ? glyph.minX : glyph.minY))) < 0.6,
                        )?.i
                      : undefined,
                    axis: cut.axis,
                    glyphIndex: gi,
                    atAbs,
                  }),
                style: { touchAction: 'none' as const, cursor: 'grab' },
              };
              return cut.axis === 'x' ? (
                <g key={cut.id} {...common}>
                  <line x1={local} y1={0} x2={local} y2={glyph.heightMm} stroke="transparent" stroke-width={hitMm} />
                  <line
                    x1={local}
                    y1={0}
                    x2={local}
                    y2={glyph.heightMm}
                    stroke={isManual ? '#5DF0A5' : '#FFD98A'}
                    stroke-width={Math.max(1.4, glyph.heightMm * 0.012)}
                    stroke-dasharray={`${glyph.heightMm * 0.05} ${glyph.heightMm * 0.035}`}
                  />
                  <circle cx={local} cy={glyph.heightMm / 2} r={Math.max(6, glyph.heightMm * 0.05)} fill="#0A2C63" stroke={isManual ? '#5DF0A5' : '#FFD98A'} />
                  <text x={local} y={glyph.heightMm / 2 + 3} text-anchor="middle" font-size={Math.max(7, glyph.heightMm * 0.045)} fill="#EAF4FF" font-family="var(--font-mono)">
                    {CONNECTORS[cut.connector].code}
                  </text>
                </g>
              ) : (
                <g key={cut.id} {...common}>
                  <line x1={0} y1={glyph.heightMm - local} x2={glyph.widthMm} y2={glyph.heightMm - local} stroke="transparent" stroke-width={hitMm} />
                  <line
                    x1={0}
                    y1={glyph.heightMm - local}
                    x2={glyph.widthMm}
                    y2={glyph.heightMm - local}
                    stroke={isManual ? '#5DF0A5' : '#FFD98A'}
                    stroke-width={Math.max(1.4, glyph.heightMm * 0.012)}
                    stroke-dasharray={`${glyph.heightMm * 0.05} ${glyph.heightMm * 0.035}`}
                  />
                  <circle cx={glyph.widthMm / 2} cy={glyph.heightMm - local} r={Math.max(6, glyph.heightMm * 0.05)} fill="#0A2C63" stroke={isManual ? '#5DF0A5' : '#FFD98A'} />
                  <text x={glyph.widthMm / 2} y={glyph.heightMm - local + 3} text-anchor="middle" font-size={Math.max(7, glyph.heightMm * 0.045)} fill="#EAF4FF" font-family="var(--font-mono)">
                    {CONNECTORS[cut.connector].code}
                  </text>
                </g>
              );
            })}
          </svg>
          <p class="plate-note">
            Amber = planner's cut · Green = your pinned cut · Letters on the handles name the
            connector for that seam.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          <button
            type="button"
            class="ghost-button"
            onClick={() => {
              const cuts = [
                ...p.manualCuts,
                { glyphIndex: gi, axis: 'x' as const, atMm: Math.round(glyph.widthMm / 2) },
              ];
              updateProject({ manualCuts: cuts });
            }}
          >
            + Add a vertical cut
          </button>
          <button
            type="button"
            class="ghost-button"
            onClick={() => {
              const cuts = [
                ...p.manualCuts,
                { glyphIndex: gi, axis: 'y' as const, atMm: Math.round(glyph.heightMm / 2) },
              ];
              updateProject({ manualCuts: cuts });
            }}
          >
            + Add a horizontal cut
          </button>
          {p.manualCuts.length > 0 && (
            <button
              type="button"
              class="ghost-button"
              onClick={() => updateProject({ manualCuts: [] })}
            >
              Clear my cuts
            </button>
          )}
        </div>
      </Card>

      {sel && selLocal !== null && (
        <div class="sheet cut-sheet" role="dialog" aria-label="Cut position">
          <h3>
            Cut at {selLocal} mm ({sel.axis === 'x' ? 'vertical' : 'horizontal'})
          </h3>
          <p class="sheet-sub">Nudge it exactly, or drag it on the drawing.</p>
          <div class="sheet-steppers">
            <button type="button" aria-label="Move cut back 1 mm" onClick={() => nudgeSelected(-1)}>
              −
            </button>
            <button type="button" aria-label="Move cut forward 1 mm" onClick={() => nudgeSelected(1)}>
              +
            </button>
          </div>
          {(() => {
            const planCut = glyphCuts.find(
              (c) => c.axis === sel.axis && Math.abs(c.atMm - sel.atAbs) < 0.6,
            );
            const override =
              sel.kind === 'manual' && sel.manualIndex !== undefined
                ? p.manualCuts[sel.manualIndex]?.connector
                : undefined;
            const choice = override ?? 'auto';
            const setConnector = (next: string) => {
              if (selLocal === null) return;
              const entry: ManualCut = {
                glyphIndex: gi,
                axis: sel.axis,
                atMm: selLocal,
                ...(next !== 'auto'
                  ? { connector: next as ManualCut['connector'] }
                  : {}),
              };
              const cuts: ManualCut[] = [...p.manualCuts];
              if (sel.kind === 'manual' && sel.manualIndex !== undefined) {
                cuts[sel.manualIndex] = entry;
              } else {
                cuts.push(entry);
                setSelected({ ...sel, kind: 'manual', manualIndex: cuts.length - 1 });
              }
              updateProject({ manualCuts: cuts });
            };
            const options: Array<{ id: string; label: string }> = [
              {
                id: 'auto',
                label: planCut
                  ? `Auto — planner picked ${CONNECTORS[planCut.connector].name}`
                  : 'Auto — planner picks',
              },
              ...(
                [
                  'bridge',
                  'flush-key',
                  'dowel',
                  'plug',
                  'tongue',
                  'dovetail',
                  'boss',
                  'none',
                ] as const
              ).map((id) => ({ id, label: CONNECTORS[id].name })),
            ];
            return (
              <>
                <p class="sheet-sub" style={{ marginTop: 14 }}>
                  Connector for this seam. Dovetail and the screw bosses only exist here —
                  the planner never picks them blind. If a connector can't be verified on
                  your letter, the kit says so and glues the seam instead.
                </p>
                <div class="chip-row" style={{ marginBottom: 12 }} role="group" aria-label="Connector for this seam">
                  {options.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      class="chip"
                      aria-pressed={choice === o.id}
                      onClick={() => setConnector(o.id)}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </>
            );
          })()}
          {sel.kind === 'manual' && sel.manualIndex !== undefined && (
            <button
              type="button"
              class="ghost-button"
              style={{ width: '100%', marginBottom: 10 }}
              onClick={() => {
                const cuts = p.manualCuts.filter((_, i) => i !== sel.manualIndex);
                updateProject({ manualCuts: cuts });
                setSelected(null);
              }}
            >
              Remove this cut
            </button>
          )}
          <BigButton blue onClick={() => setSelected(null)}>
            Done
          </BigButton>
        </div>
      )}

      <div style={{ padding: '0 4px 24px' }}>
        <BigButton onClick={() => (cutEditorOpen.value = false)}>Back to Step 2</BigButton>
      </div>
    </div>
  );
}
