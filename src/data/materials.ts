/**
 * materials (TECH-PLAN §2 module 3 / ENG §1.4) — constant tables, no DOM.
 * Every number comes from the engineering spec's per-material table;
 * density lives here so no BOM math can hard-code PLA again.
 */

export type MaterialId = 'pla' | 'petg' | 'asa';

export interface Material {
  id: MaterialId;
  name: string;
  /** g/cm³ — the BOM's filament weight source. */
  density: number;
  /** Wall thickness is quantised to whole lines: line = nozzle × factor. */
  lineWidthFactor: number;
  /** Max unsupported overhang from vertical, degrees (ENG §1.3). */
  overhangDeg: number;
  /** Max unsupported bridge span, mm (ENG §1.3). */
  bridgeMm: number;
  temps: { nozzle: string; bed: string; chamber: string };
  adhesion: {
    minWallMm: number;
    defaultWallMm: number;
    baseMinMm: number;
    layerMaxMm: number;
    /** wall height ÷ thickness above this → wobble warning. */
    tallThinRatio: number;
  };
  /** Seam adhesive named in the kit (ENG §2.4). */
  seamAdhesive: string;
  seamNote: string;
  /** Plain-words verdict per environment (ENG §4.3 matrix, material half). */
  environment: Record<'indoor' | 'sheltered' | 'exposed', 'ok' | 'warn' | 'block'>;
  environmentNote: string;
  /** Wave 8 §2.3: illustrative surface finish for the stage previews
   *  (labelled Preview — a render parameter, not a measured property).
   *  scene-data.finishFor is the single reader of this table. */
  finish: { label: string; roughness: number };
}

export const MATERIALS: Record<MaterialId, Material> = {
  pla: {
    id: 'pla',
    name: 'PLA',
    density: 1.24,
    lineWidthFactor: 1.0,
    overhangDeg: 60,
    bridgeMm: 25,
    temps: { nozzle: '205–220 °C', bed: '55–60 °C', chamber: 'open' },
    adhesion: { minWallMm: 1.6, defaultWallMm: 2.4, baseMinMm: 2.4, layerMaxMm: 0.2, tallThinRatio: 25 },
    seamAdhesive: 'Cyanoacrylate (thin, with activator) or 2-part epoxy',
    seamNote: 'Sand 120-grit and degrease first. CA is brittle — seams align and glue, they never carry the mount.',
    environment: { indoor: 'ok', sheltered: 'warn', exposed: 'block' },
    environmentNote: 'PLA softens in sun (from ~52 °C) — fine indoors, never on a sunny wall.',
    finish: { label: 'Satin', roughness: 0.55 },
  },
  petg: {
    id: 'petg',
    name: 'PETG',
    density: 1.27,
    lineWidthFactor: 1.0,
    overhangDeg: 50,
    bridgeMm: 10,
    temps: { nozzle: '235–250 °C', bed: '75–85 °C', chamber: 'open, dried filament' },
    adhesion: { minWallMm: 1.6, defaultWallMm: 2.4, baseMinMm: 2.4, layerMaxMm: 0.2, tallThinRatio: 20 },
    seamAdhesive: 'CA with plastic primer, or 2-part epoxy',
    seamNote: 'PETG resists most solvents — do not promise a solvent weld. Rough up glossy faces before gluing.',
    environment: { indoor: 'ok', sheltered: 'ok', exposed: 'warn' },
    environmentNote: 'The all-rounder: indoors and sheltered outdoors. Full sun wants ASA or a UV clear coat.',
    finish: { label: 'Glossy', roughness: 0.3 },
  },
  asa: {
    id: 'asa',
    name: 'ASA',
    density: 1.07,
    lineWidthFactor: 1.0,
    overhangDeg: 45,
    bridgeMm: 10,
    temps: { nozzle: '245–260 °C', bed: '95–110 °C', chamber: 'enclosed, slow first layer' },
    adhesion: { minWallMm: 2.0, defaultWallMm: 2.4, baseMinMm: 3.0, layerMaxMm: 0.2, tallThinRatio: 20 },
    seamAdhesive: 'Acetone slurry / ASA-in-acetone cement (a true solvent weld)',
    seamNote: 'Strongest printed-sign seam. Ventilate. Outdoor seams are welded, then sealed.',
    environment: { indoor: 'ok', sheltered: 'ok', exposed: 'ok' },
    environmentNote: 'The outdoor material: UV-stable and heat-tough. Needs an enclosed printer.',
    finish: { label: 'Matte', roughness: 0.72 },
  },
};

export const MATERIAL_IDS = Object.keys(MATERIALS) as MaterialId[];

export function material(id: string): Material {
  return MATERIALS[(id as MaterialId) in MATERIALS ? (id as MaterialId) : 'petg'];
}

/** Line width for a nozzle: nozzle × material factor (ENG §1.4). */
export function lineWidthMm(m: Material, nozzleMm: number): number {
  return nozzleMm * m.lineWidthFactor;
}

/** Round a wall thickness UP to a whole number of extrusion lines. */
export function quantiseWallMm(m: Material, nozzleMm: number, wantMm: number): number {
  const line = lineWidthMm(m, nozzleMm);
  const lines = Math.max(1, Math.ceil(wantMm / line - 1e-9));
  return Math.round(lines * line * 100) / 100;
}

/** How many whole lines a wall thickness is (0 when not a whole multiple). */
export function wallLines(m: Material, nozzleMm: number, wallMm: number): number {
  const ratio = wallMm / lineWidthMm(m, nozzleMm);
  return Math.abs(ratio - Math.round(ratio)) < 0.01 ? Math.round(ratio) : 0;
}

/** Filament grams for a solid volume at 100% — BOM weight source. */
export function filamentGrams(m: Material, volumeMm3: number): number {
  return (volumeMm3 / 1000) * m.density;
}
