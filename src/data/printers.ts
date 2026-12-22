/**
 * printers (TECH-PLAN §2 module 4 / ENG §2.1) — preset library.
 * Bed = build volume mm; usable = volume − 2×margin per axis. The custom
 * escape hatch keeps free numbers, validated, for unlisted machines.
 */

export interface Printer {
  id: string;
  name: string;
  maker: string;
  bed: { x: number; y: number; z: number };
  margin: number;
  nozzle: number;
}

function p(
  id: string,
  name: string,
  maker: string,
  x: number,
  y: number,
  z: number,
): Printer {
  return { id, name, maker, bed: { x, y, z }, margin: 3, nozzle: 0.4 };
}

/** The 12 presets of ENG §2.1, in the spec's table order. */
export const PRINTERS: Printer[] = [
  p('a1-mini', 'A1 mini', 'Bambu Lab', 180, 180, 180),
  p('a1', 'A1', 'Bambu Lab', 256, 256, 256),
  p('p1s-x1c', 'P1S / X1C', 'Bambu Lab', 256, 256, 256),
  p('h2d', 'H2D', 'Bambu Lab', 325, 320, 325),
  p('neptune-4-max', 'Neptune 4 Max', 'Elegoo', 420, 420, 480),
  p('mk4', 'MK4 / MK4S', 'Prusa', 250, 210, 220),
  p('core-one', 'CORE One', 'Prusa', 250, 220, 270),
  p('ender-3', 'Ender-3 (all)', 'Creality', 220, 220, 250),
  p('k1-max', 'K1 Max', 'Creality', 300, 300, 300),
  p('voron-350', 'Voron 2.4 350', 'Voron', 350, 350, 330),
  p('vzbot-330', 'VzBot 330', 'VzBot', 330, 330, 330),
  p('kobra-3-max', 'Kobra 3 Max', 'Anycubic', 420, 420, 500),
];

export const CUSTOM_PRINTER_ID = 'custom';

export function printerById(id: string): Printer | undefined {
  return PRINTERS.find((pr) => pr.id === id);
}

/** Resolve the project's printer (preset or validated custom bed). */
export function resolvePrinter(project: {
  printerId: string;
  customBed?: { x: number; y: number; z: number; margin: number; nozzle: number };
}): Printer {
  if (project.printerId === CUSTOM_PRINTER_ID && project.customBed) {
    const c = project.customBed;
    return {
      id: CUSTOM_PRINTER_ID,
      name: 'My printer (custom bed)',
      maker: 'Custom',
      bed: { x: c.x, y: c.y, z: c.z },
      margin: c.margin,
      nozzle: c.nozzle,
    };
  }
  return printerById(project.printerId) ?? printerById('voron-350')!;
}

/** Usable bed after the safety margin on every side. */
export function usableBed(pr: Printer): { x: number; y: number; z: number } {
  return {
    x: Math.max(0, pr.bed.x - 2 * pr.margin),
    y: Math.max(0, pr.bed.y - 2 * pr.margin),
    z: Math.max(0, pr.bed.z - pr.margin),
  };
}

/** Validate a custom bed: sane, printable numbers or null. */
export function validateCustomBed(c: {
  x: number;
  y: number;
  z: number;
  margin: number;
  nozzle: number;
}): boolean {
  return (
    [c.x, c.y, c.z].every((v) => Number.isFinite(v) && v >= 50 && v <= 1000) &&
    Number.isFinite(c.margin) &&
    c.margin >= 0 &&
    c.margin <= 20 &&
    Number.isFinite(c.nozzle) &&
    c.nozzle >= 0.2 &&
    c.nozzle <= 1.2
  );
}
