import { describe, it, expect } from 'vitest';
import {
  MATERIALS,
  material,
  quantiseWallMm,
  wallLines,
  filamentGrams,
} from '../src/data/materials';
import {
  PRINTERS,
  printerById,
  resolvePrinter,
  usableBed,
  validateCustomBed,
} from '../src/data/printers';

describe('materials (ENG §1.4)', () => {
  it('carries the spec densities — no hard-coded PLA anywhere', () => {
    expect(MATERIALS.pla.density).toBe(1.24);
    expect(MATERIALS.petg.density).toBe(1.27);
    expect(MATERIALS.asa.density).toBe(1.07);
  });

  it('filament weight uses the chosen material density', () => {
    const v = 100_000; // mm³
    expect(filamentGrams(MATERIALS.pla, v)).toBeCloseTo(124);
    expect(filamentGrams(MATERIALS.petg, v)).toBeCloseTo(127);
    expect(filamentGrams(MATERIALS.asa, v)).toBeCloseTo(107);
  });

  it('walls quantise up to whole extrusion lines', () => {
    // 0.4 nozzle → 0.4 mm lines. 2.3 → 6 lines = 2.4; 2.4 stays 2.4.
    expect(quantiseWallMm(MATERIALS.petg, 0.4, 2.3)).toBe(2.4);
    expect(quantiseWallMm(MATERIALS.petg, 0.4, 2.4)).toBe(2.4);
    expect(wallLines(MATERIALS.petg, 0.4, 2.4)).toBe(6);
    expect(wallLines(MATERIALS.petg, 0.4, 2.5)).toBe(0);
  });

  it('matches the spec wall minimums', () => {
    expect(MATERIALS.pla.adhesion.minWallMm).toBe(1.6);
    expect(MATERIALS.petg.adhesion.minWallMm).toBe(1.6);
    expect(MATERIALS.asa.adhesion.minWallMm).toBe(2.0);
    expect(MATERIALS.asa.adhesion.baseMinMm).toBe(3.0);
  });

  it('PLA is blocked outdoors, ASA is fine, unknown id falls back to PETG', () => {
    expect(MATERIALS.pla.environment.exposed).toBe('block');
    expect(MATERIALS.asa.environment.exposed).toBe('ok');
    expect(material('nope').id).toBe('petg');
  });
});

describe('printers (ENG §2.1)', () => {
  it('has exactly the 12 spec presets', () => {
    expect(PRINTERS.length).toBe(12);
    expect(printerById('voron-350')?.bed).toEqual({ x: 350, y: 350, z: 330 });
    expect(printerById('vzbot-330')?.bed).toEqual({ x: 330, y: 330, z: 330 });
    expect(printerById('a1-mini')?.bed).toEqual({ x: 180, y: 180, z: 180 });
    expect(printerById('neptune-4-max')?.bed).toEqual({ x: 420, y: 420, z: 480 });
  });

  it('usable bed = volume − 2×margin per axis', () => {
    for (const pr of PRINTERS) {
      const u = usableBed(pr);
      expect(u.x).toBe(pr.bed.x - 2 * pr.margin);
      expect(u.y).toBe(pr.bed.y - 2 * pr.margin);
      expect(u.x).toBeGreaterThan(0);
    }
  });

  it('resolves presets and validated custom beds', () => {
    expect(resolvePrinter({ printerId: 'a1' }).name).toBe('A1');
    const custom = resolvePrinter({
      printerId: 'custom',
      customBed: { x: 300, y: 300, z: 300, margin: 5, nozzle: 0.6 },
    });
    expect(custom.id).toBe('custom');
    expect(usableBed(custom).x).toBe(290);
    expect(validateCustomBed({ x: 300, y: 300, z: 300, margin: 5, nozzle: 0.6 })).toBe(true);
    expect(validateCustomBed({ x: 10, y: 300, z: 300, margin: 5, nozzle: 0.6 })).toBe(false);
    expect(validateCustomBed({ x: 300, y: 300, z: 300, margin: 5, nozzle: 3 })).toBe(false);
  });
});
