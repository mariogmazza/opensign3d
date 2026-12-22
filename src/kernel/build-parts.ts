import type ManifoldModule from 'manifold-3d';
import type { Ring } from '../text-layout/layout';
import { seamIntervals } from '../splitting/planner';
import type { ConnectorId } from '../splitting/planner';
import { initKernel, type BuiltMesh } from './build-solid';

/**
 * geometry-kernel — channel-letter parts (TECH-PLAN §2 module 2, ENG §1/§2.3).
 *
 * This replaces the Phase 1–3 solid prism: every letter is now built as a
 * real channel letter with three part roles —
 *   base  — the back plate (full outline, baseMm thick, wire hole drilled
 *           at the LED engine's planned point),
 *   shell — the wall ring: outer outline minus the outline offset inward
 *           by exactly `wallMm`, so the channel's clear width is
 *           stroke − 2·wall — the exact number the Phase 3 LED layout
 *           assumed (led/layout.ts computes against stroke − 2·wall),
 *   face  — the diffuser plate (full outline, FACE_T_MM thick) at the top.
 *
 * Split pieces are the glyph solids intersected with the planner's piece
 * rectangles (Manifold-exact, so Σ piece volumes = source volume before
 * connector work — PR-11). Connectors are real geometry, placed per cut
 * with witness probes in the planner's contract style: a connector whose
 * material witness fails is OMITTED and reported (PR-10), never faked.
 */

export const FACE_T_MM = 2;

export interface ChannelParams {
  depthMm: number;
  wallMm: number;
  baseMm: number;
  faceMm: number;
}

export interface GlyphPartsInput {
  rings: Ring[];
  minX: number;
  minY: number;
  widthMm: number;
  heightMm: number;
  wireHole: { x: number; y: number; diameterMm: number } | null;
  /** Planner pieces, glyph-local rects (mm from the glyph's min corner). */
  pieces: Array<{ x0: number; y0: number; x1: number; y1: number }>;
  /** Planner cuts for this glyph; atMm is absolute sign space. */
  cuts: Array<{ axis: 'x' | 'y'; atMm: number; connector: ConnectorId }>;
}

export interface PartMeshOut extends BuiltMesh {
  key: string;
}

export interface ConnectorOutcome {
  glyphIndex: number;
  cutIndex: number;
  connector: ConnectorId;
  applied: boolean;
  reason?: string;
}

export interface PartsBuildResult {
  /** Whole-glyph role meshes (display + PR-11 source volumes). */
  whole: Array<{ shell: BuiltMesh; base: BuiltMesh; face: BuiltMesh }>;
  /** Piece + connector meshes, keyed (see part-set.ts for the key scheme). */
  parts: PartMeshOut[];
  /** Glyphs whose channel was too fine to hollow (PR-06 fallback). */
  fallbacks: Array<{ glyphIndex: number; kind: 'hollow' }>;
  connectorOutcomes: ConnectorOutcome[];
  /** PR-11: per glyph/role, source volume vs Σ piece volumes BEFORE
   *  connector cuts/unions change the totals. */
  conservation: Array<{
    glyphIndex: number;
    role: 'shell' | 'base' | 'face';
    sourceMm3: number;
    piecesMm3: number;
  }>;
}

type ManifoldWasm = Awaited<ReturnType<typeof ManifoldModule>>;
type ManifoldObj = InstanceType<ManifoldWasm['Manifold']>;
type CrossSectionObj = InstanceType<ManifoldWasm['CrossSection']>;

function toBuilt(m: ManifoldObj): BuiltMesh {
  const mesh = m.getMesh();
  return {
    vertProperties: new Float32Array(mesh.vertProperties),
    triVerts: new Uint32Array(mesh.triVerts),
    numProp: mesh.numProp,
    volumeMm3: m.volume(),
  };
}

const EPS = 0.01;

export async function buildChannelParts(
  glyphs: GlyphPartsInput[],
  params: ChannelParams,
): Promise<PartsBuildResult> {
  const wasm = await initKernel();
  const { CrossSection, Manifold } = wasm;
  const { depthMm, wallMm, baseMm, faceMm } = params;
  const shellH = Math.max(0.5, depthMm - faceMm - baseMm);

  const whole: PartsBuildResult['whole'] = [];
  const parts: PartMeshOut[] = [];
  const fallbacks: PartsBuildResult['fallbacks'] = [];
  const connectorOutcomes: ConnectorOutcome[] = [];
  const conservation: PartsBuildResult['conservation'] = [];

  const boxAt = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
  ): ManifoldObj => Manifold.cube([sx, sy, sz], true).translate([cx, cy, cz]);

  glyphs.forEach((glyph, glyphIndex) => {
    // Work in glyph-local coordinates (planner rects are glyph-local).
    const localRings = glyph.rings.map((r) => ({
      points: r.points.map(([x, y]) => [x - glyph.minX, y - glyph.minY] as [number, number]),
    }));
    const polygons = localRings
      .filter((r) => r.points.length >= 3)
      .map((r) => r.points.map(([x, y]) => [x, y] as [number, number]));
    const outer = new CrossSection(polygons, 'EvenOdd');

    // --- shell ring: outer minus inner offset by exactly the wall ---
    const inner = outer.offset(-wallMm, 'Round', 2, 6);
    const hollow = !inner.isEmpty() && inner.area() > 0.5;
    if (!hollow) fallbacks.push({ glyphIndex, kind: 'hollow' });
    const shellCS: CrossSectionObj = hollow ? CrossSection.difference(outer, inner) : outer;
    const shellWhole = shellCS.extrude(shellH).translate([0, 0, baseMm]);

    // --- base plate with the planned wire hole ---
    let baseWhole = outer.extrude(baseMm);
    if (glyph.wireHole) {
      const hx = glyph.wireHole.x - glyph.minX;
      const hy = glyph.wireHole.y - glyph.minY;
      const hole = Manifold.cylinder(baseMm + 2, glyph.wireHole.diameterMm / 2, glyph.wireHole.diameterMm / 2, 24)
        .translate([hx, hy, -1]);
      baseWhole = baseWhole.subtract(hole);
      hole.delete();
    }

    // --- face plate ---
    const faceWhole = outer.extrude(faceMm).translate([0, 0, depthMm - faceMm]);

    whole.push({ shell: toBuilt(shellWhole), base: toBuilt(baseWhole), face: toBuilt(faceWhole) });

    // --- split pieces: intersect each role solid with each piece rect ---
    const roles = [
      { role: 'shell' as const, solid: shellWhole },
      { role: 'base' as const, solid: baseWhole },
      { role: 'face' as const, solid: faceWhole },
    ];
    // Mutable piece solids per role (connector ops rewrite entries).
    const pieceSolids: Record<'shell' | 'base' | 'face', ManifoldObj[]> = {
      shell: [],
      base: [],
      face: [],
    };
    for (const { role, solid } of roles) {
      let piecesSum = 0;
      glyph.pieces.forEach((rect, pieceIdx) => {
        const w = rect.x1 - rect.x0;
        const h = rect.y1 - rect.y0;
        const clip = boxAt((rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2, depthMm / 2, w, h, depthMm + 4);
        const piece = Manifold.intersection(solid, clip);
        clip.delete();
        pieceSolids[role].push(piece);
        piecesSum += piece.volume();
        void pieceIdx;
      });
      conservation.push({
        glyphIndex,
        role,
        sourceMm3: solid.volume(),
        piecesMm3: piecesSum,
      });
    }

    // --- connectors: real geometry per cut, witness-probed ---
    const glyphForIntervals = {
      char: '',
      rings: glyph.rings,
      minX: glyph.minX,
      minY: glyph.minY,
      widthMm: glyph.widthMm,
      heightMm: glyph.heightMm,
      areaMm2: 0,
    };
    glyph.cuts.forEach((cut, cutIndex) => {
      const outcome: ConnectorOutcome = {
        glyphIndex,
        cutIndex,
        connector: cut.connector,
        applied: false,
      };
      connectorOutcomes.push(outcome);
      if (cut.connector === 'none') {
        outcome.applied = true;
        outcome.reason = 'Glue-only seam — no connector by design.';
        return;
      }
      const atLocal = cut.atMm - (cut.axis === 'x' ? glyph.minX : glyph.minY);
      const intervals = seamIntervals(glyphForIntervals, cut.axis, cut.atMm);
      if (intervals.length === 0) {
        outcome.reason = 'The seam misses the letter here — nothing to join.';
        return;
      }
      // Longest solid interval along the seam, in glyph-local seam coords.
      const shift = cut.axis === 'x' ? glyph.minY : glyph.minX;
      const [s0, s1] = intervals
        .map(([a, b]) => [a - shift, b - shift] as [number, number])
        .sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0]!;
      const mid = (s0 + s1) / 2;
      const span = s1 - s0;

      // The adjacent piece pair whose shared edge is this cut and whose
      // range along the seam contains the interval centre.
      const findPair = (role: 'shell' | 'base'): [number, number] | null => {
        let a = -1;
        let b = -1;
        glyph.pieces.forEach((rect, i) => {
          const lo = cut.axis === 'x' ? rect.y0 : rect.x0;
          const hi = cut.axis === 'x' ? rect.y1 : rect.x1;
          if (mid < lo - EPS || mid > hi + EPS) return;
          const edgeHi = cut.axis === 'x' ? rect.x1 : rect.y1;
          const edgeLo = cut.axis === 'x' ? rect.x0 : rect.y0;
          if (Math.abs(edgeHi - atLocal) < 0.05) a = i;
          if (Math.abs(edgeLo - atLocal) < 0.05) b = i;
        });
        void role;
        return a >= 0 && b >= 0 ? [a, b] : null;
      };

      // Point/size helpers in (seam-normal, seam-along, z) space.
      const P = (n: number, a: number, z: number): [number, number, number] =>
        cut.axis === 'x' ? [n, a, z] : [a, n, z];
      const S = (n: number, a: number, z: number): [number, number, number] =>
        cut.axis === 'x' ? [n, a, z] : [a, n, z];
      const zMid = baseMm + shellH / 2;

      const addPart = (mesh: ManifoldObj) => {
        parts.push({ key: `g${glyphIndex}:cut${cutIndex}:${cut.connector}`, ...toBuilt(mesh) });
      };

      try {
        if (cut.connector === 'bridge') {
          // Rear glue bridge: a separate 16 × 5 × 2 plate across the seam
          // on the back (ENG §2.3). Always placeable — it glues on.
          const [sx, sy, sz] = S(16, 5, 2);
          const [px, py, pz] = P(atLocal, mid, 1);
          addPart(boxAt(px, py, pz, sx, sy, sz));
          outcome.applied = true;
        } else if (cut.connector === 'flush-key') {
          const pair = findPair('base');
          if (!pair) {
            outcome.reason = 'No back-plate pair along this seam for the key.';
          } else if (baseMm < 2.7) {
            outcome.reason = `Back plate is ${baseMm} mm — the key pockets need 2.7 mm of plate (ENG §2.3).`;
          } else {
            const [a, b] = pair;
            const [sx, sy, sz] = S(16.6, 5.6, 1.5);
            const [px, py, pz] = P(atLocal, mid, 0.75);
            const pocket = boxAt(px, py, pz, sx, sy, sz);
            const witnessA = Manifold.intersection(pieceSolids.base[a]!, pocket).volume();
            const witnessB = Manifold.intersection(pieceSolids.base[b]!, pocket).volume();
            const pocketVol = 16.6 * 5.6 * 1.5;
            // The pocket straddles the seam, so each half holds ~50%
            // of it by construction; a breakout toward a plate edge
            // drops one side far below that.
            if (witnessA < 0.44 * pocketVol || witnessB < 0.44 * pocketVol) {
              outcome.reason = 'The key pocket would break out of the back plate here.';
            } else {
              pieceSolids.base[a] = pieceSolids.base[a]!.subtract(pocket);
              pieceSolids.base[b] = pieceSolids.base[b]!.subtract(pocket);
              const [kx, ky, kz] = S(16, 5, 1.3);
              const [qx, qy, qz] = P(atLocal, mid, 0.65);
              addPart(boxAt(qx, qy, qz, kx, ky, kz));
              outcome.applied = true;
            }
            pocket.delete();
          }
        } else if (cut.connector === 'dowel') {
          const pair = findPair('shell');
          if (!pair) {
            outcome.reason = 'No shell pair along this seam for the pin.';
          } else {
            const [a, b] = pair;
            // Guard witness: Ø7.6 × 12.6 of solid must surround the bore
            // on BOTH sides (ENG §2.3: bore + 1.5 mm wall all round).
            const guardVol = Math.PI * 3.8 * 3.8 * 12.6;
            const guardAt = (dir: 1 | -1) => {
              // center=true: the cylinder is centred on the seam point,
              // extending exactly 12.6 mm into this side.
              const cyl = Manifold.cylinder(12.6, 3.8, 3.8, 20, true)
                .rotate(cut.axis === 'x' ? [0, 90, 0] : [90, 0, 0])
                .translate(
                  cut.axis === 'x'
                    ? [atLocal + dir * 6.3, mid, zMid]
                    : [mid, atLocal + dir * 6.3, zMid],
                );
              return cyl;
            };
            const gA = guardAt(-1);
            const gB = guardAt(1);
            const wA = Manifold.intersection(pieceSolids.shell[a]!, gA).volume();
            const wB = Manifold.intersection(pieceSolids.shell[b]!, gB).volume();
            gA.delete();
            gB.delete();
            if (wA < 0.95 * guardVol || wB < 0.95 * guardVol) {
              outcome.reason = 'Not enough solid around this seam for a hidden pin — the bore would break through.';
            } else {
              const boreAt = (dir: 1 | -1) => {
                // 13.6 long, centred 5.8 into the side: starts 1 mm
                // before the seam face, ends 12.6 mm in (ENG §2.3).
                const cyl = Manifold.cylinder(13.6, 2.3, 2.3, 20, true)
                  .rotate(cut.axis === 'x' ? [0, 90, 0] : [90, 0, 0])
                  .translate(
                    cut.axis === 'x'
                      ? [atLocal + dir * 5.8, mid, zMid]
                      : [mid, atLocal + dir * 5.8, zMid],
                  );
                return cyl;
              };
              const boreA = boreAt(-1);
              const boreB = boreAt(1);
              pieceSolids.shell[a] = pieceSolids.shell[a]!.subtract(boreA);
              pieceSolids.shell[b] = pieceSolids.shell[b]!.subtract(boreB);
              boreA.delete();
              boreB.delete();
              // The pin itself, printed lying flat (layers along its
              // axis, ENG §1.4) with a 0.8 mm flat chord so it has a
              // real bed face instead of a curved line (PR-03).
              const pinCyl = Manifold.cylinder(12, 2, 2, 20, true)
                .rotate([90, 0, 0])
                .translate([atLocal, mid, 2]);
              const pinClip = boxAt(atLocal, mid, 2.4, 4.4, 12.4, 3.2);
              const pin = Manifold.intersection(pinCyl, pinClip);
              pinCyl.delete();
              pinClip.delete();
              addPart(pin);
              outcome.applied = true;
            }
          }
        } else if (cut.connector === 'plug' || cut.connector === 'tongue') {
          const pair = findPair('shell');
          if (!pair) {
            outcome.reason = 'No shell pair along this seam for the joint.';
          } else {
            const [a, b] = pair;
            const isPlug = cut.connector === 'plug';
            // Tenon/tongue: root inside A (−normal side), proud into B.
            const rootLen = isPlug ? 2 : 0.5;
            const proud = isPlug ? 6 : 2.5;
            const along = isPlug ? 5 : Math.max(6, span * 0.8);
            const thick = isPlug ? 3.2 : 3;
            const [tx, ty, tz] = S(rootLen + proud, along, thick);
            const [cx, cy, cz] = P(atLocal - rootLen + (rootLen + proud) / 2, mid, zMid);
            const tenon = boxAt(cx, cy, cz, tx, ty, tz);
            // Root witness: the root slab must mostly be inside A.
            const [rx, ry, rz] = S(rootLen, along, thick);
            const [ex, ey, ez] = P(atLocal - rootLen / 2, mid, zMid);
            const rootProbe = boxAt(ex, ey, ez, rx, ry, rz);
            const rootVol = Manifold.intersection(pieceSolids.shell[a]!, rootProbe).volume();
            rootProbe.delete();
            if (rootVol < 0.5 * rootLen * along * thick) {
              outcome.reason = 'The joint would hang in the hollow channel here — no wall to root it in.';
              tenon.delete();
            } else {
              // Socket/groove: tenon + 0.3 mm clearance per lateral edge.
              const [gx, gy, gz] = S(proud + 0.6, along + 0.6, thick + 0.6);
              const [hx, hy, hz] = P(atLocal + proud / 2, mid, zMid);
              const socket = boxAt(hx, hy, hz, gx, gy, gz);
              pieceSolids.shell[b] = pieceSolids.shell[b]!.subtract(socket);
              socket.delete();
              const clash = Manifold.intersection(pieceSolids.shell[b]!, tenon).volume();
              if (clash > 0.01) {
                outcome.reason = 'The joint collided with the other half — omitted rather than forced.';
                tenon.delete();
              } else {
                pieceSolids.shell[a] = Manifold.union([pieceSolids.shell[a]!, tenon]);
                outcome.applied = true;
              }
            }
          }
        } else if (cut.connector === 'boss') {
          // Screw bosses need ≥ 5.5 mm of backing for the insert pocket;
          // the back plate is thinner than that by design (ENG §2.3).
          outcome.reason = `Screw bosses need 6 mm of backing; the back plate is ${baseMm} mm. Glue carries this seam.`;
        }
      } catch (err) {
        outcome.applied = false;
        outcome.reason = `Connector could not be verified (${err instanceof Error ? err.message : String(err)}) — omitted.`;
      }
    });

    // Mesh out the final piece solids.
    (Object.keys(pieceSolids) as Array<'shell' | 'base' | 'face'>).forEach((role) => {
      pieceSolids[role].forEach((solid, pieceIdx) => {
        parts.push({ key: `g${glyphIndex}:p${pieceIdx}:${role}`, ...toBuilt(solid) });
      });
    });

    outer.delete();
    inner.delete();
  });

  return { whole, parts, fallbacks, connectorOutcomes, conservation };
}
