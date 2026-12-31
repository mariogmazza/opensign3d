import { useEffect, useRef, useState } from 'preact/hooks';
import { project } from '../state/project';
import {
  currentAssessment,
  currentDisplay,
  currentLayout,
  currentLed,
  currentParts,
  currentPermit,
  currentPlan,
  currentPower,
  currentWeather,
  building,
} from '../state/derived';
import { openPresent } from './present-launch';
import { assemblyT, reducedMotion, stageFocus } from '../state/preview';
import {
  buildPartsScene,
  buyItemAnchor,
  cutPlanes,
  finishFor,
  stripPointLayer,
  timelineVisibility,
  weatherScene,
  wiringScene,
  type BuyItemKey,
} from '../viewport/scene-data';
import { ledProduct } from '../led/products';
import type { SceneSpec } from '../viewport/Scene3D';
import { SceneLazy } from './scene-lazy';
import { totalGrams } from '../kernel/part-set';
import { material } from '../data/materials';
import { buildKitZip, build3mf, buildStlZip, buildDxf, buildFacesSvg } from '../export/exporters';
import { BigButton } from './components';
import { FixButtons } from './fix-buttons';
import { goToStep } from '../state/ui';
import './studio-output.css';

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
  // Wave 8C buy-list UI (chips + tappable rows) rides the lazy minis chunk.
  const [m8, setM8] = useState<typeof import('./minis8c') | null>(null);
  useEffect(() => {
    let live = true;
    void import('./minis8c').then((m) => {
      if (live) setM8(m);
    });
    return () => {
      live = false;
    };
  }, []);

  const errors = assessment?.verdicts.filter((v) => v.level === 'error') ?? [];
  const blocked = !permit;
  const blockedReason = building.value
    ? 'Building print parts…'
    : 'Print checks are pending.';

  const slug =
    p.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'sign';

  const download = (filename: string, bytes: Uint8Array | string, type: string) => {
    try {
      const blob =
        typeof bytes === 'string' ? new Blob([bytes], { type }) : new Blob([bytes as BlobPart], { type });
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

  /* ---- §6.2 buy-list anchors: tap an item, see where it goes ---- */
  const led = currentLed.value;
  const power = currentPower.value;
  const weather = currentWeather.value;
  const plan = currentPlan.value;
  const assemblyPanel = useRef<HTMLDetailsElement>(null);
  const [assemblyOpen, setAssemblyOpen] = useState(false);
  const [anchorKey, setAnchorKey] = useState<BuyItemKey | null>(null);
  const anchorCtx = { power, led, weather, parts, plan };
  const anchor = anchorKey ? buyItemAnchor(anchorKey, anchorCtx) : null;
  const toggleAnchor = (key: BuyItemKey) => {
    const next = anchorKey === key ? null : key;
    setAnchorKey(next);
    if (!next) {
      stageFocus.value = { kind: 'none' };
      return;
    }
    const a = buyItemAnchor(key, anchorCtx);
    if (assemblyPanel.current) {
      assemblyPanel.current.open = true;
      assemblyPanel.current.scrollIntoView({ block: "center" });
    }
    if (!a) return;
    stageFocus.value =
      a.focusKind === 'psu'
        ? { kind: 'psu' }
        : a.focusKind === 'glyph'
          ? { kind: 'glyph', glyphIndex: a.glyphIndex! }
          : a.focusKind === 'parts'
            ? { kind: 'parts', partIds: a.partIds! }
            : { kind: 'none' };
  };
  const anchorFocus =
    anchor?.focusKind === 'parts'
      ? ({ kind: 'parts', partIds: anchor.partIds! } as const)
      : anchor?.focusKind === 'glyph'
        ? ({ kind: 'glyph', glyphIndex: anchor.glyphIndex! } as const)
        : ({ kind: 'none' } as const);
  const partsScene =
    parts && !building.value
      ? buildPartsScene(ordered, {
          colors: p.colors,
          finish,
          focus: anchor ? anchorFocus : { kind: 'none' },
          dimOpacity: anchorKey === 'seams' ? 0.4 : 0.15,
          faceLifted: anchorKey === 'strip',
          visibleOrders: anchor ? null : timelineVisibility(ordered, N ? k / N : 1),
          newestOrder: anchor ? null : k > 0 ? k : null,
          dropT,
        })
      : null;
  // Anchors that need stage overlays (wiring, gland, cuts, strip
  // points) ride a fresh stage build — same parts data, no kernel.
  const overlayAnchor =
    anchorKey === 'psu' ||
    anchorKey === 'strip' ||
    anchorKey === 'gland' ||
    anchorKey === 'fuses' ||
    anchorKey === 'seams';
  if (partsScene && overlayAnchor) partsScene.buildKey += `-ov${anchorKey}`;
  const stripPts =
    anchorKey === 'strip' && led
      ? stripPointLayer(
          led.glyphs,
          ledProduct(p.ledProductId),
          p.depthMm,
          material(p.material).adhesion.baseMinMm,
        )
      : null;
  const anchorWiring =
    (anchorKey === 'psu' || anchorKey === 'fuses') && power && led
      ? wiringScene(power, led.glyphs, weather?.glandGlyphIndex ?? null, p.depthMm, p.psuLocation)
      : null;
  const buildSpec: SceneSpec | null = partsScene
    ? {
        key: `build-${partsScene.buildKey}-a${anchorKey ?? 'none'}-k${anchor ? 'all' : k}-d${Math.round(dropT * 24)}`,
        glyphs: 'all',
        view: anchor ? anchor.view : 'three-quarter',
        parts: partsScene,
        keyLightScale: finish.lightBoost,
        wiring: anchorWiring,
        wiringOpacity: anchorKey === 'psu' ? 0.25 : 1,
        psuDimmed: anchorKey === 'fuses',
        psuPulseSeq: anchorKey === 'psu' ? 1 : undefined,
        weather: anchorKey === 'gland' && weather && led ? weatherScene(weather, led.glyphs) : null,
        cuts:
          anchorKey === 'seams' && plan && currentLayout.value
            ? cutPlanes(plan, currentLayout.value.glyphs)
            : null,
        depthMm: p.depthMm,
        stripPoints: stripPts,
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
      <section class="studio-output-section output-review" aria-labelledby="print-ready-heading">
        <h2 class="output-heading" id="print-ready-heading">
          {permit ? 'Ready to print' : building.value ? 'Checking print readiness' : 'Print checks'}
        </h2>
        {permit ? (
          <>
            <dl class="output-stats">
              <div><dt>Pieces</dt><dd>{pieceCount}</dd></div>
              <div><dt>Filament</dt><dd>≈ {Math.round(totalGrams(ordered))} g</dd></div>
              <div><dt>Material</dt><dd>{mat.name}</dd></div>
            </dl>
            <p class="output-note">Print piece 1 first to check the fit.</p>
          </>
        ) : errors.length > 0 && !building.value ? (
          <ul class="output-checks">
            {errors.map((verdict, index) => (
              <li key={`${verdict.id}-${index}`} class="output-status error">
                <span>{verdict.message.replace('Step 1', 'Design')}</span>
                <div class="output-actions">
                  <FixButtons verdict={verdict} />
                  {!verdict.fix && <button type="button" class="chip" onClick={() => goToStep(verdict.step)}>
                    Open {(['Design', 'Split', 'Light', 'Place', 'Look', 'Review'] as const)[verdict.step - 1]}
                  </button>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status">{blockedReason}</p>
        )}
        <div class="output-actions">
          <BigButton
            disabled={blocked}
            onClick={() => permit && download(`${slug}-kit.zip`, buildKitZip(permit), 'application/zip')}
          >
            Download full print kit (ZIP)
          </BigButton>
          <button
            class="ghost-button output-present"
            type="button"
            disabled={building.value || !currentDisplay.value}
            onClick={openPresent}
          >
            Present my sign
          </button>
          {note && <p role="status">{note}</p>}
          <details>
            <summary>More formats · 3MF, STL, DXF, SVG</summary>
            <BigButton
              disabled={blocked}
              onClick={() => permit && download(`${slug}.3mf`, build3mf(permit), 'model/3mf')}
            >
              Download 3MF
            </BigButton>
            <BigButton
              disabled={blocked}
              onClick={() => permit && download(`${slug}-stl.zip`, buildStlZip(permit), 'application/zip')}
            >
              Download STL files (ZIP)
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
          </details>
        </div>
        {p.environment !== 'indoor' && permit && <p class="output-note">
          Weather kit included · {permit.kernel.weather.reduce((sum, feature) => sum + feature.drainsApplied, 0)} weep holes, cable gland and face gaskets.
        </p>}
      </section>

      {permit && permit.power.lit && (
        <details class="studio-output-disclosure">
          <summary>Buy list</summary>
          {m8 && (
            <m8.BuyRows
              permit={permit}
              env={p.environment}
              ctx={anchorCtx}
              active={anchorKey}
              onToggle={toggleAnchor}
            />
          )}
        </details>
      )}
      <details
        class="studio-output-disclosure"
        ref={assemblyPanel}
        onToggle={(e) => setAssemblyOpen(e.currentTarget.open)}
      >
        <summary>View assembly cards</summary>
        <ol class="build-steps">
          <li>Print piece 1 and check the fit.</li>
          <li>Match the numbered parts on the assembly map.</li>
          {permit?.power.lit && <li>Follow the wiring plan before closing the faces.</li>}
          <li>Fit the faces and check the finished sign.</li>
        </ol>
        <section aria-labelledby="assembly-heading">
          <h3 class="output-heading" id="assembly-heading">Watch it come together</h3>
          {p.lightingMode !== 'none' && m8 && (
            <m8.BuyFocusChips
              ctx={anchorCtx}
              active={anchorKey}
              onToggle={toggleAnchor}
              fuseNote={
                anchorKey === 'fuses' && permit
                  ? (permit.power.partsList.find((i) => i.label.toLowerCase().includes('fuse'))?.note ?? '')
                  : ''
              }
            />
          )}
          {assemblyOpen && <div style={{ marginTop: 10 }}>
            <SceneLazy
              spec={buildSpec}
              label="Your sign assembling itself in print order"
              legend={['Parts appear in print order, in their finished places — piece 1 is your fit test.']}
            />
          </div>}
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
        </section>
      </details>
      <details class="studio-output-disclosure">
        <summary>Print order and part dimensions</summary>
        {building.value || !parts ? (
          <p class="output-note">Building print parts…</p>
        ) : (
          <ul class="num-list piece-list">
            {ordered.map((pt) => (
              <li key={pt.id}>
                <button
                  type="button"
                  class="piece-rowbtn"
                  aria-label={`Show the build up to part ${pt.printOrder}: ${pt.name}`}
                  onClick={() => {
                    scrubTo(pt.printOrder);
                    if (assemblyPanel.current) {
                      assemblyPanel.current.open = true;
                      assemblyPanel.current.scrollIntoView({ block: 'start' });
                    }
                  }}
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
      </details>
    </>
  );
}
