import type { SignProject } from '../state/project';
import type { SplitPlan } from '../splitting/planner';
import { resolvePrinter, usableBed } from '../data/printers';
import { material } from '../data/materials';

/**
 * checks — Step 2 slice (TECH-PLAN §2 module 9). The full gate arrives
 * with the export phase; here Step 2 shows drafter's-note verdicts for
 * fit/split state in plain words. Levels: ready | warning | error.
 */
export interface Verdict {
  level: 'ready' | 'warning' | 'error';
  message: string;
}

export function assessStep2(p: SignProject, plan: SplitPlan | null): Verdict[] {
  const out: Verdict[] = [];
  const printer = resolvePrinter(p);
  const usable = usableBed(printer);
  const mat = material(p.material);

  if (p.depthMm > usable.z) {
    out.push({
      level: 'error',
      message: `Your letters are ${p.depthMm} mm deep but the ${printer.name} only prints ${printer.bed.z} mm tall. Make the letters shallower in Step 1.`,
    });
  }
  if (!plan) {
    out.push({ level: 'warning', message: 'Drafter is still measuring your sign…' });
    return out;
  }
  if (!plan.oversize) {
    out.push({
      level: 'ready',
      message: `✓ Drafter's check passed — every letter fits the ${printer.name} bed whole. No cuts needed.`,
    });
  } else {
    out.push({
      level: 'ready',
      message: `✓ Drafter's check passed — your sign prints in ${plan.pieces.length} pieces on the ${printer.name}, and every piece fits the bed. Piece 1 is your fit-test piece: print it first.`,
    });
  }
  if (Math.abs(plan.volumeErrorPct) > 0.5) {
    out.push({
      level: 'error',
      message: 'The split pieces do not add back up to the whole letters — do not print this plan.',
    });
  }
  for (const w of plan.warnings) out.push({ level: 'warning', message: w });

  const envVerdict = mat.environment[p.environment];
  if (envVerdict === 'block') {
    out.push({
      level: 'error',
      message: `${mat.name} can't live ${p.environment === 'exposed' ? 'outdoors in the weather' : 'there'}: ${mat.environmentNote}`,
    });
  } else if (envVerdict === 'warn') {
    out.push({ level: 'warning', message: mat.environmentNote });
  }
  return out;
}
