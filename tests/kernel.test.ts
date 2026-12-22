import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseFont, layoutText, type Ring } from '../src/text-layout/layout';
import { buildExtrusion, setWasmLocator } from '../src/kernel/build-solid';

// In Node, the bundler ?url for the WASM is a served path, not a file
// path — point the kernel at the real file inside the installed package.
const require = createRequire(import.meta.url);
setWasmLocator(() => require.resolve('manifold-3d/manifold.wasm'));

function loadAnton() {
  const path = fileURLToPath(new URL('../public/fonts/Anton-Regular.ttf', import.meta.url));
  const buf = readFileSync(path);
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

describe('geometry kernel (manifold-3d)', () => {
  it('extrudes a plain square ring to the exact box volume', async () => {
    const square: Ring[] = [
      { points: [[0, 0], [100, 0], [100, 100], [0, 100]] },
    ];
    const mesh = await buildExtrusion(square, 10);
    expect(mesh.triVerts.length).toBeGreaterThan(0);
    expect(Math.abs(mesh.volumeMm3 - 100 * 100 * 10)).toBeLessThan(100);
  });

  it('extrudes a ring with a counter as a tube (even-odd)', async () => {
    const tube: Ring[] = [
      { points: [[0, 0], [100, 0], [100, 100], [0, 100]] },
      { points: [[25, 25], [75, 25], [75, 75], [25, 75]] },
    ];
    const mesh = await buildExtrusion(tube, 10);
    const expected = (100 * 100 - 50 * 50) * 10;
    expect(Math.abs(mesh.volumeMm3 - expected)).toBeLessThan(100);
  });

  it('builds a real word: OPEN has volume well under its bounding box', async () => {
    const font = loadAnton();
    const layout = layoutText(font, 'OPEN', 150);
    const mesh = await buildExtrusion(layout.rings, 40);
    const bboxVolume = layout.widthMm * layout.heightMm * 40;
    expect(mesh.volumeMm3).toBeGreaterThan(bboxVolume * 0.25);
    expect(mesh.volumeMm3).toBeLessThan(bboxVolume * 0.9);
    expect(mesh.triVerts.length).toBeGreaterThan(100);
  });
});
