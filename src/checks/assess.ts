import type { SignProject } from '../state/project';
import type { TextLayoutResult } from '../text-layout/layout';
import type { SplitPlan } from '../splitting/planner';
import type { LedLayoutResult } from '../led/layout';
import type { KitPart } from '../kernel/part-set';
import {
  assessPrintability,
  type PrintabilityContext,
  type PrintabilityReport,
  type PrintVerdict,
} from '../printability/printability';
import { assessStep2 } from './step2';
import { assessStep3 } from './step3';
import { assessStep4 } from './step4';
import type { PowerPlan } from '../led/power';
import type { WeatherResolution } from '../weather/weatherproof';

/**
 * checks (TECH-PLAN §2 module 9) — the single gate. Every engine's
 * verdicts flow through here: Step 2 fit/split notes, Step 3 EL-01…07,
 * and the printability list PR-01…12. One assessment, one verdict set.
 *
 * The export gate is STRUCTURAL (TECH-PLAN §2 dependency rule): the
 * exporters' only entry point takes an ExportPermit, and a permit is
 * issued only when this assessment has no error. There is no code path
 * from raw project state to a download that skips this module — the UI
 * can only call the exporters with a permit it got from here.
 */

export interface GateVerdict {
  /** Check id: EL-01…, PR-01…, PW/WP (step 4), S2 (step-2 notes). */
  id: string;
  /** Wizard step the verdict belongs to (5 = printability). */
  step: 2 | 3 | 4 | 5;
  level: 'ready' | 'warning' | 'error';
  message: string;
  fix?: string;
  partId?: string;
  data?: { glyphIndex: number; axis: 'x' | 'y'; atMm: number };
}

export interface Assessment {
  verdicts: GateVerdict[];
  hasError: boolean;
  /** Printability detail (per-part orientation/bed/overhang reports). */
  print: PrintabilityReport | null;
}

export interface AssessInput {
  project: SignProject;
  layout: TextLayoutResult | null;
  plan: SplitPlan | null;
  led: LedLayoutResult | null;
  /** Phase 5/6: the power plan and the resolved weather plan. */
  power: PowerPlan | null;
  weather: WeatherResolution | null;
  /** Kit parts from the kernel; null while the parts build is running. */
  parts: KitPart[] | null;
  printCtx: PrintabilityContext | null;
}

export function assessAll(input: AssessInput): Assessment {
  const verdicts: GateVerdict[] = [];

  for (const v of assessStep2(input.project, input.plan)) {
    verdicts.push({ id: 'S2', step: 2, level: v.level, message: v.message });
  }
  for (const v of assessStep3(input.project, input.led)) {
    verdicts.push({
      id: v.id,
      step: 3,
      level: v.level,
      message: v.message,
      fix: v.fix,
    });
  }
  for (const v of assessStep4({
    project: input.project,
    led: input.led,
    power: input.power,
    weather: input.weather,
    kernel: input.printCtx?.kernel ?? null,
  })) {
    verdicts.push({
      id: v.id,
      step: 4,
      level: v.level,
      message: v.message,
      fix: v.fix,
    });
  }

  let print: PrintabilityReport | null = null;
  if (input.parts && input.printCtx) {
    print = assessPrintability(input.parts, input.printCtx);
    for (const v of print.verdicts as PrintVerdict[]) {
      verdicts.push({
        id: v.id,
        step: 5,
        level: v.level,
        message: v.message,
        fix: v.fix,
        partId: v.partId,
        data: v.data,
      });
    }
  } else if (input.layout) {
    verdicts.push({
      id: 'PR-00',
      step: 5,
      level: 'warning',
      message: 'Drafter is still building the printable pieces — the print checks run when they land.',
    });
  }

  return { verdicts, hasError: verdicts.some((v) => v.level === 'error'), print };
}

/* ---------------- the structural export permit ---------------- */

declare const PERMIT_BRAND: unique symbol;

/**
 * Proof that `checks` passed a specific part set. Permits are tracked
 * in a module-private WeakSet: code outside this module cannot
 * fabricate an object the exporters will accept — the runtime check
 * (isExportPermit) only passes for objects this module actually issued,
 * and the compile-time brand keeps raw part arrays from type-checking
 * where a permit is required.
 */
export interface ExportPermit {
  readonly [PERMIT_BRAND]: true;
  readonly assessment: Assessment;
  readonly parts: readonly KitPart[];
  readonly print: PrintabilityReport;
  /** The verified snapshot the kit is generated from — the download
   *  cannot disagree with the checks because it is built from exactly
   *  what the checks saw (TECH-PLAN §2, module 10). */
  readonly project: SignProject;
  readonly layout: TextLayoutResult;
  readonly plan: SplitPlan;
  readonly kernel: import('../kernel/build-parts').PartsBuildResult;
  /** Phase 5/6 snapshots the kit renders from: the LED layout, the
   *  power plan (branches, fuses, buy list) and the weather plan. */
  readonly led: LedLayoutResult;
  readonly power: PowerPlan;
  readonly weather: WeatherResolution;
  readonly projectName: string;
}

const issuedPermits = new WeakSet<object>();

/**
 * Issue a permit for a part set, or return null when the gate blocks.
 * This is the ONLY way to obtain one.
 */
export function issueExportPermit(args: {
  assessment: Assessment;
  parts: KitPart[] | null;
  project: SignProject;
  layout: TextLayoutResult | null;
  plan: SplitPlan | null;
  kernel: import('../kernel/build-parts').PartsBuildResult | null;
  led: LedLayoutResult | null;
  power: PowerPlan | null;
  weather: WeatherResolution | null;
  projectName: string;
}): ExportPermit | null {
  const { assessment, parts, project, layout, plan, kernel, led, power, weather, projectName } =
    args;
  if (assessment.hasError) return null;
  if (!parts || parts.length === 0) return null;
  if (!assessment.print) return null;
  if (!layout || !plan || !kernel) return null;
  if (!led || !power || !weather) return null;
  const permit = {
    assessment,
    parts: Object.freeze([...parts]),
    print: assessment.print,
    project,
    layout,
    plan,
    kernel,
    led,
    power,
    weather,
    projectName,
  } as unknown as ExportPermit;
  issuedPermits.add(permit);
  return Object.freeze(permit);
}

/** Runtime permit check the exporters run before touching any bytes. */
export function isExportPermit(value: unknown): value is ExportPermit {
  return typeof value === 'object' && value !== null && issuedPermits.has(value);
}
