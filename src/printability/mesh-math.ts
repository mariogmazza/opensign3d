import type { BuiltMesh } from '../kernel/build-solid';

/**
 * mesh-math — pure triangle math over kernel meshes (framework-free).
 * Shared by the printability engine (analysis) and the exporters
 * (baking the chosen orientation into files), so the orientation the
 * checks approved is byte-for-byte the orientation that ships.
 */

export type Vec3 = [number, number, number];

export interface Tri {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  /** Unit normal (right-hand rule from winding). */
  normal: Vec3;
  area: number;
  centroid: Vec3;
}

export function meshTriangles(mesh: BuiltMesh): Tri[] {
  const stride = mesh.numProp;
  const vp = mesh.vertProperties;
  const tris: Tri[] = [];
  const vert = (idx: number): Vec3 => [
    vp[idx * stride]!,
    vp[idx * stride + 1]!,
    vp[idx * stride + 2]!,
  ];
  for (let t = 0; t + 2 < mesh.triVerts.length; t += 3) {
    const a = vert(mesh.triVerts[t]!);
    const b = vert(mesh.triVerts[t + 1]!);
    const c = vert(mesh.triVerts[t + 2]!);
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    const area = len / 2;
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    }
    tris.push({
      a,
      b,
      c,
      normal: [nx, ny, nz],
      area,
      centroid: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3],
    });
  }
  return tris;
}

/** Rotate a point by Euler degrees, applied X then Y then Z. */
export function rotatePoint(p: Vec3, rotDeg: Vec3): Vec3 {
  let [x, y, z] = p;
  const [rx, ry, rz] = rotDeg.map((d) => (d * Math.PI) / 180) as Vec3;
  if (rx) {
    const c = Math.cos(rx);
    const s = Math.sin(rx);
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  if (ry) {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  if (rz) {
    const c = Math.cos(rz);
    const s = Math.sin(rz);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return [x, y, z];
}

/**
 * Bake an orientation into a mesh: rotate (X→Y→Z), then translate so the
 * bounding-box minimum sits at the origin (the part rests on z=0).
 * Volume is preserved (rotation + translation only).
 */
export function bakeOrientation(mesh: BuiltMesh, rotDeg: Vec3): BuiltMesh {
  const stride = mesh.numProp;
  const n = mesh.vertProperties.length / stride;
  const out = new Float32Array(mesh.vertProperties.length);
  let x0 = Infinity;
  let y0 = Infinity;
  let z0 = Infinity;
  for (let i = 0; i < n; i++) {
    const p = rotatePoint(
      [
        mesh.vertProperties[i * stride]!,
        mesh.vertProperties[i * stride + 1]!,
        mesh.vertProperties[i * stride + 2]!,
      ],
      rotDeg,
    );
    out[i * stride] = p[0];
    out[i * stride + 1] = p[1];
    out[i * stride + 2] = p[2];
    // Preserve any extra vertex properties (normals etc.) untouched.
    for (let k = 3; k < stride; k++) out[i * stride + k] = mesh.vertProperties[i * stride + k]!;
    if (p[0] < x0) x0 = p[0];
    if (p[1] < y0) y0 = p[1];
    if (p[2] < z0) z0 = p[2];
  }
  if (!Number.isFinite(x0)) return mesh;
  for (let i = 0; i < n; i++) {
    out[i * stride] -= x0;
    out[i * stride + 1] -= y0;
    out[i * stride + 2] -= z0;
  }
  return {
    vertProperties: out,
    triVerts: mesh.triVerts,
    numProp: mesh.numProp,
    volumeMm3: mesh.volumeMm3,
  };
}

/** Total rotation for a part: its role orientation, then the planner's
 *  in-plane bed rotation (about Z, applied last). */
export function totalRotation(
  roleRotDeg: Vec3,
  preRotZ: 0 | 90,
): Vec3 {
  if (!preRotZ) return roleRotDeg;
  // Compose by rotating a probe basis is overkill: preRotZ is about Z and
  // is applied in bakeOrientation order AFTER X/Y — rotatePoint applies
  // X then Y then Z, so adding to the Z component is exactly "role
  // rotation, then spin on the bed" for the axis-aligned rotations used.
  return [roleRotDeg[0], roleRotDeg[1], roleRotDeg[2] + preRotZ];
}

/**
 * Watertight check: every undirected edge is shared by exactly 2 tris.
 * Vertices are identified by quantised position, not index, so the check
 * holds even where the kernel duplicates a vertex across mesh runs.
 */
export function isWatertight(mesh: BuiltMesh): boolean {
  if (mesh.triVerts.length === 0) return false;
  const stride = mesh.numProp;
  const vp = mesh.vertProperties;
  const nodeId = (idx: number): string => {
    const q = (v: number) => Math.round(v * 1000);
    return `${q(vp[idx * stride]!)},${q(vp[idx * stride + 1]!)},${q(vp[idx * stride + 2]!)}`;
  };
  const edges = new Map<string, number>();
  for (let t = 0; t + 2 < mesh.triVerts.length; t += 3) {
    const nodes = [nodeId(mesh.triVerts[t]!), nodeId(mesh.triVerts[t + 1]!), nodeId(mesh.triVerts[t + 2]!)];
    for (let e = 0; e < 3; e++) {
      const a = nodes[e]!;
      const b = nodes[(e + 1) % 3]!;
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  }
  for (const count of edges.values()) if (count !== 2) return false;
  return true;
}
