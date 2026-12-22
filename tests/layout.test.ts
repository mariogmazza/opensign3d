import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseFont, layoutText } from '../src/text-layout/layout';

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
