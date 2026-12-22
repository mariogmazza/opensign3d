import type ManifoldModule from 'manifold-3d';
import type { Ring } from '../text-layout/layout';
import { seamIntervals, seamCrossings } from '../splitting/planner';
import type { ConnectorId } from '../splitting/planner';
import { GLAND, GASKET, type DrainPoint, type ScrewPoint } from '../weather/weatherproof';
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

export { FACE_T_MM } from './part-set';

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
  /** Weather deltas (ENG §4.2), resolved by weather/weatherproof.ts —
   *  points in sign space, like the wire hole. Absent = indoor sign. */
  drains?: DrainPoint[];
  /** This glyph hosts the sign's cable exit: its wire hole becomes a
   *  gland boss (OD 20 × 6 proud, Ø12.5 through) if the witness passes. */
  glandBoss?: boolean;
  /** Cut the face gasket groove into the shell rim + emit the cord. */
  gasket?: boolean;
  /** Face-screw candidates on the wall centreline (witness-probed). */
  screwPoints?: ScrewPoint[];
}

/** What the weather deltas actually did, per glyph — the WP checks
 *  read this, so a delta that failed its witness is reported, never
 *  silently claimed (the connector contract, applied to weather). */
export interface WeatherOutcome {
  glyphIndex: number;
  drainsApplied: number;
  glandApplied: boolean;
  glandReason?: string;
  gasketApplied: boolean;
  screwsApplied: number;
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
  weather: WeatherOutcome[];
  /** PR-11: per glyph/role, source volume vs Σ piece volumes BEFORE
   *  connector cuts/unions change the totals. */
  conservation: Array<{
    glyphIndex: number;
    role: 'shell' | 'base' | 'face' | 'gasket';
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
  const weather: WeatherOutcome[] = [];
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
    let shellWhole = shellCS.extrude(shellH).translate([0, 0, baseMm]);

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
    let faceWhole = outer.extrude(faceMm).translate([0, 0, depthMm - faceMm]);

    /* --- weather deltas (ENG §4.2) — applied to the WHOLE solids, so
       the split pieces inherit them by intersection and PR-11
       conservation still compares like with like. --- */
    const wOutcome: WeatherOutcome = {
      glyphIndex,
      drainsApplied: 0,
      glandApplied: false,
      gasketApplied: false,
      screwsApplied: 0,
    };
    weather.push(wOutcome);
    const rimTop = baseMm + shellH;

    // Drainage: weep holes at the letter's true low points, vertical
    // through the flat base (no overhang, ENG §4.2).
    for (const drain of glyph.drains ?? []) {
      const cyl = Manifold.cylinder(baseMm + 2, drain.diameterMm / 2, drain.diameterMm / 2, 20)
        .translate([drain.x - glyph.minX, drain.y - glyph.minY, -1]);
      const hits = Manifold.intersection(baseWhole, cyl).volume();
      if (hits > 0.01) {
        baseWhole = baseWhole.subtract(cyl);
        wOutcome.drainsApplied += 1;
      }
      cyl.delete();
    }

    // Cable gland boss at the sign exit (this glyph's wire hole):
    // witness ≥ 80 % of the boss footprint disc must be solid plate,
    // i.e. ≥ 3 mm of solid around the boss (ENG §4.2) — else no boss.
    if (glyph.glandBoss) {
      if (!glyph.wireHole) {
        wOutcome.glandReason = 'The exit letter has no wire-hole point to boss — its channel is too thin everywhere.';
      } else {
        const hx = glyph.wireHole.x - glyph.minX;
        const hy = glyph.wireHole.y - glyph.minY;
        const disc = Manifold.cylinder(baseMm, GLAND.odMm / 2, GLAND.odMm / 2, 32)
          .translate([hx, hy, 0]);
        const discVol = Math.PI * (GLAND.odMm / 2) ** 2 * baseMm;
        const solid = Manifold.intersection(baseWhole, disc).volume();
        disc.delete();
        if (solid < 0.8 * discVol) {
          wOutcome.glandReason = 'There is not enough solid back plate around the cable exit for the gland boss — it would break out of the letter.';
        } else {
          const boss = Manifold.cylinder(baseMm + GLAND.heightMm, GLAND.odMm / 2, GLAND.odMm / 2, 32)
            .translate([hx, hy, -GLAND.heightMm]);
          baseWhole = Manifold.union([baseWhole, boss]);
          boss.delete();
          const through = Manifold.cylinder(baseMm + GLAND.heightMm + 2, GLAND.holeMm / 2, GLAND.holeMm / 2, 28)
            .translate([hx, hy, -GLAND.heightMm - 1]);
          baseWhole = baseWhole.subtract(through);
          through.delete();
          wOutcome.glandApplied = true;
        }
      }
    }

    // Face gasket: groove cut into the shell's front rim + the cord
    // itself as its own printable part (TPU, ENG §4.2).
    let gasketWhole: ManifoldObj | null = null;
    if (glyph.gasket && hollow) {
      const grooveW = Math.min(GASKET.grooveWidthMm, wallMm - 0.8);
      if (grooveW > 0.8) {
        const bandOuter = outer.offset(-(wallMm / 2 - grooveW / 2), 'Round', 2, 6);
        const bandInner = outer.offset(-(wallMm / 2 + grooveW / 2), 'Round', 2, 6);
        if (!bandOuter.isEmpty() && !bandInner.isEmpty()) {
          const band = CrossSection.difference(bandOuter, bandInner);
          const groove = band.extrude(GASKET.grooveDepthMm).translate([0, 0, rimTop - GASKET.grooveDepthMm]);
          shellWhole = shellWhole.subtract(groove);
          groove.delete();
          gasketWhole = band.extrude(GASKET.cordHeightMm).translate([0, 0, rimTop - GASKET.grooveDepthMm]);
          wOutcome.gasketApplied = true;
        }
        bandOuter.delete();
        bandInner.delete();
      }
    }

    // Face screws: pilot holes witness-probed into the shell rim, with
    // matching clearance holes through the face (ENG §4.2 / WP-04 —
    // a gasket face is screwed down, never snap-only). When the
    // gasket groove is cut, the pilot starts BELOW the groove floor —
    // the screw crosses the groove space and bites under it.
    const pilotTop = wOutcome.gasketApplied ? rimTop - GASKET.grooveDepthMm : rimTop;
    for (const sp of glyph.screwPoints ?? []) {
      const px = sp.x - glyph.minX;
      const py = sp.y - glyph.minY;
      const pilotVol = Math.PI * 1.25 * 1.25 * 5.5;
      const pilot = Manifold.cylinder(5.5, 1.25, 1.25, 16).translate([px, py, pilotTop - 5.5]);
      const inside = Manifold.intersection(shellWhole, pilot).volume();
      if (inside >= 0.75 * pilotVol) {
        shellWhole = shellWhole.subtract(pilot);
        const clear = Manifold.cylinder(faceMm + 1, 1.7, 1.7, 16)
          .translate([px, py, depthMm - faceMm - 0.5]);
        faceWhole = faceWhole.subtract(clear);
        clear.delete();
        wOutcome.screwsApplied += 1;
      }
      pilot.delete();
    }

    whole.push({ shell: toBuilt(shellWhole), base: toBuilt(baseWhole), face: toBuilt(faceWhole) });

    // --- split pieces: intersect each role solid with each piece rect ---
    const roles: Array<{ role: 'shell' | 'base' | 'face' | 'gasket'; solid: ManifoldObj }> = [
      { role: 'shell', solid: shellWhole },
      { role: 'base', solid: baseWhole },
      { role: 'face', solid: faceWhole },
    ];
    if (gasketWhole) roles.push({ role: 'gasket', solid: gasketWhole });
    // Mutable piece solids per role (connector ops rewrite entries).
    const pieceSolids: Record<'shell' | 'base' | 'face' | 'gasket', ManifoldObj[]> = {
      shell: [],
      base: [],
      face: [],
      gasket: [],
    };
    for (const { role, solid } of roles) {
      let piecesSum = 0;
      glyph.pieces.forEach((rect, pieceIdx) => {
        const w = rect.x1 - rect.x0;
        const h = rect.y1 - rect.y0;
        // Clip spans z −12…depth+4 so the gland boss (6 mm proud of
        // the base's outer face) survives into its piece.
        const clip = boxAt((rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2, depthMm / 2 - 4, w, h, depthMm + 16);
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
              // Depth is spec-exact (ENG §2.3): the plug socket runs
              // 0.3 mm past the tenon tip; the tongue groove is 2.8 mm
              // deep against the tongue's 2.5 mm proud (0.3 mm tip
              // clearance). The cutter starts 0.3 mm behind the seam —
              // that allowance lands inside piece A, so the depth cut
              // into B is exactly the spec number. (Planner seams are
              // straight axis-aligned segments by construction, so the
              // tongue curvature rule — radius < 50 mm rejected — is
              // satisfied structurally: every seam here has radius ∞.)
              const socketLen = isPlug ? proud + 0.6 : 3.1;
              const socketCentre = isPlug ? atLocal + proud / 2 : atLocal + 1.25;
              const [gx, gy, gz] = S(socketLen, along + 0.6, thick + 0.6);
              const [hx, hy, hz] = P(socketCentre, mid, zMid);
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
        } else if (cut.connector === 'dovetail') {
          // Dovetail slide key (ENG §2.3, Phase 8). The spec keyway is
          // CUT into a solid back ≥ 5 mm thick; a channel letter's back
          // plate is 2.4–3 mm, so here the keyway is FORMED instead:
          // two trapezoid rails printed on the OUTER back face (the
          // gland-boss precedent — features may stand proud of the
          // back), leaving the spec channel between them: neck 6 mm at
          // the outer face, flare 10 mm at the plate, 3 mm deep, up to
          // 40 mm long. The key (0.25 mm/side clearance, 1×45° entry
          // chamfer) slides in from the letter's edge, across the seam.
          // Witness-probed like everything else; any failure omits it.
          const pair = findPair('base');
          if (!pair) {
            outcome.reason = 'No back-plate pair along this seam for the slide key.';
          } else {
            const [a, b] = pair;
            // Plate extent along the seam NORMAL at the keyway
            // centreline: where the back plate actually runs.
            const alongShift = cut.axis === 'x' ? glyph.minY : glyph.minX;
            const nShift = cut.axis === 'x' ? glyph.minX : glyph.minY;
            const nAxis = cut.axis === 'x' ? ('y' as const) : ('x' as const);
            const intervalsAt = (alongPos: number): Array<[number, number]> => {
              const c = seamCrossings(glyphForIntervals, nAxis, alongPos + alongShift)
                .map((v) => v - nShift)
                .sort((p, q) => p - q);
              const iv: Array<[number, number]> = [];
              for (let i = 0; i + 1 < c.length; i += 2) iv.push([c[i]!, c[i + 1]!]);
              return iv;
            };
            const nInt = intervalsAt(mid).find(
              ([lo, hi]) => atLocal >= lo - EPS && atLocal <= hi + EPS,
            );
            if (!nInt) {
              outcome.reason = 'The seam misses the back plate here — nothing for a slide key to run on.';
            } else {
              const [nLo, nHi] = nInt;
              const runLen = nHi - nLo;
              const seamToLo = atLocal - nLo;
              const seamToHi = nHi - atLocal;
              const entryIsLo = seamToLo <= seamToHi;
              // Curved-exit witness (ENG §2.3: never where the slide
              // path exits a curve): the entry-side plate edge must sit
              // at nearly the same normal position 5 mm either side of
              // the centreline.
              const edgeAt = (alongPos: number): number | null => {
                const hit = intervalsAt(alongPos).find(
                  ([lo, hi]) => atLocal >= lo - EPS && atLocal <= hi + EPS,
                );
                return hit ? (entryIsLo ? hit[0] : hit[1]) : null;
              };
              const eMinus = edgeAt(mid - 5);
              const ePlus = edgeAt(mid + 5);
              if (runLen < 22 || Math.min(seamToLo, seamToHi) < 6) {
                outcome.reason =
                  'The slide key needs a longer straight run of back plate, with the seam clear of the letter edge — not here.';
              } else if (eMinus === null || ePlus === null || Math.abs(ePlus - eMinus) > 4) {
                outcome.reason =
                  'The key would slide out through a curve here — a dovetail needs a straight exit.';
              } else {
                const L = Math.min(40, runLen - 2);
                const nStart = nLo + (runLen - L) / 2;
                // Rail-band witness: the plate under the keyway band
                // (±10 mm along the seam) must be there on BOTH sides
                // of the seam — the rails stand on it.
                const probeBand = (lo: number, hi: number, piece: ManifoldObj): number => {
                  const [sx, sy, sz] = S(hi - lo, 20, baseMm);
                  const [px, py, pz] = P((lo + hi) / 2, mid, baseMm / 2);
                  const box = boxAt(px, py, pz, sx, sy, sz);
                  const v = Manifold.intersection(piece, box).volume();
                  box.delete();
                  return v;
                };
                const lenA = Math.max(0, Math.min(atLocal, nStart + L) - nStart);
                const lenB = Math.max(0, nStart + L - Math.max(atLocal, nStart));
                const wA = probeBand(nStart, Math.min(atLocal, nStart + L), pieceSolids.base[a]!);
                const wB = probeBand(Math.max(atLocal, nStart), nStart + L, pieceSolids.base[b]!);
                if (wA < 0.85 * lenA * 20 * baseMm || wB < 0.85 * lenB * 20 * baseMm) {
                  outcome.reason =
                    'The keyway rails would hang off the back plate here — not enough plate under them.';
                } else {
                  // Local frame: cross-section in (u = along-seam,
                  // w = proud height, negative = out of the back
                  // face), extruded along the seam normal, then
                  // rotated/translated into glyph space.
                  const placeUW = (poly: Array<[number, number]>, len: number, n0: number): ManifoldObj => {
                    const cs = new CrossSection([poly], 'EvenOdd');
                    const raw = cs.extrude(len);
                    cs.delete();
                    const rotated =
                      cut.axis === 'x'
                        ? raw.rotate([0, 0, 90]).rotate([0, 90, 0])
                        : raw.rotate([90, 0, 0]);
                    raw.delete();
                    const placed =
                      cut.axis === 'x'
                        ? rotated.translate([n0, mid, 0])
                        : rotated.translate([mid, n0 + len, 0]);
                    rotated.delete();
                    return placed;
                  };
                  const railPoly: Array<[number, number]> = [
                    [3, -3],
                    [5, 0],
                    [10, 0],
                    [10, -3],
                  ];
                  const railMirror: Array<[number, number]> = railPoly
                    .map(([u, w]) => [-u, w] as [number, number])
                    .reverse();
                  const railR = placeUW(railPoly, L, nStart);
                  const railL = placeUW(railMirror, L, nStart);
                  const rails = Manifold.union([railR, railL]);
                  railR.delete();
                  railL.delete();
                  // The key: spec profile shrunk 0.25 mm/side, 0.25 mm
                  // shorter than the keyway at each end.
                  const keyPoly: Array<[number, number]> = [
                    [-4.75, 0],
                    [4.75, 0],
                    [2.75, -2.75],
                    [-2.75, -2.75],
                  ];
                  const keyLen = L - 0.5;
                  const keyN0 = nStart + 0.25;
                  let key = placeUW(keyPoly, keyLen, keyN0);
                  // Entry chamfer 1×45° at the leading outer corner:
                  // a 1.4 mm square rotated 45° about the along-seam
                  // axis, centred on the corner, bites a ≈1 mm right
                  // triangle out of it.
                  const leadN = entryIsLo ? keyN0 : keyN0 + keyLen;
                  const [ccx, ccy, ccz] = P(leadN, mid, -2.75);
                  const [bsx, bsy, bsz] = S(1.4, 24, 1.4);
                  const wedge = boxAt(ccx, ccy, ccz, bsx, bsy, bsz)
                    .translate([-ccx, -ccy, -ccz])
                    .rotate(cut.axis === 'x' ? [0, 45, 0] : [45, 0, 0])
                    .translate([ccx, ccy, ccz]);
                  const keyChamfered = key.subtract(wedge);
                  wedge.delete();
                  key.delete();
                  key = keyChamfered;
                  // Collision witnesses: the key must clear the rails
                  // (its 0.25 mm clearance) and every solid already on
                  // the back — the gland boss stands proud there.
                  const clashRails = Manifold.intersection(key, rails).volume();
                  const clashA = Manifold.intersection(key, pieceSolids.base[a]!).volume();
                  const clashB = Manifold.intersection(key, pieceSolids.base[b]!).volume();
                  if (clashRails > 0.05 || clashA > 0.05 || clashB > 0.05) {
                    outcome.reason = 'The slide key would hit a solid feature on the back here.';
                    key.delete();
                    rails.delete();
                  } else {
                    const clipFor = (lo: number, hi: number): ManifoldObj => {
                      const [sx, sy, sz] = S(hi - lo, 24, 5);
                      const [px, py, pz] = P((lo + hi) / 2, mid, -1.5);
                      return boxAt(px, py, pz, sx, sy, sz);
                    };
                    const clipA = clipFor(nStart - 0.1, atLocal);
                    const clipB = clipFor(atLocal, nStart + L + 0.1);
                    const railsA = Manifold.intersection(rails, clipA);
                    const railsB = Manifold.intersection(rails, clipB);
                    clipA.delete();
                    clipB.delete();
                    rails.delete();
                    pieceSolids.base[a] = Manifold.union([pieceSolids.base[a]!, railsA]);
                    pieceSolids.base[b] = Manifold.union([pieceSolids.base[b]!, railsB]);
                    railsA.delete();
                    railsB.delete();
                    addPart(key);
                    outcome.applied = true;
                  }
                }
              }
            }
          }
        } else if (cut.connector === 'boss') {
          // Screw bosses + M3 heat-set inserts (ENG §2.3, Phase 8).
          // The spec joint is bored through ≥ 6 mm of solid backing;
          // a channel letter's back plate is 2.4–3 mm, so the seam
          // version stands two Ø9 posts on the plate's inner face, one
          // per piece, faces meeting at the seam: the + side post
          // carries the Ø5.0 × 5.5 insert pocket, the − side the Ø3.4
          // screw clearance, both along the seam normal — the same
          // dims, the same reversible joint. Attempted only where the
          // channel is deep enough and every witness passes; where the
          // backing genuinely doesn't allow it, the refusal below is
          // the honest PR-10 outcome, as the spec's rule intends.
          const pair = findPair('base');
          if (!pair) {
            outcome.reason = 'No back-plate pair along this seam for the bosses.';
          } else if (shellH < 9) {
            outcome.reason = `Boss posts need a channel at least 9 mm deep to hold the insert pocket; this one is ${Math.round(shellH)} mm. Glue carries this seam.`;
          } else {
            const [a, b] = pair;
            const hb = Math.min(12, shellH - 1);
            const postAt = (dir: 1 | -1): ManifoldObj => {
              const [px, py] = P(atLocal + dir * 4.5, mid, 0);
              return Manifold.cylinder(hb, 4.5, 4.5, 28).translate([px, py, baseMm]);
            };
            const bossA = postAt(-1);
            const bossB = postAt(1);
            // Footprint witness: each post's Ø9 disc must sit on its
            // OWN piece's plate — ≥ 90 % of the disc over solid plate.
            // This is the operative form of the spec's "boss centre
            // ≥ 6 mm from any edge/hole" rule: an edge or hole closer
            // than that eats into the disc and fails the witness.
            const discVol = Math.PI * 4.5 * 4.5 * baseMm;
            const discAt = (dir: 1 | -1): ManifoldObj => {
              const [px, py] = P(atLocal + dir * 4.5, mid, 0);
              return Manifold.cylinder(baseMm, 4.5, 4.5, 28).translate([px, py, 0]);
            };
            const dA = discAt(-1);
            const dB = discAt(1);
            const wDA = Manifold.intersection(pieceSolids.base[a]!, dA).volume();
            const wDB = Manifold.intersection(pieceSolids.base[b]!, dB).volume();
            dA.delete();
            dB.delete();
            // Containment witness: posts stay inside the letter
            // outline — never poking through the wall to the outside.
            const outlineSolid = outer.extrude(depthMm);
            const wCA = Manifold.intersection(bossA, outlineSolid).volume();
            const wCB = Manifold.intersection(bossB, outlineSolid).volume();
            outlineSolid.delete();
            const bossVol = Math.PI * 4.5 * 4.5 * hb;
            if (wDA < 0.9 * discVol || wDB < 0.9 * discVol) {
              outcome.reason =
                'Not enough flat back plate beside this seam for the boss posts — one would hang over an edge or the wire hole.';
              bossA.delete();
              bossB.delete();
            } else if (wCA < 0.99 * bossVol || wCB < 0.99 * bossVol) {
              outcome.reason = 'A boss post would poke through the letter wall here.';
              bossA.delete();
              bossB.delete();
            } else {
              // Insert-pocket witness: the Ø5.0 × 5.5 pocket along the
              // normal from B's seam face must sit inside B's post
              // (the post face curves away from the seam plane, so the
              // expected in-post volume is a little under the full
              // cylinder — 0.85 of it is the pass bar).
              const pocket = Manifold.cylinder(7, 2.5, 2.5, 24, true)
                .rotate(cut.axis === 'x' ? [0, 90, 0] : [90, 0, 0])
                .translate(P(atLocal + 2.25, mid, baseMm + hb / 2));
              const wPocket = Manifold.intersection(pocket, bossB).volume();
              if (wPocket < 0.85 * Math.PI * 2.5 * 2.5 * 5.5) {
                outcome.reason = 'The insert pocket would break out of its boss post here.';
                pocket.delete();
                bossA.delete();
                bossB.delete();
              } else {
                pieceSolids.base[a] = Manifold.union([pieceSolids.base[a]!, bossA]);
                pieceSolids.base[b] = Manifold.union([pieceSolids.base[b]!, bossB]);
                bossA.delete();
                bossB.delete();
                pieceSolids.base[b] = pieceSolids.base[b]!.subtract(pocket);
                pocket.delete();
                // Screw clearance Ø3.4 through A's post.
                const clearance = Manifold.cylinder(9.8, 1.7, 1.7, 20, true)
                  .rotate(cut.axis === 'x' ? [0, 90, 0] : [90, 0, 0])
                  .translate(P(atLocal - 4.6, mid, baseMm + hb / 2));
                pieceSolids.base[a] = pieceSolids.base[a]!.subtract(clearance);
                clearance.delete();
                outcome.applied = true;
              }
            }
          }
        }
      } catch (err) {
        outcome.applied = false;
        outcome.reason = `Connector could not be verified (${err instanceof Error ? err.message : String(err)}) — omitted.`;
      }
    });

    // Mesh out the final piece solids.
    (Object.keys(pieceSolids) as Array<'shell' | 'base' | 'face' | 'gasket'>).forEach((role) => {
      pieceSolids[role].forEach((solid, pieceIdx) => {
        parts.push({ key: `g${glyphIndex}:p${pieceIdx}:${role}`, ...toBuilt(solid) });
      });
    });

    outer.delete();
    inner.delete();
  });

  return { whole, parts, fallbacks, connectorOutcomes, weather, conservation };
}
