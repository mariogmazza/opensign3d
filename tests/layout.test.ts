import opentype from 'opentype.js';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseFont, layoutText, type Point } from '../src/text-layout/layout';

function loadAnton() {
  const path = fileURLToPath(new URL('../public/fonts/Anton-Regular.ttf', import.meta.url));
  const buf = readFileSync(path);
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

describe('text-layout measurement', () => {
  const font = loadAnton();

  it('lays out OPEN at the requested letter height', () => {
    const layout = layoutText(font, 'OPEN', 150);
    expect(layout.glyphCount).toBe(4);
    expect(Math.abs(layout.heightMm - 150)).toBeLessThan(1.5);
    // OPEN in Anton at 150mm tall is a wide word — well over 300mm.
    expect(layout.widthMm).toBeGreaterThan(300);
    expect(layout.widthMm).toBeLessThan(700);
  });

  it('keeps counters as separate rings (the hole in the O)', () => {
    const layout = layoutText(font, 'OPEN', 150);
    // O = outer + counter, P = outer + counter, E = 1, N = 1 → 6 rings.
    expect(layout.rings.length).toBe(6);
    for (const ring of layout.rings) {
      expect(ring.points.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('normalises the block to start at (0, 0)', () => {
    const layout = layoutText(font, 'CAFE', 100);
    let minX = Infinity;
    let minY = Infinity;
    for (const ring of layout.rings) {
      for (const [x, y] of ring.points) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
      }
    }
    expect(Math.abs(minX)).toBeLessThan(0.01);
    expect(Math.abs(minY)).toBeLessThan(0.01);
    expect(Math.abs(layout.heightMm - 100)).toBeLessThan(1.5);
  });

  it('handles empty text without inventing geometry', () => {
    const layout = layoutText(font, '', 100);
    expect(layout.rings.length).toBe(0);
    expect(layout.widthMm).toBe(0);
  });

  it('scales linearly with letter height', () => {
    const small = layoutText(font, 'OPEN', 100);
    const big = layoutText(font, 'OPEN', 200);
    expect(Math.abs(big.widthMm / small.widthMm - 2)).toBeLessThan(0.02);
  });
});

describe('font curve fidelity', () => {
  // Synthetic glyphs (quadratic TrueType-style and cubic OpenType-style)
  // whose exact Bézier curves we can compare independently of the sampler.
  function curvedFont(cubic: boolean) {
    const path = new opentype.Path();
    path.moveTo(0, 0);
    if (cubic) path.curveTo(0, 100, 100, 100, 100, 0);
    else path.quadTo(50, 100, 100, 0);
    path.close();
    return new opentype.Font({
      familyName: 'Curve fixture', styleName: 'Regular',
      unitsPerEm: 100, ascender: 100, descender: -20,
      glyphs: [
        new opentype.Glyph({ name: '.notdef', advanceWidth: 100, path: new opentype.Path() }),
        new opentype.Glyph({ name: 'A', unicode: 65, advanceWidth: 100, path }),
      ],
    });
  }

  function distanceToSegment(p: Point, a: Point, b: Point) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }

  for (const cubic of [false, true]) {
    it(`keeps the ${cubic ? 'cubic' : 'quadratic'} font curve within 0.04 mm at 50 and 400 mm`, () => {
      const font = curvedFont(cubic);
      let previousCount = 0;
      for (const height of [50, 400]) {
        const layout = layoutText(font, 'A', height);
        const points = layout.rings[0]!.points;
        expect(points[0]).toEqual([0, 0]);
        expect(layout.heightMm).toBeCloseTo(height, 6);
        expect(points.length).toBeGreaterThan(previousCount);
        expect(points.length).toBeLessThanOrEqual(514);
        previousCount = points.length;
        const scale = height / (cubic ? 75 : 50);
        let maxError = 0;
        for (let i = 0; i <= 1000; i++) {
          const t = i / 1000, u = 1 - t;
          const p: Point = [
            (cubic ? (3 * u * t * t + t * t * t) * 100 : t * 100) * scale,
            (cubic ? 3 * u * t * 100 : 2 * u * t * 100) * scale,
          ];
          maxError = Math.max(maxError, Math.min(...points.slice(1).map((b, j) => distanceToSegment(p, points[j]!, b))));
        }
        expect(maxError).toBeLessThanOrEqual(0.04);
      }
    });
  }

  it('keeps a real script font at the correct height and preserves its details', () => {
    const path = fileURLToPath(new URL('../public/fonts/Sacramento-Regular.ttf', import.meta.url));
    const buf = readFileSync(path);
    const font = parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
    const small = layoutText(font, 'Sophia', 50);
    const large = layoutText(font, 'Sophia', 400);
    expect(large.heightMm).toBeCloseTo(400, 0);
    expect(large.glyphs.length).toBe(6);
    expect(large.rings.length).toBe(small.rings.length);
    expect(large.rings.reduce((n, r) => n + r.points.length, 0)).toBeGreaterThan(small.rings.reduce((n, r) => n + r.points.length, 0));
    expect(large.widthMm / small.widthMm).toBeCloseTo(8, 1);
  });
});
