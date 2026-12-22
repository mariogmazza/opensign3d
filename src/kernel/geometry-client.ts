import { buildExtrusion, type BuiltMesh } from './build-solid';
import type { BuildRequest, BuildResponse } from './geometry-worker';
import type { Ring } from '../text-layout/layout';

/**
 * geometry-client: RPC to the geometry worker with a job-id map.
 * If the worker cannot start or the first job times out, it falls back to
 * running manifold-3d on the main thread (same build-solid code) so the
 * app keeps working — the fallback is logged, never silent.
 */

let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;
const pending = new Map<
  number,
  { resolve: (m: BuiltMesh) => void; reject: (e: Error) => void }
>();

function ensureWorker(): Worker | null {
  if (workerBroken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./geometry-worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (e: MessageEvent<BuildResponse>) => {
      const res = e.data;
      const entry = pending.get(res.id);
      if (!entry) return;
      pending.delete(res.id);
      if (res.ok && res.vertProperties && res.triVerts) {
        entry.resolve({
          vertProperties: res.vertProperties,
          triVerts: res.triVerts,
          numProp: res.numProp ?? 3,
          volumeMm3: res.volumeMm3 ?? 0,
        });
      } else {
        entry.reject(new Error(res.error ?? 'Geometry worker failed'));
      }
    };
    worker.onerror = () => {
      workerBroken = true;
      for (const entry of pending.values()) {
        entry.reject(new Error('Geometry worker crashed'));
      }
      pending.clear();
    };
    return worker;
  } catch {
    workerBroken = true;
    return null;
  }
}

async function buildViaWorker(rings: Ring[], depthMm: number): Promise<BuiltMesh> {
  const w = ensureWorker();
  if (!w) throw new Error('No geometry worker');
  const id = nextId++;
  return new Promise<BuiltMesh>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      workerBroken = true;
      reject(new Error('Geometry worker timed out'));
    }, 15000);
    pending.set(id, {
      resolve: (m) => {
        clearTimeout(timer);
        resolve(m);
      },
      reject: (e) => {
        clearTimeout(timer);
        reject(e);
      },
    });
    const req: BuildRequest = { id, type: 'build', rings, depthMm };
    w.postMessage(req);
  });
}

export async function buildSignSolid(rings: Ring[], depthMm: number): Promise<BuiltMesh> {
  if (!workerBroken) {
    try {
      return await buildViaWorker(rings, depthMm);
    } catch (err) {
      // Fall through to the main-thread path — same kernel, same result.
      console.warn('[opensign3d] geometry worker unavailable, using main thread:', err);
      workerBroken = true;
    }
  }
  return buildExtrusion(rings, depthMm);
}

export function geometryRunsInWorker(): boolean {
  return !workerBroken;
}
