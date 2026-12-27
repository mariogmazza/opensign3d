import type { ManualCut } from './planner';

const EDGE_MM = 12;
const SAME_MM = 0.6;

export function clampCutPosition(atMm: number, dimensionMm: number): number | null {
  if (!Number.isFinite(atMm) || !Number.isFinite(dimensionMm) || dimensionMm <= EDGE_MM * 2) return null;
  return Math.min(dimensionMm - EDGE_MM, Math.max(EDGE_MM, atMm));
}

/** Pin a seam once. Drag/nudge/connector edits keep the same manual entry. */
export function pinManualCut(
  existing: ManualCut[],
  desired: ManualCut,
  dimensionMm: number,
  index?: number,
): { cuts: ManualCut[]; index: number; cut: ManualCut } | null {
  const atMm = clampCutPosition(desired.atMm, dimensionMm);
  if (atMm === null) return null;
  const matches = (cut: ManualCut) => cut.glyphIndex === desired.glyphIndex && cut.axis === desired.axis;
  const editing = index !== undefined && existing[index] && matches(existing[index]!);
  const collision = existing.findIndex((cut, i) => matches(cut) && Math.abs(cut.atMm - atMm) < SAME_MM && (!editing || i !== index));
  if (editing && collision >= 0) return null;
  const target = editing ? index! : collision >= 0 ? collision : existing.length;
  const cut = { ...existing[target], ...desired, atMm };
  const cuts = [...existing];
  cuts[target] = cut;
  return { cuts, index: target, cut };
}
