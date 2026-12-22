import ManifoldModule from 'manifold-3d';
// The WASM binary is emitted by Vite as a separate asset; locateFile makes
// the Emscripten glue find it in both the worker and the main thread.
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import type { Ring } from '../text-layout/layout';

/**
 * geometry-kernel core (TECH-PLAN §2, module 2) — shared by the Web Worker
 * (primary) and the main-thread fallback in geometry-client.ts.
 * Manifold guarantees watertight, positive-volume output; the UI never
 * builds geometry any other way.
 */

export interface BuiltMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
  numProp: number;
  volumeMm3: number;
}

type ManifoldWasm = Awaited<ReturnType<typeof ManifoldModule>>;

let wasmPromise: Promise<ManifoldWasm> | null = null;
let wasmLocator: (() => string) | null = null;

/**
 * Override where the WASM binary is found. Used by Node test runs, where
 * the bundler's ?url resolves to a served path rather than a file path.
 * Must be called before the first initKernel().
 */
export function setWasmLocator(fn: (() => string) | null): void {
  wasmLocator = fn;
  wasmPromise = null;
}

export function initKernel(): Promise<ManifoldWasm> {
  if (!wasmPromise) {
    wasmPromise = ManifoldModule({
      locateFile: () => (wasmLocator ? wasmLocator() : (wasmUrl as string)),
    }).then((wasm) => {
      wasm.setup();
      return wasm;
    });
  }
  return wasmPromise;
}

/**
 * Extrude text-layout rings into one solid. Rings include counters (holes);
 * the even-odd fill rule makes counters read as holes, so an "O" extrudes
 * as a tube, not a disc.
 */
export async function buildExtrusion(rings: Ring[], depthMm: number): Promise<BuiltMesh> {
  const wasm = await initKernel();
  const { CrossSection } = wasm;
  const polygons = rings
    .filter((r) => r.points.length >= 3)
    .map((r) => r.points.map(([x, y]) => [x, y] as [number, number]));
  if (polygons.length === 0) {
    return {
      vertProperties: new Float32Array(0),
      triVerts: new Uint32Array(0),
      numProp: 3,
      volumeMm3: 0,
    };
  }
  const section = new CrossSection(polygons, 'EvenOdd');
  const solid = section.extrude(depthMm);
  const mesh = solid.getMesh();
  const result: BuiltMesh = {
    vertProperties: new Float32Array(mesh.vertProperties),
    triVerts: new Uint32Array(mesh.triVerts),
    numProp: mesh.numProp,
    volumeMm3: solid.volume(),
  };
  solid.delete();
  section.delete();
  return result;
}
