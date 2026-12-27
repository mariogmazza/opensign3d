import { useRef, useState } from 'preact/hooks';
import { project, updateProject } from '../state/project';
import { currentLayout, currentPlan } from '../state/derived';
import { cutEditorOpen } from '../state/ui';
import { ringsToSvgPath } from '../text-layout/layout';
import { CONNECTORS, type ManualCut } from '../splitting/planner';
import { clampCutPosition, pinManualCut } from '../splitting/edit-cut';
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
  const dragRef = useRef<DragState | null>(null);
  const dragStart = useRef(0);
  const [selected, setSelected] = useState<DragState | null>(null);
  const guide = useRef<HTMLVideoElement>(null);
  const [watching, watch] = useState(false);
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

  const commitCut = (d: DragState, connector?: ManualCut['connector'], changeConnector = false) => {
    const min = d.axis === 'x' ? glyph.minX : glyph.minY;
    const desired: ManualCut = {
      glyphIndex: gi, axis: d.axis, atMm: d.atAbs - min,
      ...(changeConnector ? { connector } : {}),
    };
    const result = pinManualCut(project.value.manualCuts, desired, d.axis === 'x' ? glyph.widthMm : glyph.heightMm,
      d.kind === 'manual' ? d.manualIndex : undefined);
    if (!result) return;
    updateProject({ manualCuts: result.cuts });
    setSelected({ ...d, kind: 'manual', manualIndex: result.index, atAbs: min + result.cut.atMm });
  };

  const onPointerDown = (e: PointerEvent, d: Omit<DragState, 'pointerId'>) => {
    if (e.pointerType === 'touch' && penActive.current) return;
    if (dragRef.current) {
      if (e.pointerType !== 'pen') return;
      // A pen can supersede a resting touch without saving that touch.
    }
    if (e.pointerType === 'pen') penActive.current = true;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const nd = { ...d, pointerId: e.pointerId };
    dragStart.current = nd.atAbs;
    dragRef.current = nd;
    setDrag(nd);
    setSelected(nd);
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const mm = toMm(e);
    if (!mm) return;
    const local = clampCutPosition(d.axis === 'x' ? mm.x : mm.y,
      d.axis === 'x' ? glyph.widthMm : glyph.heightMm);
    if (local === null) return;
    const atAbs = (d.axis === 'x' ? glyph.minX : glyph.minY) + local;
    dragRef.current = { ...d, atAbs };
    setDrag(dragRef.current);
  };

  const endDrag = (e: PointerEvent, cancelled = false) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    if (e.pointerType === 'pen') penActive.current = false;
    // Tap selects; only genuine movement pins. Cancellation never saves.
    if (!cancelled && Math.abs(d.atAbs - dragStart.current) >= 0.6) commitCut(d);
    dragRef.current = null;
    setDrag(null);
  };

  const cutSelection = (cut: (typeof glyphCuts)[number]): Omit<DragState, 'pointerId'> => {
    const local = cut.atMm - (cut.axis === 'x' ? glyph.minX : glyph.minY);
    const pinned = manualForGlyph.find(({ mc }) => mc.axis === cut.axis && Math.abs(mc.atMm - local) < 0.6);
    return { kind: pinned ? 'manual' : 'auto', cutId: cut.id, manualIndex: pinned?.i,
      axis: cut.axis, glyphIndex: gi, atAbs: cut.atMm };
  };

  const sel = selected;
  const selLocal = sel && sel.glyphIndex === gi
    ? sel.atAbs - (sel.axis === 'x' ? glyph.minX : glyph.minY) : null;

  const nudgeSelected = (delta: number) => {
    if (!sel || selLocal === null) return;
    commitCut({ ...sel, atAbs: sel.atAbs + delta });
  };

  const addCut = (axis: 'x' | 'y') => {
    const min = axis === 'x' ? glyph.minX : glyph.minY;
    const size = axis === 'x' ? glyph.widthMm : glyph.heightMm;
    commitCut({ kind: 'auto', axis, glyphIndex: gi, atAbs: min + size / 2, pointerId: -1 });
  };

  return (
    <div class="cut-editor" role="dialog" aria-label="Adjust the cuts">
      <Card>
        <h2 class="question">Adjust the cuts</h2>
        <p class="lede">
          Tap a cut to select it, then drag or use the position buttons. Amber cuts are automatic;
          moving one pins it in green. The planner still checks every piece against your printer.
        </p>
        <details class="cut-help" onToggle={e=>{
          if(!e.currentTarget.open) guide.current?.pause();
          else e.currentTarget.scrollIntoView({block:"start"});
        }}>
          <summary>How do I move a cut?</summary>
          <video ref={guide} muted playsInline preload="metadata"
            aria-label="Sample letter H. Touch the amber line, drag it, then release to pin it in green."
            onPlay={()=>watch(true)} onPause={()=>watch(false)} onEnded={()=>watch(false)}>
            <source src={import.meta.env.BASE_URL+'cut-guide.webm'} type="video/webm" />
            <source src={import.meta.env.BASE_URL+'cut-guide.mp4'} type="video/mp4" />
          </video>
          <button type="button" class="chip" onClick={()=>{
            const video=guide.current;
            if(video?.paused) void video.play().catch(()=>watch(false));
            else video?.pause();
          }}>{watching?'Pause example':'Play example · 5 sec'}</button>
          <p>On your letter, drag the dashed line and release. Green means pinned. For a precise cut, tap its position below the drawing and use − or + to move 1 mm.</p>
        </details>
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
            <span>Move the cut — letter {glyph.char}</span>
            <span>to scale</span>
          </div>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${glyph.widthMm} ${glyph.heightMm}`}
            style={{ touchAction: 'none', width: '100%' }}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => endDrag(e)}
            onPointerCancel={(e) => endDrag(e, true)}
            onLostPointerCapture={(e) => endDrag(e, true)}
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
              fill="rgba(46,124,246,0.08)"
              fill-rule="evenodd"
              stroke="#2E7CF6"
              stroke-width={Math.max(0.8, glyph.heightMm * 0.008)}
            />
            {glyphCuts.map((cut) => {
              const selection = cutSelection(cut);
              const atAbs = drag?.cutId === cut.id ? drag.atAbs : cut.atMm;
              const local = cut.axis === 'x' ? atAbs - glyph.minX : atAbs - glyph.minY;
              const isManual = selection.kind === 'manual';
              const common = {
                onPointerDown: (e: PointerEvent) => onPointerDown(e, selection),
                style: { touchAction: 'none' as const, cursor: 'grab' },
              };
              return cut.axis === 'x' ? (
                <g key={cut.id} {...common}>
                  <line x1={local} y1={0} x2={local} y2={glyph.heightMm} stroke="transparent" vector-effect="non-scaling-stroke" stroke-width={48} />
                  <line
                    x1={local}
                    y1={0}
                    x2={local}
                    y2={glyph.heightMm}
                    stroke={isManual ? '#1FA97A' : '#E8A100'}
                    stroke-width={Math.max(1.4, glyph.heightMm * 0.012)}
                    stroke-dasharray={`${glyph.heightMm * 0.05} ${glyph.heightMm * 0.035}`}
                  />
                  <circle cx={local} cy={glyph.heightMm / 2} r={Math.max(6, glyph.heightMm * 0.05)} fill="#FFF3D6" stroke={isManual ? '#1FA97A' : '#E8A100'} />
                  <text x={local} y={glyph.heightMm / 2 + 3} text-anchor="middle" font-size={Math.max(7, glyph.heightMm * 0.045)} fill="#21303E" font-family="var(--font-mono)">
                    {CONNECTORS[cut.connector].code}
                  </text>
                </g>
              ) : (
                <g key={cut.id} {...common}>
                  <line x1={0} y1={glyph.heightMm - local} x2={glyph.widthMm} y2={glyph.heightMm - local} stroke="transparent" vector-effect="non-scaling-stroke" stroke-width={48} />
                  <line
                    x1={0}
                    y1={glyph.heightMm - local}
                    x2={glyph.widthMm}
                    y2={glyph.heightMm - local}
                    stroke={isManual ? '#1FA97A' : '#E8A100'}
                    stroke-width={Math.max(1.4, glyph.heightMm * 0.012)}
                    stroke-dasharray={`${glyph.heightMm * 0.05} ${glyph.heightMm * 0.035}`}
                  />
                  <circle cx={glyph.widthMm / 2} cy={glyph.heightMm - local} r={Math.max(6, glyph.heightMm * 0.05)} fill="#FFF3D6" stroke={isManual ? '#1FA97A' : '#E8A100'} />
                  <text x={glyph.widthMm / 2} y={glyph.heightMm - local + 3} text-anchor="middle" font-size={Math.max(7, glyph.heightMm * 0.045)} fill="#21303E" font-family="var(--font-mono)">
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

        {glyphCuts.length > 0 && <div class="chip-row" style={{ marginTop: 10 }} role="group" aria-label="Select a cut">
          {glyphCuts.map((cut) => <button type="button" class="chip" key={cut.id}
            aria-pressed={sel?.axis === cut.axis && Math.abs(sel.atAbs - cut.atMm) < 0.6}
            onClick={() => setSelected({ ...cutSelection(cut), pointerId: -1 })}>
            {cut.axis === 'x' ? 'Vertical' : 'Horizontal'} · {Math.round(cut.atMm - (cut.axis === 'x' ? glyph.minX : glyph.minY))} mm
          </button>)}
        </div>}
        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          <button
            type="button"
            class="ghost-button"
            disabled={glyph.widthMm <= 24}
            onClick={() => addCut('x')}
          >
            + Add a vertical cut
          </button>
          <button
            type="button"
            class="ghost-button"
            disabled={glyph.heightMm <= 24}
            onClick={() => addCut('y')}
          >
            + Add a horizontal cut
          </button>
          {p.manualCuts.length > 0 && (
            <button
              type="button"
              class="ghost-button"
              onClick={() => { updateProject({ manualCuts: [] }); setSelected(null); }}
            >
              Clear my cuts
            </button>
          )}
        </div>
      </Card>

      {sel && selLocal !== null && (
        <div class="sheet cut-sheet" role="dialog" aria-label="Cut position">
          <h3>
            Cut at {Math.round(selLocal)} mm ({sel.axis === 'x' ? 'vertical' : 'horizontal'})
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
              commitCut(sel, next === 'auto' ? undefined : next as ManualCut['connector'], true);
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
