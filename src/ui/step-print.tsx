import { useState } from 'preact/hooks';
import { project } from '../state/project';
import { currentAssessment, currentParts, currentPermit, building } from '../state/derived';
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

  return (
    <>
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
                <b>
                  {pt.printOrder}. {pt.name}
                </b>{' '}
                — {pt.sizeMm.map((v) => Math.round(v)).join(' × ')} mm · {pt.grams.toFixed(0)} g
                {pt.pieceNumber === 1 && pt.printOrder <= 3 ? ' · fit test first' : ''}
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
          Outdoors kit (drain holes, cable glands, face gasket) arrives with the weatherproofing
          phase — until then this stays an indoor sign, and the app won't pretend otherwise.
        </p>
      </Card>
    </>
  );
}
