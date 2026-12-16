import {flatPartFit, planPrintParts} from './print-plan.js';

const MAX_CUTS = 12;
// Avoid claiming a meaningful stagger for a near-coincident seam.
const MIN_OFFSET = 3;
function segment(cut) {
  if (cut.axis === 'X') return [[cut.at, cut.span?.[0] - 0.01], [cut.at, cut.span?.[1] + 0.01]];
  if (cut.axis === 'Y') return [[cut.span?.[0] - 0.01, cut.at], [cut.span?.[1] + 0.01, cut.at]];
  return [cut.start, cut.end];
}
function line(cut) {
  const points = segment(cut);
  if (!points.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return null;
  const [start, end] = points;
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  if (length < 0.1) return null;
  const normal = [(start[1] - end[1]) / length, (end[0] - start[0]) / length];
  // Use a stable normal direction even if a user drew a line backward.
  if (normal[0] < 0 || (normal[0] === 0 && normal[1] < 0)) normal.forEach((n,i) => { normal[i] = -n; });
  const at = start[0] * normal[0] + start[1] * normal[1];
  return {start, end, normal, at};
}

/** Yield a bounded, deterministic set of candidate manual cut layouts.
 * Oblique seams may cross; avoid coincident parallel seams, not all crossings.
 */
export function* staggerFrontCuts(bodyCuts) {
  if (!Array.isArray(bodyCuts) || !bodyCuts.length || bodyCuts.length > MAX_CUTS) return;
  const lines = bodyCuts.map(line);
  if (!lines.every(Boolean)) return;
  for (const distance of [12, 8, 5, MIN_OFFSET]) {
    for (const direction of [1, -1, ...(lines.length > 1 ? [2, -2] : [])]) {
      const moves = lines.map((row, i) => direction === 1 || direction === -1
        ? distance * direction : distance * Math.sign(direction) * (i % 2 === 0 ? 1 : -1));
      const coincident = lines.some((row,i) => lines.some(other =>
        Math.abs(row.normal[0]*other.normal[1] - row.normal[1]*other.normal[0]) < 1e-7 &&
        Math.abs(row.at + moves[i] - other.at) < MIN_OFFSET - 1e-7));
      if (coincident) continue;
      yield lines.map(({start, end, normal}, i) => {
        const shift = p => p.map((n, axis) => n + normal[axis] * moves[i]);
        return {start: shift(start), end: shift(end), connector: 'none'};
      });
    }
  }
}

/** Generates only an independent diffuser plan. On failure the caller must
 * retain a known-good shared plan or validate a separate automatic fallback.
 * Caller owns generated geometries, as with planPrintParts.
 */
export async function planStaggeredFront(frontParts, bodyCuts, plate) {
  const fallback = warning => ({plan: null, warning});
  if (!frontParts.length) return fallback('No separate diffuser to cut on this letter.');
  if (frontParts.every(part => flatPartFit(part.geometry, plate) !== null))
    return {plan: await planPrintParts(frontParts, plate), warning: null};
  for (const manualCuts of staggerFrontCuts(bodyCuts)) {
    try {
      const plan = await planPrintParts(frontParts, plate, {manualCuts});
      return {plan, warning: null};
    } catch {
      // A shifted line may miss the material, stop within it, or leave an
      // oversized piece. Only retain exact capped geometry that the planner accepts.
    }
  }
  return fallback('No staggered diffuser cuts fit this bed.');
}
