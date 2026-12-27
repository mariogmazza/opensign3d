import { defaultProject, type SignProject } from './project';

/**
 * Versioning / migration (TECH-PLAN §3.2). v2 starts at schemaVersion 1;
 * the migration chain exists from day one so the file format can outlive
 * any single release. Rules:
 *  - Migrations are pure functions, one per version step, each tested.
 *  - Defaults are applied at CREATION (and to fields a newer build added
 *    to an older file) — never to change a value a file actually saved.
 *  - A file from a NEWER version is refused, never silently mangled.
 */

export const CURRENT_SCHEMA = 1;

/** Field-fillers for fields added after a file was written (same version). */
function fillAddedFields(p: SignProject): SignProject {
  // Retain saved LED IDs and voltages, including retired ones. The Step 3
  // gate requires an explicit current-product selection before export.
  const d = defaultProject(p.text);
  return {
    ...p,
    manualCuts: Array.isArray(p.manualCuts) ? p.manualCuts : d.manualCuts,
    flushMount: typeof p.flushMount === 'boolean' ? p.flushMount : d.flushMount,
    confirmations: p.confirmations ?? d.confirmations,
    colors: p.colors ?? d.colors,
    cableExit: p.cableExit ?? d.cableExit,
  };
}

/** The migration chain: MIGRATIONS[n] turns a version-n project into n+1. */
export const MIGRATIONS: Record<number, (p: SignProject) => SignProject> = {
  // 1 → 2 will live here when schema 2 exists. Same-version field fills
  // (above) handle additive changes inside version 1.
};

export type MigrateResult =
  | { ok: true; project: SignProject }
  | { ok: false; reason: string };

/** Validate + migrate an unknown value into a current SignProject. */
export function migrateProject(raw: unknown): MigrateResult {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'not an object' };
  const p = raw as Partial<SignProject>;
  if (typeof p.schemaVersion !== 'number') return { ok: false, reason: 'no schemaVersion' };
  if (p.schemaVersion > CURRENT_SCHEMA) {
    return { ok: false, reason: 'made in a newer version of OpenSign3D' };
  }
  if (typeof p.text !== 'string' || typeof p.fontId !== 'string') {
    return { ok: false, reason: 'missing words or lettering' };
  }
  if (!Number.isFinite(p.letterHeightMm) || !Number.isFinite(p.depthMm)) {
    return { ok: false, reason: 'missing size' };
  }
  let project = p as SignProject;
  let v = p.schemaVersion;
  while (v < CURRENT_SCHEMA) {
    const step = MIGRATIONS[v];
    if (!step) return { ok: false, reason: `no migration from version ${v}` };
    project = step(project);
    v += 1;
  }
  return { ok: true, project: fillAddedFields({ ...project, schemaVersion: CURRENT_SCHEMA }) };
}
