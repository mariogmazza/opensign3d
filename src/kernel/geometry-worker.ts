import { buildExtrusion } from './build-solid';
import {
  buildChannelParts,
  type ChannelParams,
  type GlyphPartsInput,
  type PartsBuildResult,
} from './build-parts';
import type { Ring } from '../text-layout/layout';

/**
 * geometry-worker (TECH-PLAN §1.2): all kernel work happens off the UI
 * thread. Requests carry a job id; responses post meshes back as
 * transferable typed arrays. Two job kinds: 'build' (the Phase 1 solid
 * preview) and 'parts' (Phase 4 channel-letter parts: shell/base/face
 * per glyph, split pieces, connector geometry).
 */
export type WorkerRequest =
  | { id: number; type: 'build'; rings: Ring[]; depthMm: number }
  | {
      id: number;
      type: 'parts';
      glyphs: GlyphPartsInput[];
      params: ChannelParams;
    };

export interface WorkerResponse {
  id: number;
  ok: boolean;
  error?: string;
  // 'build' payload
  vertProperties?: Float32Array;
  triVerts?: Uint32Array;
  numProp?: number;
  volumeMm3?: number;
  // 'parts' payload
  partsResult?: PartsBuildResult;
}

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (msg: WorkerResponse, transfer?: Transferable[]) => void;
};

function collectBuffers(result: PartsBuildResult): Transferable[] {
  const bufs: Transferable[] = [];
  for (const w of result.whole) {
    for (const m of [w.shell, w.base, w.face]) {
      bufs.push(m.vertProperties.buffer, m.triVerts.buffer);
    }
  }
  for (const p of result.parts) bufs.push(p.vertProperties.buffer, p.triVerts.buffer);
  return bufs;
}

ctx.onmessage = (e) => {
  const req = e.data;
  if (!req) return;
  if (req.type === 'build') {
    buildExtrusion(req.rings, req.depthMm)
      .then((mesh) => {
        const res: WorkerResponse = {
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
        ctx.postMessage({
          id: req.id,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });
  } else if (req.type === 'parts') {
    buildChannelParts(req.glyphs, req.params)
      .then((result) => {
        const res: WorkerResponse = { id: req.id, ok: true, partsResult: result };
        ctx.postMessage(res, collectBuffers(result));
      })
      .catch((err: unknown) => {
        ctx.postMessage({
          id: req.id,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });
  }
};
