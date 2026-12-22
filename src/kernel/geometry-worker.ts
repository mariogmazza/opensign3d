import { buildExtrusion } from './build-solid';
import type { Ring } from '../text-layout/layout';

/**
 * geometry-worker (TECH-PLAN §1.2): all kernel work happens off the UI
 * thread. Requests carry a job id; responses post the mesh back as
 * transferable typed arrays.
 */
export interface BuildRequest {
  id: number;
  type: 'build';
  rings: Ring[];
  depthMm: number;
}

export interface BuildResponse {
  id: number;
  ok: boolean;
  error?: string;
  vertProperties?: Float32Array;
  triVerts?: Uint32Array;
  numProp?: number;
  volumeMm3?: number;
}

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<BuildRequest>) => void) | null;
  postMessage: (msg: BuildResponse, transfer?: Transferable[]) => void;
};

ctx.onmessage = (e) => {
  const req = e.data;
  if (!req || req.type !== 'build') return;
  buildExtrusion(req.rings, req.depthMm)
    .then((mesh) => {
      const res: BuildResponse = {
        id: req.id,
        ok: true,
        vertProperties: mesh.vertProperties,
        triVerts: mesh.triVerts,
        numProp: mesh.numProp,
        volumeMm3: mesh.volumeMm3,
      };
      ctx.postMessage(res, [mesh.vertProperties.buffer, mesh.triVerts.buffer]);
    })
    .catch((err: unknown) => {
      const res: BuildResponse = {
        id: req.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
      ctx.postMessage(res);
    });
};
