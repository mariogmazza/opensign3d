import type { BuiltMesh } from './build-solid';
import type { PartsBuildResult } from './build-parts';
import { CONNECTORS, type ConnectorId, type Piece } from '../splitting/planner';
import { filamentGrams, type Material } from '../data/materials';

/**
 * part-set — assembles the kernel's raw part meshes into the kit's part
 * list (TECH-PLAN §2 module 10 input). Pure data work: ids, file names,
 * print order (ENG §2.5 + R19/R20), sizes and filament weights from the
 * REAL kernel volumes × the material table's density.
 */

/** Face plate thickness, mm (ENG §1: 2 mm printed diffuser). Lives in
 *  this light module — NOT in build-parts — so UI/state code can use the
 *  constant without dragging the Manifold kernel into the initial
 *  bundle (Phase 9 diet). build-parts re-exports it for compatibility. */
export const FACE_T_MM = 2;

export type PartRole = 'base' | 'shell' | 'face' | 'connector' | 'gasket';

export interface KitPart {
  id: string;
  glyphIndex: number;
  char: string;
  /** Planner piece number (1-based, fit-test piece is 1); null for
   *  connector parts, which belong to a cut, not a piece. */
  pieceNumber: number | null;
  role: PartRole;
  connector?: ConnectorId;
  cutIndex?: number;
  name: string;
  file: string;
  mesh: BuiltMesh;
  volumeMm3: number;
  grams: number;
  sizeMm: [number, number, number];
  /** Planner placement: piece sits rotated 90° on the bed. */
  preRotZ: 0 | 90;
  /** Base parts of the cable-exit letter carry the gland boss below
   *  z=0 — the printability chain offers them a boss-up pose. */
  hasGlandBoss?: boolean;
  printOrder: number;
  /** Glyph-local piece rectangle (split pieces only) — the printability
   *  engine uses it for seam-face zones and the re-split fix. */
  rect?: { x0: number; y0: number; x1: number; y1: number };
  /** The glyph's min corner in sign space — kernel meshes are built in
   *  glyph-local coordinates, so sign-space data (plan cuts) converts
   *  through this offset. */
  glyphMin: [number, number];
}

export function meshSizeMm(mesh: BuiltMesh): [number, number, number] {
  const stride = mesh.numProp;
  let x0 = Infinity;
  let y0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let z1 = -Infinity;
  const n = mesh.vertProperties.length / stride;
  for (let i = 0; i < n; i++) {
    const x = mesh.vertProperties[i * stride]!;
    const y = mesh.vertProperties[i * stride + 1]!;
    const z = mesh.vertProperties[i * stride + 2]!;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (z < z0) z0 = z;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
    if (z > z1) z1 = z;
  }
  if (!Number.isFinite(x0)) return [0, 0, 0];
  return [x1 - x0, y1 - y0, z1 - z0];
}

const ROLE_NAMES: Record<Exclude<PartRole, 'connector'>, string> = {
  base: 'back plate',
  shell: 'letter shell',
  face: 'front face',
  gasket: 'face gasket cord — print in TPU 95A',
};

/** The gasket cord is TPU whatever the sign is printed in (ENG §4.2). */
export const TPU_DENSITY = 1.21;

export interface GlyphPieceMap {
  glyphIndex: number;
  char: string;
  minX: number;
  minY: number;
  /** Plan pieces for this glyph, in the exact order they were handed to
   *  the kernel (kernel piece indices follow this order). */
  pieces: Piece[];
}

export function assemblePartSet(args: {
  glyphMaps: GlyphPieceMap[];
  result: PartsBuildResult;
  material: Material;
  /** Glyph hosting the cable gland boss (weather), if any. */
  glandGlyphIndex?: number | null;
}): KitPart[] {
  const { glyphMaps, result, material } = args;
  const byKey = new Map(result.parts.map((p) => [p.key, p] as const));
  const parts: KitPart[] = [];

  const slug = (c: string) => (c.toLowerCase().match(/[a-z0-9]/) ? c.toLowerCase() : 'x');
  const pad = (n: number) => String(n).padStart(2, '0');

  for (const gm of glyphMaps) {
    gm.pieces.forEach((piece, inputIdx) => {
      for (const role of ['base', 'shell', 'face', 'gasket'] as const) {
        const mesh = byKey.get(`g${gm.glyphIndex}:p${inputIdx}:${role}`);
        if (!mesh || mesh.volumeMm3 <= 0) continue;
        const id = `${pad(piece.number)}-${slug(piece.char)}-${role}`;
        parts.push({
          id,
          glyphIndex: gm.glyphIndex,
          char: piece.char,
          pieceNumber: piece.number,
          role,
          name: `Piece ${piece.number} · ${piece.char} — ${ROLE_NAMES[role]}`,
          file: `parts/${id}.stl`,
          mesh,
          volumeMm3: mesh.volumeMm3,
          grams:
            role === 'gasket'
              ? (mesh.volumeMm3 / 1000) * TPU_DENSITY
              : filamentGrams(material, mesh.volumeMm3),
          hasGlandBoss:
            role === 'base' && args.glandGlyphIndex != null && args.glandGlyphIndex === gm.glyphIndex
              ? true
              : undefined,
          sizeMm: meshSizeMm(mesh),
          preRotZ: piece.rotated ? 90 : 0,
          printOrder: 0,
          rect: { ...piece.rect },
          glyphMin: [gm.minX, gm.minY],
        });
      }
    });
  }

  // Connector parts (bridges, keys, pins) — one per applied cut.
  for (const outcome of result.connectorOutcomes) {
    if (!outcome.applied || outcome.connector === 'none') continue;
    const mesh = byKey.get(`g${outcome.glyphIndex}:cut${outcome.cutIndex}:${outcome.connector}`);
    if (!mesh || mesh.volumeMm3 <= 0) continue;
    const gm = glyphMaps.find((g) => g.glyphIndex === outcome.glyphIndex);
    const spec = CONNECTORS[outcome.connector as ConnectorId];
    const id = `c${outcome.glyphIndex + 1}-${outcome.cutIndex + 1}-${outcome.connector}`;
    parts.push({
      id,
      glyphIndex: outcome.glyphIndex,
      char: gm?.char ?? '?',
      pieceNumber: null,
      role: 'connector',
      connector: outcome.connector as ConnectorId,
      cutIndex: outcome.cutIndex,
      name: `${spec.name} — letter ${gm?.char ?? '?'}, seam ${outcome.cutIndex + 1}`,
      file: `parts/${id}.stl`,
      mesh,
      volumeMm3: mesh.volumeMm3,
      grams: filamentGrams(material, mesh.volumeMm3),
      sizeMm: meshSizeMm(mesh),
      preRotZ: 0,
      printOrder: 0,
      glyphMin: [gm?.minX ?? 0, gm?.minY ?? 0],
    });
  }

  // Print order (ENG §2.5 + R19): the fit-test piece's parts first (so
  // the user can dry-fit a joint + strip before committing filament),
  // then bases, shells, connectors, faces — each by piece number.
  const roleRank: Record<PartRole, number> = { base: 0, shell: 1, connector: 2, face: 3, gasket: 4 };
  const fitTestNumber = glyphMaps
    .flatMap((g) => g.pieces)
    .find((p) => p.isFitTest)?.number;
  const ordered = [...parts].sort((a, b) => {
    const aFit = a.pieceNumber !== null && a.pieceNumber === fitTestNumber ? 0 : 1;
    const bFit = b.pieceNumber !== null && b.pieceNumber === fitTestNumber ? 0 : 1;
    if (aFit !== bFit) return aFit - bFit;
    if (aFit === 0 && bFit === 0) return roleRank[a.role] - roleRank[b.role];
    if (roleRank[a.role] !== roleRank[b.role]) return roleRank[a.role] - roleRank[b.role];
    return (a.pieceNumber ?? 99) - (b.pieceNumber ?? 99);
  });
  ordered.forEach((p, i) => {
    p.printOrder = i + 1;
  });
  return ordered;
}

export function totalGrams(parts: KitPart[]): number {
  return parts.reduce((s, p) => s + p.grams, 0);
}
