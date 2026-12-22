import type { BuiltMesh } from './build-solid';
import type {
  ChannelParams,
  GlyphPartsInput,
  PartsBuildResult,
} from './build-parts';
import type { WorkerRequest, WorkerResponse } from './geometry-worker';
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
  { resolve: (m: never) => void; reject: (e: Error) => void }
>();

function ensureWorker(): Worker | null {
  if (workerBroken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./geometry-worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const res = e.data;
      const entry = pending.get(res.id);
      if (!entry) return;
      pending.delete(res.id);
      if (!res.ok) {
        entry.reject(new Error(res.error ?? 'Geometry worker failed'));
      } else if (res.partsResult) {
        entry.resolve(res.partsResult as never);
      } else if (res.vertProperties && res.triVerts) {
        entry.resolve({
          vertProperties: res.vertProperties,
          triVerts: res.triVerts,
          numProp: res.numProp ?? 3,
          volumeMm3: res.volumeMm3 ?? 0,
        } as never);
      } else {
        entry.reject(new Error('Geometry worker returned an empty result'));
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

function callWorker<T>(req: WorkerRequest, timeoutMs: number): Promise<T> {
  const w = ensureWorker();
  if (!w) throw new Error('No geometry worker');
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(req.id);
      workerBroken = true;
      reject(new Error('Geometry worker timed out'));
    }, timeoutMs);
    pending.set(req.id, {
      resolve: (m: never) => {
        clearTimeout(timer);
        resolve(m as T);
      },
      reject: (e) => {
        clearTimeout(timer);
        reject(e);
      },
    });
    w.postMessage(req);
  });
}

export async function buildSignSolid(rings: Ring[], depthMm: number): Promise<BuiltMesh> {
  if (!workerBroken) {
    try {
      return await callWorker<BuiltMesh>(
        { id: nextId++, type: 'build', rings, depthMm },
        15000,
      );
    } catch (err) {
      // Fall through to the main-thread path — same kernel, same result.
      console.warn('[opensign3d] geometry worker unavailable, using main thread:', err);
      workerBroken = true;
    }
  }
  // Lazy: the main-thread fallback pulls the Manifold glue in as a
  // separate chunk, only on the rare path where the worker failed —
  // the initial bundle never carries it (Phase 9 bundle diet).
  const { buildExtrusion } = await import('./build-solid');
  return buildExtrusion(rings, depthMm);
}

/** Phase 4: build the real channel-letter parts (shell/base/face, split
 *  pieces, connector geometry) in the worker, main-thread fallback. */
export async function buildSignParts(
  glyphs: GlyphPartsInput[],
  params: ChannelParams,
): Promise<PartsBuildResult> {
  if (!workerBroken) {
    try {
      return await callWorker<PartsBuildResult>(
        { id: nextId++, type: 'parts', glyphs, params },
        60000,
      );
    } catch (err) {
      console.warn('[opensign3d] geometry worker unavailable, using main thread:', err);
      workerBroken = true;
    }
  }
  const { buildChannelParts } = await import('./build-parts');
  return buildChannelParts(glyphs, params);
}

export function geometryRunsInWorker(): boolean {
  return !workerBroken;
}
