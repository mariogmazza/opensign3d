import { useState } from 'preact/hooks';
import type { TextLayoutResult } from '../text-layout/layout';
import { ringsToSvgPath } from '../text-layout/layout';
import type { SplitPlan } from '../splitting/planner';
import { CONNECTORS } from '../splitting/planner';
import type { Printer } from '../data/printers';
import { usableBed } from '../data/printers';

/**
 * BedPlate — the C-style blueprint plate for Step 2. Two drawings in one:
 * the sign as an assembly map (glyph outlines, cut lines, piece numbers,
 * connector markers) and the pieces shelf-packed onto true-scale bed
 * bands, so "it fits" is something you SEE, not something you trust.
 */

export interface PackedPiece {
  number: number;
  x: number;
  y: number;
  w: number;
  h: number;
  band: number;
  isFitTest: boolean;
}

/** Exported (Wave 8 §0.6/§2.2) so the 3D bed scene packs pieces with
 *  exactly the same algorithm as this flat plate — they never disagree. */
export function shelfPack(
  plan: SplitPlan,
  usable: { x: number; y: number },
): { packed: PackedPiece[]; bands: number } {
  const packed: PackedPiece[] = [];
  let band = 0;
  let cx = 0;
  let cy = 0;
  let rowH = 0;
  const sorted = [...plan.pieces].sort((a, b) => a.number - b.number);
  for (const piece of sorted) {
    const w = piece.rotated ? piece.heightMm : piece.widthMm;
    const h = piece.rotated ? piece.widthMm : piece.heightMm;
    if (cx + w > usable.x + 1e-9) {
      cx = 0;
      cy += rowH;
      rowH = 0;
    }
    if (cy + h > usable.y + 1e-9) {
      band += 1;
      cx = 0;
      cy = 0;
      rowH = 0;
    }
    packed.push({ number: piece.number, x: cx, y: cy, w, h, band, isFitTest: piece.isFitTest });
    cx += w;
    rowH = Math.max(rowH, h);
  }
  return { packed, bands: band + 1 };
}

export function BedPlate(props: {
  layout: TextLayoutResult | null;
  plan: SplitPlan | null;
  printer: Printer;
  note?: preact.ComponentChildren;
}) {
  const { layout, plan, printer } = props;
  const usable = usableBed(printer);
  if (!layout || !plan) {
    return (
      <div class="plate">
        <div class="plate-head">
          <span>Your sign in pieces</span>
          <span>to scale</span>
        </div>
        <p class="plate-note">Building…</p>
      </div>
    );
  }
  const { packed, bands } = shelfPack(plan, usable);
  // Phone first: the packed bed bands make this plate endless, so on a
  // narrow screen they hide behind a disclosure (the assembly map above
  // is the point of the plate). Tablets have the room — start expanded.
  const [bedOpen, setBedOpen] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 760,
  );
  const bandGap = 26;
  const mapW = Math.max(layout.widthMm, 1);
  const mapH = Math.max(layout.heightMm, 1);
  const bedW = usable.x;
  const bedTotalH = bands * usable.y + (bands - 1) * bandGap;
  // One shared scale so the map and the bed stay honest relative to each other.
  const totalW = Math.max(mapW, bedW) + 8;
  const mapY = 8;
  const bedY = mapY + mapH + 46;
  const totalH = bedOpen ? bedY + bedTotalH + 34 : bedY + 16;

  const glyphOf = (n: number) => layout.glyphs[plan.pieces.find((p) => p.number === n)?.glyphIndex ?? 0];

  return (
    <>
    <div class="plate">
      <div class="plate-head">
        <span>How the pieces join + the bed</span>
        <span>to scale</span>
      </div>
      <svg
        viewBox={`0 0 ${totalW} ${totalH}`}
        role="img"
        aria-label={`Assembly map: your sign in ${plan.pieces.length} numbered pieces, packed onto ${bands} bed load${bands > 1 ? 's' : ''} of the ${printer.name}`}
      >
        {/* assembly map: glyph outlines + cut lines + numbers */}
        <g transform={`translate(4 ${mapY})`}>
          <path
            d={ringsToSvgPath(layout.rings, layout.heightMm)}
            fill="rgba(46,124,246,0.08)"
            fill-rule="evenodd"
            stroke="#2E7CF6"
            stroke-width={Math.max(0.8, mapH * 0.006)}
          />
          {plan.cuts.map((cut) => {
            const g = layout.glyphs[cut.glyphIndex]!;
            const x = cut.axis === 'x' ? cut.atMm : g.minX;
            const y = cut.axis === 'y' ? layout.heightMm - cut.atMm : layout.heightMm - (g.minY + g.heightMm);
            const x2 = cut.axis === 'x' ? cut.atMm : g.minX + g.widthMm;
            const y2 = cut.axis === 'y' ? layout.heightMm - cut.atMm : layout.heightMm - g.minY;
            return (
              <g key={cut.id}>
                <line
                  x1={x}
                  y1={y}
                  x2={x2}
                  y2={y2}
                  stroke="#E8A100"
                  stroke-width={Math.max(1.2, mapH * 0.01)}
                  stroke-dasharray={`${mapH * 0.05} ${mapH * 0.035}`}
                />
                <circle
                  cx={cut.axis === 'x' ? cut.atMm : g.minX + g.widthMm / 2}
                  cy={cut.axis === 'y' ? layout.heightMm - cut.atMm : layout.heightMm - (g.minY + g.heightMm / 2)}
                  r={Math.max(7, mapH * 0.055)}
                  fill="#FFF3D6"
                  stroke="#E8A100"
                  stroke-width="1.2"
                />
                <text
                  x={cut.axis === 'x' ? cut.atMm : g.minX + g.widthMm / 2}
                  y={(cut.axis === 'y' ? layout.heightMm - cut.atMm : layout.heightMm - (g.minY + g.heightMm / 2)) + Math.max(3, mapH * 0.02)}
                  text-anchor="middle"
                  font-family="var(--font-mono)"
                  font-size={Math.max(8, mapH * 0.05)}
                  fill="#7A5B00"
                >
                  {CONNECTORS[cut.connector].code}
                </text>
              </g>
            );
          })}
          {plan.pieces.map((piece) => {
            const g = layout.glyphs[piece.glyphIndex]!;
            const cx = g.minX + piece.rect.x0 + piece.widthMm / 2;
            const cy = layout.heightMm - (g.minY + piece.rect.y0 + piece.heightMm / 2);
            return (
              <g key={piece.number}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={Math.max(8, mapH * 0.06)}
                  fill={piece.isFitTest ? '#FFC53D' : '#2E7CF6'}
                  stroke="#FFFFFF"
                  stroke-width="1"
                />
                <text
                  x={cx}
                  y={cy + Math.max(3, mapH * 0.022)}
                  text-anchor="middle"
                  font-family="var(--font-mono)"
                  font-weight="700"
                  font-size={Math.max(8, mapH * 0.055)}
                  fill={piece.isFitTest ? '#21303E' : '#FFFFFF'}
                >
                  {piece.number}
                </text>
              </g>
            );
          })}
        </g>

        {/* width dimension under the map — tappable (handled by parent) */}
        <text
          x={4}
          y={mapY + mapH + 26}
          font-family="var(--font-mono)"
          font-size={Math.max(10, mapH * 0.07)}
          fill="#1B5FD9"
        >
          SIGN {Math.round(layout.widthMm)} × {Math.round(layout.heightMm)} MM · {plan.pieces.length} PIECE
          {plan.pieces.length === 1 ? '' : 'S'}
        </text>

        {/* bed bands with packed pieces at true scale (disclosure) */}
        {!bedOpen && (
          <text
            x={4}
            y={bedY + 4}
            font-family="var(--font-mono)"
            font-size={Math.max(9, mapH * 0.06)}
            fill="#71808E"
          >
            BED: {bands} LOAD{bands > 1 ? 'S' : ''} ON THE {printer.name.toUpperCase()} — PIECES PACKED AT TRUE SCALE BELOW
          </text>
        )}
        {bedOpen && Array.from({ length: bands }, (_, b) => (
          <g key={b} transform={`translate(4 ${bedY + b * (usable.y + bandGap)})`}>
            <rect
              x={0}
              y={0}
              width={usable.x}
              height={usable.y}
              fill="rgba(46,124,246,0.05)"
              stroke="#2E7CF6"
              stroke-width="1.2"
              stroke-dasharray="6 4"
            />
            <text
              x={0}
              y={-6}
              font-family="var(--font-mono)"
              font-size={Math.max(9, mapH * 0.06)}
              fill="#71808E"
            >
              BED LOAD {b + 1} — {printer.name.toUpperCase()} {Math.round(usable.x)} × {Math.round(usable.y)} MM USABLE
            </text>
            {packed
              .filter((pp) => pp.band === b)
              .map((pp) => (
                <g key={pp.number}>
                  <rect
                    x={pp.x}
                    y={pp.y}
                    width={pp.w}
                    height={pp.h}
                    fill={pp.isFitTest ? 'rgba(255,197,61,0.35)' : 'rgba(46,124,246,0.12)'}
                    stroke={pp.isFitTest ? '#B97E00' : '#2E7CF6'}
                    stroke-width="1"
                  />
                  <text
                    x={pp.x + pp.w / 2}
                    y={pp.y + pp.h / 2 + Math.max(3, mapH * 0.02)}
                    text-anchor="middle"
                    font-family="var(--font-mono)"
                    font-weight="700"
                    font-size={Math.max(9, Math.min(16, pp.h * 0.3))}
                    fill="#21303E"
                  >
                    {pp.number}
                    {pp.isFitTest ? ' ★' : ''}
                  </text>
                  <title>{`Piece ${pp.number} (${glyphOf(pp.number)?.char ?? ''}) ${Math.round(pp.w)} × ${Math.round(pp.h)} mm`}</title>
                </g>
              ))}
          </g>
        ))}
        {bedOpen && (
          <text
            x={4}
            y={bedY + bedTotalH + 22}
            font-family="var(--font-mono)"
            font-size={Math.max(9, mapH * 0.06)}
            fill="#0D7A5F"
          >
            ★ PIECE 1 = FIT-TEST FIRST — EVERY PIECE FITS THIS BED
          </text>
        )}
      </svg>
      {props.note ? <p class="plate-note">{props.note}</p> : null}
    </div>
      <button
        type="button"
        class="bed-toggle"
        aria-expanded={bedOpen}
        onClick={() => setBedOpen(!bedOpen)}
      >
        {bedOpen ? '▴ Hide the bed loads' : '▾ See how each piece sits on the bed'}
      </button>
    </>
  );
}
