import { useEffect, useRef, useState } from 'preact/hooks';
import { project } from '../state/project';
import { currentAssessment, currentParts, currentPermit, building } from '../state/derived';
import { assemblyT, reducedMotion } from '../state/preview';
import { buildPartsScene, finishFor, timelineVisibility } from '../viewport/scene-data';
import type { SceneSpec } from '../viewport/Scene3D';
import { SceneLazy } from './scene-lazy';
import { totalGrams } from '../kernel/part-set';
import { material } from '../data/materials';
import { buildKitZip, build3mf, buildStlZip, buildDxf, buildFacesSvg } from '../export/exporters';
import { Card, BigButton } from './components';

/**
 * Step 6 — Print & build (Phase 4). The kit: every piece in print
 * order with its real filament weight, and the downloads. The buttons
 * are wired to the export permit — when the gate blocks, there is no
 * permit, the buttons are disabled, and the reason showing is the
 * first red check itself. The gate is structural (checks/assess.ts):
 * the exporters refuse anything that isn't a permit.
 */
export function StepPrint() {
  const p = project.value;
  const parts = currentParts.value;
  const permit = currentPermit.value;
  const assessment = currentAssessment.value;
  const mat = material(p.material);
  const [note, setNote] = useState<string | null>(null);

  const firstError = assessment?.verdicts.find((v) => v.level === 'error');
  const blocked = !permit;
  const blockedReason = building.value
    ? 'Drafter is still building your pieces…'
    : firstError
      ? `${firstError.id} — ${firstError.message}`
      : 'The checks have not passed this design yet.';

  const slug =
    p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sign';

  const download = (filename: string, bytes: Uint8Array | string, type: string) => {
    try {
      const blob =
        typeof bytes === 'string'
          ? new Blob([bytes], { type })
          : new Blob([bytes as BlobPart], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setNote(`Saved ${filename} — it's in your downloads.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'That download was refused by the checks gate.');
    }
  };

  const ordered = parts ? [...parts].sort((a, b) => a.printOrder - b.printOrder) : [];
  const pieceCount = new Set(ordered.map((pt) => pt.pieceNumber).filter((n) => n !== null)).size;

  /* ---- §6.1 build-order step-through ---- */
  const N = ordered.length;
  const k = Math.max(0, Math.min(N, Math.round(assemblyT.value * N)));
  const [playing, setPlaying] = useState(false);
  const [dropT, setDropT] = useState(1);
  const partsRef = useRef<typeof parts>(null);
  // Any parts rebuild resets the timeline to fully assembled + paused.
  useEffect(() => {
    if (partsRef.current !== parts) {
      partsRef.current = parts;
      assemblyT.value = 1;
      setPlaying(false);
    }
  }, [parts]);
  // Playback: one part per 450ms, whole run capped at 12s, no loop.
  useEffect(() => {
    if (!playing || N === 0) return;
    const interval = Math.min(450, 12000 / N);
    const id = setInterval(() => {
      const cur = Math.round(assemblyT.value * N);
      if (cur >= N) {
        setPlaying(false);
        return;
      }
      assemblyT.value = (cur + 1) / N;
      if (cur + 1 >= N) setPlaying(false);
    }, interval);
    return () => clearInterval(id);
  }, [playing, N]);
  // Newest part drops in (+18mm Z, fade, 300ms) — instant if reduced motion.
  useEffect(() => {
    if (reducedMotion || k === 0) {
      setDropT(1);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p2 = Math.min(1, (t - t0) / 300);
      setDropT(p2);
      if (p2 < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [k]);

  const finish = finishFor(p.material);
  const partsScene =
    parts && !building.value
      ? buildPartsScene(ordered, {
          colors: p.colors,
          finish,
          focus: { kind: 'none' },
          visibleOrders: timelineVisibility(ordered, N ? k / N : 1),
          newestOrder: k > 0 ? k : null,
          dropT,
        })
      : null;
  const buildSpec: SceneSpec | null = partsScene
    ? {
        key: `build-${partsScene.buildKey}-k${k}-d${Math.round(dropT * 24)}`,
        glyphs: 'all',
        view: 'three-quarter',
        parts: partsScene,
        keyLightScale: finish.lightBoost,
      }
    : null;
  const newest = ordered.find((pt) => pt.printOrder === k);
  const buildLabel =
    N === 0
      ? 'Building your pieces…'
      : k >= N
        ? `Ready to print — ${N} parts, about ${Math.round(totalGrams(ordered))} g`
        : k === 0
          ? `Part 0 of ${N} — press play and watch it come together`
          : `Part ${k} of ${N} — ${newest?.name ?? ''}`;
  const scrubTo = (v: number) => {
    setPlaying(false);
    assemblyT.value = N ? v / N : 1;
  };

  return (
    <>
      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          Watch it come together
        </h2>
        <p class="lede">
          Your sign, assembling itself in print order — every part lands in its finished
          place.
        </p>
        <span class="honesty-chip">Exact — your real shapes</span>
        <div style={{ marginTop: 10 }}>
          <SceneLazy
            spec={buildSpec}
            label="Your sign assembling itself in print order"
            legend={['Parts appear in print order, in their finished places — piece 1 is your fit test.']}
          />
        </div>
        {blocked && <p class="scene-note">Downloads are locked — {blockedReason}</p>}
        <div class="build-controls">
          <button
            type="button"
            class="play-btn"
            aria-label={playing ? 'Pause the build' : 'Play the build'}
            onClick={() => {
              if (!playing && k >= N) assemblyT.value = 0;
              setPlaying(!playing);
            }}
          >
            {playing ? '❚❚' : '▶'}
          </button>
          <div class="build-slider">
            <input
              type="range"
              min={0}
              max={N}
              step={1}
              value={k}
              aria-label="Build progress — which part are we on"
              onInput={(e) => scrubTo(Number((e.target as HTMLInputElement).value))}
            />
          </div>
        </div>
        <p class="build-label" aria-live="polite">
          {buildLabel}
        </p>
      </Card>

      <Card>
        <h2 class="question">Print & build</h2>
        <p class="lede">
          {blocked
            ? 'The kit stays locked until every red check is fixed — go back to Step 5, the fixes are buttons.'
            : `Everything checked and ready: ${ordered.length} printable parts in ${pieceCount} pieces, about ${Math.round(totalGrams(ordered))} g of ${mat.name}. Piece 1 is your fit-test piece — print it first.`}
        </p>
        {building.value || !parts ? (
          <p class="lede">Drafter is building your pieces…</p>
        ) : (
          <ul class="num-list piece-list">
            {ordered.map((pt) => (
              <li key={pt.id}>
                <button
                  type="button"
                  class="piece-rowbtn"
                  aria-label={`Show the build up to part ${pt.printOrder}: ${pt.name}`}
                  onClick={() => scrubTo(pt.printOrder)}
                >
                  <b>
                    {pt.printOrder}. {pt.name}
                  </b>{' '}
                  — {pt.sizeMm.map((v) => Math.round(v)).join(' × ')} mm · {pt.grams.toFixed(0)} g
                  {pt.pieceNumber === 1 && pt.printOrder <= 3 ? ' · fit test first' : ''}
                </button>
              </li>
            ))}
          </ul>
        )}
        {blocked && (
          <div class="check-row error" style={{ marginTop: 12 }}>
            <p>✕ Downloads locked — {blockedReason}</p>
          </div>
        )}
        {note && (
          <div class="check-row ready" style={{ marginTop: 12 }}>
            <p>{note}</p>
          </div>
        )}
      </Card>

      <Card>
        <h2 class="question" style={{ fontSize: 22 }}>
          Downloads
        </h2>
        <p class="lede">
          The kit has everything: the pieces, the assembly map, assembly.json, and the build
          cards in order. The single files are there if your slicer prefers them.
        </p>
        <div style={{ display: 'grid', gap: 12 }}>
          <BigButton
            disabled={blocked}
            onClick={() => permit && download(`${slug}-kit.zip`, buildKitZip(permit), 'application/zip')}
          >
            Download the full print kit (ZIP)
          </BigButton>
          <BigButton
            disabled={blocked}
            onClick={() => permit && download(`${slug}.3mf`, build3mf(permit), 'model/3mf')}
          >
            3MF — all pieces, named, in print order
          </BigButton>
          <BigButton
            disabled={blocked}
            onClick={() => permit && download(`${slug}-stl.zip`, buildStlZip(permit), 'application/zip')}
          >
            STL — one file per piece (ZIP)
          </BigButton>
          <div class="chip-row">
            <button
              type="button"
              class="chip"
              disabled={blocked}
              onClick={() => permit && download('faces.dxf', buildDxf(permit), 'application/dxf')}
            >
              Face outlines (DXF)
            </button>
            <button
              type="button"
              class="chip"
              disabled={blocked}
              onClick={() => permit && download('faces.svg', buildFacesSvg(permit), 'image/svg+xml')}
            >
              Face outlines (SVG)
            </button>
          </div>
        </div>
        <p class="lede" style={{ marginTop: 14 }}>
          {p.environment === 'indoor'
            ? 'This is an indoor sign — no weather kit in the box. Switch the sign to a sheltered or open-weather home at Step 4 and the drains, gland and gasket are built into the shapes.'
            : `This sign carries its weather kit in the shapes: ${permit ? permit.kernel.weather.reduce((s, o) => s + o.drainsApplied, 0) : '…'} weep holes, the cable gland boss, and the face gasket cords are all in the part list above.`}
        </p>
      </Card>

      {permit && permit.power.lit && (
        <Card>
          <h2 class="question" style={{ fontSize: 22 }}>
            The buy list
          </h2>
          <p class="lede">
            What the kit can't print — the same list that's in START-HERE.txt, from the wiring
            plan the checks approved.
          </p>
          <ul class="num-list">
            {permit.power.partsList.map((i) => (
              <li key={i.label}>
                <b>{i.label}</b> — {i.qty}
                {i.note ? ` · ${i.note}` : ''}
              </li>
            ))}
            {p.environment !== 'indoor' && permit.weather.glandGlyphIndex != null && (
              <li>
                <b>Cable gland M12×1.5 / PG7</b> — 1 · for the printed boss on letter{' '}
                {permit.layout.glyphs[permit.weather.glandGlyphIndex]?.char ?? ''}
              </li>
            )}
            {p.environment !== 'indoor' && (
              <li>
                <b>Neutral-cure silicone / MS-polymer sealant</b> — 1 tube · for the inside seam
                beads (never acetoxy near electronics)
              </li>
            )}
            {(() => {
              const bossSeams = permit.kernel.connectorOutcomes.filter(
                (o) => o.connector === 'boss' && o.applied,
              ).length;
              return bossSeams > 0 ? (
                <li>
                  <b>M3 heat-set inserts + M3 × 12 socket screws</b> — {bossSeams} pair
                  {bossSeams > 1 ? 's' : ''} · one pair per screw-boss seam (the reversible
                  joints on your assembly map)
                </li>
              ) : null;
            })()}
          </ul>
        </Card>
      )}
    </>
  );
}
