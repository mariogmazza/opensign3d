import type { BuiltMesh } from '../kernel/build-solid';
import type { KitPart } from '../kernel/part-set';
import type { PartsBuildResult } from '../kernel/build-parts';
import { wallLines, type Material } from '../data/materials';
import type { SplitPlan } from '../splitting/planner';
import { meshTriangles, rotatePoint, isWatertight, type Tri, type Vec3 } from './mesh-math';

/**
 * printability (TECH-PLAN §2 module 6 / ENG §1) — framework-free.
 *
 * Every part gets a chosen print orientation and is measured in it:
 * the flat bed face (PR-03) and the overhang rule (PR-04) run on the
 * real kernel triangles. Failures walk the spec's decision chain —
 *   1. try the next candidate orientation (rotate),
 *   2. offer a re-split through the offending piece,
 *   3. offer the parametric fix (deepen / thicken),
 *   4. block, naming the failing region.
 * Nothing here ever invents supports: unsupported area in a forbidden
 * zone (channel interior, face emitting surface, seam faces) blocks.
 */

export type Level = 'ready' | 'warning' | 'error';

export interface PrintVerdict {
  id: string;
  level: Level;
  message: string;
  /** Machine-readable fix the UI renders as a button. */
  fix?: 'resplit' | 'deeper' | 'shallower';
  partId?: string;
  /** Payload for fix buttons (e.g. the manual cut a re-split would add). */
  data?: { glyphIndex: number; axis: 'x' | 'y'; atMm: number };
}

export interface OrientationChoice {
  name: string;
  rotDeg: Vec3;
  /** Face parts only: is the emitting surface against the bed? (PR-12) */
  faceDown?: boolean;
}

export interface PartPrintReport {
  partId: string;
  orientation: OrientationChoice;
  resolution: 'pass' | 'rotated' | 'resplit' | 'blocked';
  bedFace: { areaMm2: number; footprintPct: number; bboxMm: [number, number] } | null;
  overhang: {
    allowedPct: number;
    forbiddenMm2: number;
    worstCentroid: Vec3 | null;
  };
  /** Oriented size (after the chosen rotation, before bed placement). */
  sizeMm: Vec3;
  fitsBed: boolean;
  watertight: boolean;
}

export interface PrintabilityReport {
  parts: PartPrintReport[];
  verdicts: PrintVerdict[];
}

export function orientationCandidates(
  part: Pick<KitPart, 'role' | 'hasGlandBoss'>,
): OrientationChoice[] {
  switch (part.role) {
    case 'base':
      // A gland boss (ENG §4.2) stands 6 mm proud of the back face, so
      // back-down would balance the plate on the boss disc. Boss-up
      // rests the plate on its flat inner face instead — the chain
      // tries back-down first and rotates only when it must.
      return part.hasGlandBoss
        ? [
            { name: 'Back down', rotDeg: [0, 0, 0] },
            { name: 'Boss up', rotDeg: [180, 0, 0] },
          ]
        : [{ name: 'Back down', rotDeg: [0, 0, 0] }];
    case 'shell':
      return [{ name: 'Open side up', rotDeg: [0, 0, 0] }];
    case 'face':
      return [
        { name: 'Face down', rotDeg: [180, 0, 0], faceDown: true },
        { name: 'Face up', rotDeg: [0, 0, 0], faceDown: false },
      ];
    case 'connector':
    case 'gasket':
      return [{ name: 'Flat on the bed', rotDeg: [0, 0, 0] }];
  }
}

/** The 6 axis orientations, for parts with no role default (fixtures,
 *  imported shapes): the chain tries them all before giving up. */
export const GENERIC_ORIENTATIONS: OrientationChoice[] = [
  { name: 'As designed', rotDeg: [0, 0, 0] },
  { name: 'Tipped back', rotDeg: [90, 0, 0] },
  { name: 'Tipped forward', rotDeg: [-90, 0, 0] },
  { name: 'On its left side', rotDeg: [0, 90, 0] },
  { name: 'On its right side', rotDeg: [0, -90, 0] },
  { name: 'Upside down', rotDeg: [180, 0, 0] },
];

/* ---------------- orientation analysis ---------------- */

export interface OrientationAnalysis {
  bedFace: { areaMm2: number; footprintPct: number; bboxMm: [number, number] };
  bedPass: boolean;
  bedWarn: boolean;
  overhang: { allowedPct: number; forbiddenMm2: number; worstCentroid: Vec3 | null };
  overhangBlock: boolean;
  sizeMm: Vec3;
}

const BED_MIN_AREA = 25; // mm² (ENG §1.2)
const BED_MIN_FOOTPRINT_PCT = 8;
const BED_MIN_AXIS = 8; // mm in both X and Y

export function analyseOrientation(
  mesh: BuiltMesh,
  rotDeg: Vec3,
  material: Material,
  zone: (centroid: Vec3) => 'allowed' | 'forbidden',
): OrientationAnalysis {
  const tris = meshTriangles(mesh).map((t) => {
    const a = rotatePoint(t.a, rotDeg);
    const b = rotatePoint(t.b, rotDeg);
    const c = rotatePoint(t.c, rotDeg);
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
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    }
    const tri: Tri = {
      a,
      b,
      c,
      normal: [nx, ny, nz],
      area: len / 2,
      centroid: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3],
    };
    return tri;
  });

  let minZ = Infinity;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let z1 = -Infinity;
  for (const t of tris) {
    for (const p of [t.a, t.b, t.c]) {
      if (p[2] < minZ) minZ = p[2];
      if (p[0] < x0) x0 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[0] > x1) x1 = p[0];
      if (p[1] > y1) y1 = p[1];
      if (p[2] > z1) z1 = p[2];
    }
  }
  // Footprint = the part's projected SOLID area on the bed plane
  // (rasterised triangle shadows), NOT its bounding box: a hollow
  // ring stands on its rim, and its shadow is the ring itself — the
  // bbox would punish every counter and concave letter (ENG §1.2's
  // rule is aimed at knife-edge contact, not at hollowness).
  const CELL = 2;
  const cols = Math.max(1, Math.ceil((x1 - x0) / CELL));
  const rows = Math.max(1, Math.ceil((y1 - y0) / CELL));
  const covered = new Set<number>();
  const inTri = (px: number, py: number, t: Tri): boolean => {
    const d =
      (t.b[1] - t.c[1]) * (t.a[0] - t.c[0]) + (t.c[0] - t.b[0]) * (t.a[1] - t.c[1]);
    if (Math.abs(d) < 1e-9) return false;
    const a = ((t.b[1] - t.c[1]) * (px - t.c[0]) + (t.c[0] - t.b[0]) * (py - t.c[1])) / d;
    const b = ((t.c[1] - t.a[1]) * (px - t.c[0]) + (t.a[0] - t.c[0]) * (py - t.c[1])) / d;
    const c = 1 - a - b;
    return a >= -1e-6 && b >= -1e-6 && c >= -1e-6;
  };
  for (const t of tris) {
    const tx0 = Math.min(t.a[0], t.b[0], t.c[0]);
    const tx1 = Math.max(t.a[0], t.b[0], t.c[0]);
    const ty0 = Math.min(t.a[1], t.b[1], t.c[1]);
    const ty1 = Math.max(t.a[1], t.b[1], t.c[1]);
    if ((tx1 - tx0) * (ty1 - ty0) < 1e-6) continue; // vertical wall: no shadow
    const c0 = Math.max(0, Math.floor((tx0 - x0) / CELL));
    const c1 = Math.min(cols - 1, Math.floor((tx1 - x0) / CELL));
    const r0 = Math.max(0, Math.floor((ty0 - y0) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((ty1 - y0) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const px = x0 + (c + 0.5) * CELL;
        const py = y0 + (r + 0.5) * CELL;
        if (inTri(px, py, t)) covered.add(r * cols + c);
      }
    }
  }
  const footprint = covered.size * CELL * CELL;
  const totalSurface = tris.reduce((s, t) => s + t.area, 0);

  // Bed face: triangles facing straight down (−Z within 1°) resting on
  // the min-Z plane (ENG §1.2).
  const cosBed = Math.cos(Math.PI / 180);
  let bedArea = 0;
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  const onBed = (t: Tri) =>
    t.normal[2] <= -cosBed &&
    Math.abs(t.a[2] - minZ) <= 0.05 &&
    Math.abs(t.b[2] - minZ) <= 0.05 &&
    Math.abs(t.c[2] - minZ) <= 0.05;
  for (const t of tris) {
    if (!onBed(t)) continue;
    bedArea += t.area;
    for (const p of [t.a, t.b, t.c]) {
      if (p[0] < bx0) bx0 = p[0];
      if (p[1] < by0) by0 = p[1];
      if (p[0] > bx1) bx1 = p[0];
      if (p[1] > by1) by1 = p[1];
    }
  }
  const bedBBox: [number, number] = [
    Number.isFinite(bx0) ? bx1 - bx0 : 0,
    Number.isFinite(by0) ? by1 - by0 : 0,
  ];
  const bedPct = footprint > 0 ? (bedArea / footprint) * 100 : 0;
  const bedPass = bedArea >= BED_MIN_AREA && bedPct >= BED_MIN_FOOTPRINT_PCT;
  const bedWarn = bedPass && (bedBBox[0] < BED_MIN_AXIS || bedBBox[1] < BED_MIN_AXIS);

  // Overhang (ENG §1.3): a downward triangle is unsupported when its
  // plane tilts from horizontal by less than (90° − material limit).
  const tiltLimitDeg = 90 - material.overhangDeg;
  const unsupported: Array<{ tri: Tri; horizontal: boolean }> = [];
  for (const t of tris) {
    if (t.normal[2] >= 0) continue;
    if (onBed(t)) continue;
    const tiltDeg = (Math.acos(Math.min(1, Math.abs(t.normal[2]))) * 180) / Math.PI;
    if (tiltDeg >= tiltLimitDeg) continue;
    unsupported.push({ tri: t, horizontal: tiltDeg < 5 });
  }
  // Bridging exception: near-horizontal downward spans whose connected
  // patch fits inside the material's bridge limit are supported.
  const bridged = new Set<number>();
  const horizIdx = unsupported
    .map((u, i) => (u.horizontal ? i : -1))
    .filter((i) => i >= 0);
  if (horizIdx.length > 0) {
    const nodeKey = (p: Vec3) =>
      `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)},${Math.round(p[2] * 100)}`;
    const edgeToTris = new Map<string, number[]>();
    horizIdx.forEach((ui) => {
      const t = unsupported[ui]!.tri;
      const nodes = [nodeKey(t.a), nodeKey(t.b), nodeKey(t.c)];
      for (let e = 0; e < 3; e++) {
        const k = [nodes[e]!, nodes[(e + 1) % 3]!].sort().join('|');
        const arr = edgeToTris.get(k) ?? [];
        arr.push(ui);
        edgeToTris.set(k, arr);
      }
    });
    const neighbours = new Map<number, Set<number>>();
    for (const arr of edgeToTris.values()) {
      for (const i of arr) {
        for (const j of arr) {
          if (i === j) continue;
          const s = neighbours.get(i) ?? new Set<number>();
          s.add(j);
          neighbours.set(i, s);
        }
      }
    }
    const seen = new Set<number>();
    for (const start of horizIdx) {
      if (seen.has(start)) continue;
      const comp: number[] = [];
      const queue = [start];
      seen.add(start);
      while (queue.length > 0) {
        const cur = queue.pop()!;
        comp.push(cur);
        for (const nb of neighbours.get(cur) ?? []) {
          if (!seen.has(nb)) {
            seen.add(nb);
            queue.push(nb);
          }
        }
      }
      let cx0 = Infinity;
      let cy0 = Infinity;
      let cx1 = -Infinity;
      let cy1 = -Infinity;
      for (const ui of comp) {
        const t = unsupported[ui]!.tri;
        for (const p of [t.a, t.b, t.c]) {
          if (p[0] < cx0) cx0 = p[0];
          if (p[1] < cy0) cy0 = p[1];
          if (p[0] > cx1) cx1 = p[0];
          if (p[1] > cy1) cy1 = p[1];
        }
      }
      if (Math.hypot(cx1 - cx0, cy1 - cy0) <= material.bridgeMm) {
        for (const ui of comp) bridged.add(ui);
      }
    }
  }

  let allowedArea = 0;
  let forbiddenArea = 0;
  let worst: Vec3 | null = null;
  let worstArea = 0;
  unsupported.forEach((u, i) => {
    if (bridged.has(i)) return;
    if (zone(u.tri.centroid) === 'forbidden') {
      forbiddenArea += u.tri.area;
      if (u.tri.area > worstArea) {
        worstArea = u.tri.area;
        worst = u.tri.centroid;
      }
    } else {
      allowedArea += u.tri.area;
    }
  });
  const allowedPct = totalSurface > 0 ? (allowedArea / totalSurface) * 100 : 0;

  return {
    bedFace: { areaMm2: bedArea, footprintPct: bedPct, bboxMm: bedBBox },
    bedPass,
    bedWarn,
    overhang: { allowedPct, forbiddenMm2: forbiddenArea, worstCentroid: worst },
    overhangBlock: forbiddenArea > 0.5 || allowedPct > 8,
    sizeMm: [x1 - x0, y1 - y0, z1 - minZ],
  };
}

/* ---------------- per-part chain ---------------- */

export interface PrintabilityContext {
  material: Material;
  nozzleMm: number;
  usableBed: { x: number; y: number; z: number };
  wallMm: number;
  baseMm: number;
  faceMm: number;
  depthMm: number;
  plan: SplitPlan | null;
  kernel: PartsBuildResult | null;
}

function seamZoneFor(part: KitPart, plan: SplitPlan | null): (c: Vec3) => 'allowed' | 'forbidden' {
  // Shell interiors and face emitting surfaces are forbidden everywhere;
  // seam mating faces are forbidden on every role (ENG §1.3). Plan cuts
  // are sign-space; piece meshes are glyph-local — the part's glyphMin
  // converts between them.
  const planes: Array<{ axis: 'x' | 'y'; atLocal: number }> = [];
  if (plan) {
    for (const cut of plan.cuts) {
      if (cut.glyphIndex !== part.glyphIndex) continue;
      planes.push({
        axis: cut.axis,
        atLocal: cut.atMm - (cut.axis === 'x' ? part.glyphMin[0] : part.glyphMin[1]),
      });
    }
  }
  return (centroid: Vec3) => {
    if (part.role === 'shell' || part.role === 'face') return 'forbidden';
    if (part.rect) {
      for (const p of planes) {
        // The centroid must sit on this piece's seam face: on the cut
        // plane AND within the piece's span on the other axis.
        const v = p.axis === 'x' ? centroid[0] : centroid[1];
        const other = p.axis === 'x' ? centroid[1] : centroid[0];
        const [o0, o1] = p.axis === 'x' ? [part.rect.y0, part.rect.y1] : [part.rect.x0, part.rect.x1];
        if (Math.abs(v - p.atLocal) < 0.6 && other >= o0 - 0.6 && other <= o1 + 0.6) {
          return 'forbidden';
        }
      }
    }
    return 'allowed';
  };
}

export function analysePart(
  part: KitPart,
  ctx: PrintabilityContext,
  candidates: OrientationChoice[] = orientationCandidates(part),
): { report: PartPrintReport; verdicts: PrintVerdict[] } {
  const verdicts: PrintVerdict[] = [];
  const zone = seamZoneFor(part, ctx.plan);
  const watertight = isWatertight(part.mesh);

  if (part.mesh.volumeMm3 <= 0 || !watertight) {
    verdicts.push({
      id: 'PR-02',
      level: 'error',
      partId: part.id,
      message: `${part.name}: the mesh is ${part.mesh.volumeMm3 <= 0 ? 'empty' : 'not watertight'} — it would slice into scrap. This is a drafter bug, not a setting: change the words or size and rebuild.`,
    });
  }

  let chosen: { choice: OrientationChoice; analysis: OrientationAnalysis; index: number } | null =
    null;
  let lastAnalysis: OrientationAnalysis | null = null;
  let lastChoice: OrientationChoice = candidates[0]!;
  for (let i = 0; i < candidates.length; i++) {
    const choice = candidates[i]!;
    const rot: Vec3 = [
      choice.rotDeg[0],
      choice.rotDeg[1],
      choice.rotDeg[2] + part.preRotZ,
    ];
    const analysis = analyseOrientation(part.mesh, rot, ctx.material, zone);
    lastAnalysis = analysis;
    lastChoice = choice;
    if (analysis.bedPass && !analysis.overhangBlock) {
      chosen = { choice, analysis, index: i };
      break;
    }
  }

  if (!chosen) {
    // Chain steps 2–4: re-split if this is a splittable piece, else block.
    const a = lastAnalysis!;
    const reason = !a.bedPass
      ? `it has no flat face to sit on (best bed contact ${a.bedFace.areaMm2.toFixed(0)} mm², needs ${BED_MIN_AREA} mm² and ${BED_MIN_FOOTPRINT_PCT}% of its footprint)`
      : `it would print in the air — ${a.overhang.forbiddenMm2 > 0.5 ? `${a.overhang.forbiddenMm2.toFixed(1)} mm² of unsupported surface inside the light channel or on a seam face` : `${a.overhang.allowedPct.toFixed(1)}% unsupported surface`}${a.overhang.worstCentroid ? ` around (${a.overhang.worstCentroid.map((v) => Math.round(v)).join(', ')}) mm` : ''}`;
    if (part.rect && part.pieceNumber !== null) {
      const w = part.rect.x1 - part.rect.x0;
      const h = part.rect.y1 - part.rect.y0;
      const axis: 'x' | 'y' = w >= h ? 'x' : 'y';
      const atMm = axis === 'x' ? part.rect.x0 + w / 2 : part.rect.y0 + h / 2;
      verdicts.push({
        id: !a.bedPass ? 'PR-03' : 'PR-04',
        level: 'error',
        partId: part.id,
        fix: 'resplit',
        data: { glyphIndex: part.glyphIndex, axis, atMm },
        message: `${part.name}: ${reason}. Splitting this piece in two gives each half a flat seat — tap the fix and the drafter re-plans it.`,
      });
      return {
        report: {
          partId: part.id,
          orientation: lastChoice,
          resolution: 'resplit',
          bedFace: a.bedFace,
          overhang: a.overhang,
          sizeMm: a.sizeMm,
          fitsBed: false,
          watertight,
        },
        verdicts,
      };
    }
    verdicts.push({
      id: !a.bedPass ? 'PR-03' : 'PR-04',
      level: 'error',
      partId: part.id,
      message: `${part.name}: ${reason}. No orientation fixes it — make the letters bigger or pick a bolder style.`,
    });
    return {
      report: {
        partId: part.id,
        orientation: lastChoice,
        resolution: 'blocked',
        bedFace: a.bedFace,
        overhang: a.overhang,
        sizeMm: a.sizeMm,
        fitsBed: false,
        watertight,
      },
      verdicts,
    };
  }

  const { choice, analysis, index } = chosen;
  const fitsBed =
    analysis.sizeMm[0] <= ctx.usableBed.x + 0.01 &&
    analysis.sizeMm[1] <= ctx.usableBed.y + 0.01 &&
    analysis.sizeMm[2] <= ctx.usableBed.z + 0.01;
  if (!fitsBed) {
    verdicts.push({
      id: 'PR-01',
      level: 'error',
      partId: part.id,
      message: `${part.name} is ${Math.round(analysis.sizeMm[0])} × ${Math.round(analysis.sizeMm[1])} × ${Math.round(analysis.sizeMm[2])} mm in its print pose — bigger than the bed (${Math.round(ctx.usableBed.x)} × ${Math.round(ctx.usableBed.y)} × ${Math.round(ctx.usableBed.z)} mm). A bigger printer or smaller letters fix it.`,
    });
  }
  if (index > 0) {
    verdicts.push({
      id: 'PR-03',
      level: 'warning',
      partId: part.id,
      message: `${part.name}: the drafter turned it to "${choice.name.toLowerCase()}" so it sits flat — that's the pose saved in the kit.`,
    });
  }
  if (analysis.bedWarn) {
    verdicts.push({
      id: 'PR-03',
      level: 'warning',
      partId: part.id,
      message: `${part.name}: its bed contact is a thin rim (${analysis.bedFace.bboxMm.map((v) => Math.round(v)).join(' × ')} mm) — a brim in the slicer keeps it honest.`,
    });
  }
  if (analysis.overhang.allowedPct > 2) {
    verdicts.push({
      id: 'PR-04',
      level: 'warning',
      partId: part.id,
      message: `${part.name}: ${analysis.overhang.allowedPct.toFixed(1)}% of its surface leans past the ${ctx.material.name} comfort angle — expect a little sag or stringing there.`,
    });
  }

  return {
    report: {
      partId: part.id,
      orientation: choice,
      resolution: index > 0 ? 'rotated' : 'pass',
      bedFace: analysis.bedFace,
      overhang: analysis.overhang,
      sizeMm: analysis.sizeMm,
      fitsBed,
      watertight,
    },
    verdicts,
  };
}

/* ---------------- the full PR-01…12 list ---------------- */

export function assessPrintability(
  parts: KitPart[],
  ctx: PrintabilityContext,
): PrintabilityReport {
  const reports: PartPrintReport[] = [];
  const verdicts: PrintVerdict[] = [];

  for (const part of parts) {
    const { report, verdicts: pv } = analysePart(part, ctx);
    reports.push(report);
    verdicts.push(...pv);
  }

  // PR-05 — wall thickness is a whole number of lines, ≥ material minimum.
  const lines = wallLines(ctx.material, ctx.nozzleMm, ctx.wallMm);
  if (ctx.wallMm < ctx.material.adhesion.minWallMm) {
    verdicts.push({
      id: 'PR-05',
      level: 'error',
      message: `The letter walls are ${ctx.wallMm} mm — ${ctx.material.name} needs at least ${ctx.material.adhesion.minWallMm} mm or light leaks through and the wall crumbles.`,
    });
  } else if (lines === 0) {
    verdicts.push({
      id: 'PR-05',
      level: 'warning',
      message: `The ${ctx.wallMm} mm wall isn't a whole number of ${ctx.nozzleMm} mm lines — the drafter rounds it to ${Math.ceil(ctx.wallMm / (ctx.nozzleMm * ctx.material.lineWidthFactor)) * ctx.nozzleMm * ctx.material.lineWidthFactor} mm when building.`,
    });
  }

  // PR-06 — thin-stroke fallbacks the kernel had to take.
  if (ctx.kernel) {
    for (const fb of ctx.kernel.fallbacks) {
      verdicts.push({
        id: 'PR-06',
        level: 'warning',
        message: `One letter was too fine to hollow out, so it prints as a solid block and carries no light channel. Bigger letters or a bolder style give it a channel.`,
      });
      void fb;
    }
  }

  // PR-07 — the face must fit with ≥ 1 mm of internal Z room.
  const zRoom = ctx.depthMm - ctx.baseMm - ctx.faceMm;
  if (zRoom < 1) {
    verdicts.push({
      id: 'PR-07',
      level: 'error',
      fix: 'deeper',
      message: `The front face can't fit — only ${zRoom.toFixed(1)} mm of room inside the letter depth. Make the letters deeper.`,
    });
  } else if (ctx.faceMm > 2.5) {
    verdicts.push({
      id: 'PR-07',
      level: 'warning',
      message: `The front face is ${ctx.faceMm} mm thick — past 2.5 mm it starts dimming the sign.`,
    });
  }

  // PR-08 — print height vs bed Z (sign level; PR-01 covers per-part).
  if (ctx.depthMm > ctx.usableBed.z) {
    verdicts.push({
      id: 'PR-08',
      level: 'error',
      fix: 'shallower',
      message: `Your letters are ${ctx.depthMm} mm deep but the printer only prints ${ctx.usableBed.z} mm tall. Make the letters shallower.`,
    });
  }

  // PR-09 — ASA large-flat warp risk.
  if (ctx.material.id === 'asa') {
    for (const part of parts) {
      if (part.role === 'gasket') continue; // the cord prints in TPU, not ASA
      const diag = Math.hypot(part.sizeMm[0], part.sizeMm[1]);
      if (diag > 180) {
        verdicts.push({
          id: 'PR-09',
          level: 'warning',
          partId: part.id,
          message: `${part.name}: a big flat ASA piece (${Math.round(diag)} mm corner to corner) — print it enclosed with a brim, or it warps off the bed.`,
        });
      }
    }
  }

  // PR-10 — connector verification outcomes from the kernel.
  if (ctx.kernel) {
    for (const outcome of ctx.kernel.connectorOutcomes) {
      if (!outcome.applied && outcome.connector !== 'none') {
        verdicts.push({
          id: 'PR-10',
          level: 'warning',
          message: `A seam connector was left out on purpose: ${outcome.reason ?? 'it could not be verified.'} Glue carries that seam — cure it flat on the back plate.`,
        });
      }
    }
  }

  // PR-11 — volume conservation after cuts (pre-connector totals).
  if (ctx.kernel) {
    for (const c of ctx.kernel.conservation) {
      if (c.sourceMm3 <= 0) continue;
      const errPct = Math.abs((c.piecesMm3 - c.sourceMm3) / c.sourceMm3) * 100;
      if (errPct > 1) {
        verdicts.push({
          id: 'PR-11',
          level: 'error',
          message: `The split pieces of one letter don't add back up to the whole (off by ${errPct.toFixed(1)}%) — do not print this plan.`,
        });
      }
    }
  }

  // PR-12 — every face piece carries an explicit orientation in the kit.
  for (const part of parts) {
    if (part.role !== 'face') continue;
    const report = reports.find((r) => r.partId === part.id);
    if (report && report.orientation.faceDown === undefined) {
      verdicts.push({
        id: 'PR-12',
        level: 'warning',
        partId: part.id,
        message: `${part.name}: no face orientation was recorded — the kit needs one so the good side ends up against the bed.`,
      });
    }
  }

  return { parts: reports, verdicts };
}
