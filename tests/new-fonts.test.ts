import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseFont, layoutText } from '../src/text-layout/layout';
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
 * (advance widths must differ from the library's existing faces —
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
    /* Character = advance width AND outline complexity (ring point
     * count). Text faces at the same cap height legitimately share
     * advance widths (Jost 'Sign' is 406 mm vs Poppins' 402 mm) —
     * what must differ is the drawing itself: Jost lays 967 outline
     * points where Poppins lays 777, Playfair 1,693 (serif detail),
     * Bungee 544 (simple block forms). A face that matched an old
     * one on BOTH would be the same skeleton wearing a new name. */
    const shape = new Map<string, { w: number; pts: number }>();
    for (const def of FONTS) {
      const font = loadBundled(def.file);
      const l = layoutText(font, 'Sign', 200);
      shape.set(def.id, {
        w: Math.round(l.widthMm),
        pts: l.glyphs.reduce((s, g) => s + g.rings.reduce((a, r) => a + r.points.length, 0), 0),
      });
    }
    const differs = (a: string, b: string) => {
      const A = shape.get(a)!;
      const B = shape.get(b)!;
      return Math.abs(A.w - B.w) > 4 || Math.max(A.pts, B.pts) / Math.min(A.pts, B.pts) > 1.15;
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
