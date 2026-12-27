import type { SplitPlan } from '../splitting/planner';

/** shelfPack — the bed shelf-packing algorithm, in its own module
 *  (Wave 8C bundle diet: scene-data imports it without pulling the
 *  BedPlate component into the initial bundle; bedplate.tsx
 *  re-exports it so the §0.6 home/API is unchanged). */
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
