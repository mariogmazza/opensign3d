import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseFont, layoutText, type Ring } from '../src/text-layout/layout';
import { FONTS, fontDef } from '../src/text-layout/fonts';
import { layoutLeds } from '../src/led/layout';
import { ledProduct } from '../src/led/products';
import { material } from '../src/data/materials';
import { resolveWallMm } from '../src/weather/weatherproof';
import { defaultProject } from '../src/state/project';

/**
 * The four faces Mario ordered on 2026-12-22 ("I want font that is
 * not the one you're using now, I want better font") — each a style
 * the library had none of: geometric sans (Jost), retro display
 * (Bungee), serif display (Playfair Display), rounded (Baloo 2).
 * Every one must parse, lay out real glyph rings, take an LED
 * layout without NaNs, and expose a genuinely different silhouette
 * (advance widths or the actual filled outlines must differ from the existing faces —
 * "genuinely different in character", not more of the same).
 */

function loadBundled(file: string) {
  const path = fileURLToPath(new URL(`../public/${file}`, import.meta.url));
  const buf = readFileSync(path);
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

const NEW_IDS = ['jost', 'bungee', 'playfair', 'baloo2'] as const;

describe('Wave 10 fix-round fonts (Mario, 2026-12-22)', () => {
  it('all four are registered with cards, blurbs and files', () => {
    for (const id of NEW_IDS) {
      const def = FONTS.find((f) => f.id === id);
      expect(def, id).toBeTruthy();
      expect(def!.cardName.length).toBeGreaterThan(3);
      expect(def!.blurb.length).toBeGreaterThan(10);
      expect(def!.file).toMatch(/\.ttf$/);
    }
    expect(FONTS).toHaveLength(9);
  });

  it.each(NEW_IDS.map((id) => [id]))('%s parses and lays out real glyph rings', (id) => {
    const font = loadBundled(fontDef(id).file);
    const layout = layoutText(font, 'Sign', 200);
    expect(layout.glyphCount).toBe(4);
    expect(layout.widthMm).toBeGreaterThan(100);
    for (const g of layout.glyphs) {
      expect(g.rings.length).toBeGreaterThan(0);
      for (const ring of g.rings) {
        for (const [x, y] of ring.points) {
          expect(Number.isFinite(x)).toBe(true);
          expect(Number.isFinite(y)).toBe(true);
        }
      }
    }
  });

  it.each(NEW_IDS.map((id) => [id]))('%s takes an LED layout with sane numbers', (id) => {
    const font = loadBundled(fontDef(id).file);
    const layout = layoutText(font, 'Sign', 200);
    const mat = material('petg');
    const led = layoutLeds(layout.glyphs, {
      product: ledProduct('strip-10mm-60'),
      wallMm: resolveWallMm('indoor', mat, 0.4),
      baseMm: mat.adhesion.baseMinMm,
      depthMm: 50,
      lit: true,
    });
    expect(led.totalLengthMm).toBeGreaterThan(0);
    expect(Number.isFinite(led.totalWatts)).toBe(true);
    expect(led.totalWatts).toBeGreaterThan(0);
  });

  it('the four silhouettes genuinely differ from each other and the old faces', () => {
    // Compare actual filled silhouettes, not tessellation vertex counts:
    // visually identical outlines may have different polygon densities.
    function inside(x: number, y: number, rings: Ring[]): boolean {
      let filled = false;
      for (const { points } of rings) {
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [ax, ay] = points[j]!, [bx, by] = points[i]!;
          if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) filled = !filled;
        }
      }
      return filled;
    }
    const shape = new Map<string, { w: number; mask: boolean[] }>();
    for (const def of FONTS) {
      const l = layoutText(loadBundled(def.file), 'Sign', 200);
      const mask = Array.from({ length: 80 * 40 }, (_, i) =>
        inside((i % 80 + 0.5) / 80 * l.widthMm, (Math.floor(i / 80) + 0.5) / 40 * l.heightMm, l.rings));
      shape.set(def.id, { w: l.widthMm, mask });
    }
    const differs = (a: string, b: string) => {
      const A = shape.get(a)!, B = shape.get(b)!;
      const changed = A.mask.filter((v, i) => v !== B.mask[i]).length / A.mask.length;
      return Math.abs(A.w - B.w) > 4 || changed > 0.03;
    };
    const all = [...NEW_IDS, 'anton', 'archivo-black', 'poppins-bold', 'great-vibes', 'sacramento'];
    for (let i = 0; i < NEW_IDS.length; i++) {
      for (const other of all) {
        if (other === NEW_IDS[i]) continue;
        expect(differs(NEW_IDS[i]!, other), `${NEW_IDS[i]} vs ${other}`).toBe(true);
      }
    }
  });

  it('the default project still resolves its font', () => {
    expect(fontDef(defaultProject().fontId)).toBeTruthy();
  });
});
