import { signal } from '@preact/signals';
import { get, set } from 'idb-keyval';

/**
 * The single project object (TECH-PLAN §3.1) — one source of truth.
 * Everything derived (meshes, layouts, plans, verdicts) is computed from
 * it and never stored in it. Defaults are applied at creation only, never
 * silently on load.
 */
export interface SignProject {
  schemaVersion: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;

  // Step 1 — words
  text: string;
  fontId: string;
  // Step 2 — size & printer
  letterHeightMm: number;
  depthMm: number;
  printerId: string;
  customBed?: { x: number; y: number; z: number; margin: number; nozzle: number };
  // Step 3 — light
  lightingMode: 'front' | 'halo' | 'sides' | 'front-sides' | 'neon' | 'none';
  ledProductId: string;
  voltage: 5 | 12 | 24;
  qualityTarget: 'even' | 'standard';
  // Step 4 — place & power
  environment: 'indoor' | 'sheltered' | 'exposed';
  material: 'pla' | 'petg' | 'asa';
  psuLocation: 'inside-largest-letter' | 'external' | 'remote';
  psuOverrideW?: number;
  cableExit: { letterIndex: number; u: number; v: number };
  // Step 5 — look
  colors: { shell: string; base: string; face: string };
  // Build confirmations
  confirmations: { litBenchTest?: string };
  // Step 2 — split plan (Phase 2). Manual cut overrides from the touch
  // cut editor; positions are mm from the glyph's own min corner. The
  // optional connector is the manual-mode override (ENG §2.3, Phase 8) —
  // optional, so pre-Phase-8 saved projects load unchanged.
  manualCuts: {
    glyphIndex: number;
    axis: 'x' | 'y';
    atMm: number;
    connector?: import('../splitting/planner').ConnectorId;
  }[];
  /** Flush-to-wall mounting flips the connector matrix (ENG §2.3). */
  flushMount: boolean;
}

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `os3d-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

/** The one defaults factory (TECH-PLAN §3.1). */
export function defaultProject(text = 'OPEN'): SignProject {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    id: uuid(),
    name: text.trim() ? `${text.trim()} sign` : 'My sign',
    createdAt: now,
    updatedAt: now,
    text,
    fontId: 'anton',
    letterHeightMm: 150,
    depthMm: 40,
    printerId: 'voron-350',
    lightingMode: 'front',
    ledProductId: 'strip-10mm-60-5v',
    voltage: 5,
    qualityTarget: 'even',
    environment: 'indoor',
    material: 'petg',
    psuLocation: 'external',
    cableExit: { letterIndex: 0, u: 0.5, v: 0.15 },
    colors: { shell: '#2E7CF6', base: '#21303E', face: '#FFF6E0' },
    confirmations: {},
    manualCuts: [],
    flushMount: false,
  };
}

/** Letter height is a phone-first stepper value: 50–400 mm, 5 mm steps. */
export function clampLetterHeight(mm: number): number {
  if (!Number.isFinite(mm)) return 150;
  const stepped = Math.round(mm / 5) * 5;
  return Math.min(400, Math.max(50, stepped));
}

export function clampDepth(mm: number): number {
  if (!Number.isFinite(mm)) return 40;
  const stepped = Math.round(mm / 2) * 2;
  return Math.min(120, Math.max(24, stepped));
}

// Keep migration defaults stable. The beginner kit fits a compact bed
// and uses the 12 V strip to limit voltage drop across OPEN.
export function starterProject(): SignProject {
  return { ...defaultProject(), printerId: 'a1-mini', ledProductId: 'strip-10mm-60', voltage: 12 };
}

export const project = signal<SignProject>(starterProject());

export function updateProject(patch: Partial<SignProject>): void {
  project.value = {
    ...project.value,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
}

// --- Autosave (IndexedDB) -------------------------------------------------
// Autosave makes even a mid-design reload safe (TECH-PLAN §1.4). Guarded so
// importing this module in Node (unit tests) never touches IndexedDB.
const SAVE_KEY = 'opensign3d-v2:project';
let saveTimer: ReturnType<typeof setTimeout> | undefined;

export function scheduleAutosave(): void {
  if (typeof indexedDB === 'undefined') return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void set(SAVE_KEY, project.value).catch(() => {
      /* storage full / private mode — the design still lives in memory */
    });
  }, 400);
}

export async function loadSavedProject(): Promise<SignProject | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const saved = await get<unknown>(SAVE_KEY);
    if (saved) {
      // Lazy import keeps the Node test graph free of the migration chain's
      // module cycle (migrate.ts imports this file's defaults factory).
      const { migrateProject } = await import('./migrate');
      const result = migrateProject(saved);
      if (result.ok) return result.project;
    }
  } catch {
    /* unreadable store — start fresh */
  }
  return null;
}
