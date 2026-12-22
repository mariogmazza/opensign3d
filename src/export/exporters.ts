import { zipSync, strToU8 } from 'fflate';
import { isExportPermit, type ExportPermit } from '../checks/assess';
import type { KitPart } from '../kernel/part-set';
import type { BuiltMesh } from '../kernel/build-solid';
import { bakeOrientation, meshTriangles, totalRotation } from '../printability/mesh-math';
import { buildAssemblyData, assemblyMapSvg, buildCardsHtml, startHereText, wiringDiagramSvg } from './assembly';
import { ringsToSvgPath } from '../text-layout/layout';

/**
 * exporters (TECH-PLAN §2 module 10) — hand-written format writers.
 *
 * STRUCTURAL GATE: every public function in this module takes an
 * ExportPermit and verifies it at runtime before producing a single
 * byte. A permit exists only when checks.assessAll found no error
 * (checks/assess.ts issueExportPermit). There is no other entry point:
 * raw project state or raw part arrays cannot be exported, by
 * construction and by the runtime brand check below.
 */

function requirePermit(permit: ExportPermit): ExportPermit {
  if (!isExportPermit(permit)) {
    throw new Error(
      'Export refused: this design has not passed the checks gate. Fix the red checks first — nothing downloads from a failing design.',
    );
  }
  return permit;
}

/** The part's mesh baked into its approved print orientation, resting
 *  on z=0 — the same rotation the printability engine measured. */
export function partPrintMesh(permit: ExportPermit, part: KitPart): BuiltMesh {
  requirePermit(permit);
  const report = permit.print.parts.find((r) => r.partId === part.id);
  const rot = report?.orientation.rotDeg ?? ([0, 0, 0] as [number, number, number]);
  return bakeOrientation(part.mesh, totalRotation(rot, part.preRotZ));
}

/* ---------------- STL (binary, per part) ---------------- */

export function buildStl(permit: ExportPermit, part: KitPart): Uint8Array {
  requirePermit(permit);
  const mesh = partPrintMesh(permit, part);
  const tris = meshTriangles(mesh);
  const bytes = new Uint8Array(84 + tris.length * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, tris.length, true);
  let off = 84;
  for (const t of tris) {
    view.setFloat32(off, t.normal[0], true);
    view.setFloat32(off + 4, t.normal[1], true);
    view.setFloat32(off + 8, t.normal[2], true);
    const verts = [t.a, t.b, t.c];
    verts.forEach((v, i) => {
      view.setFloat32(off + 12 + i * 12, v[0], true);
      view.setFloat32(off + 16 + i * 12, v[1], true);
      view.setFloat32(off + 20 + i * 12, v[2], true);
    });
    view.setUint16(off + 48, 0, true);
    off += 50;
  }
  return bytes;
}

export function buildStlZip(permit: ExportPermit): Uint8Array {
  requirePermit(permit);
  const files: Record<string, Uint8Array> = {};
  for (const part of permit.parts) {
    files[part.file] = buildStl(permit, part);
  }
  return zipSync(files);
}

/* ---------------- 3MF (one file, named parts in print order) -------- */

export function build3mf(permit: ExportPermit): Uint8Array {
  requirePermit(permit);
  const ordered = [...permit.parts].sort((a, b) => a.printOrder - b.printOrder);
  const objects: string[] = [];
  const items: string[] = [];
  let cursorX = 0;
  ordered.forEach((part, i) => {
    const mesh = partPrintMesh(permit, part);
    const stride = mesh.numProp;
    const vCount = mesh.vertProperties.length / stride;
    const verts: string[] = [];
    for (let v = 0; v < vCount; v++) {
      verts.push(
        `<vertex x="${f(mesh.vertProperties[v * stride]!)}" y="${f(mesh.vertProperties[v * stride + 1]!)}" z="${f(mesh.vertProperties[v * stride + 2]!)}"/>`,
      );
    }
    const tris: string[] = [];
    for (let t = 0; t + 2 < mesh.triVerts.length; t += 3) {
      tris.push(
        `<triangle v1="${mesh.triVerts[t]}" v2="${mesh.triVerts[t + 1]}" v3="${mesh.triVerts[t + 2]}"/>`,
      );
    }
    const oid = i + 1;
    objects.push(
      `<object id="${oid}" name="${xmlEscape(part.id)}" type="model"><mesh><vertices>${verts.join('')}</vertices><triangles>${tris.join('')}</triangles></mesh></object>`,
    );
    // Lay the build items in a row so nothing overlaps on the plate.
    const width = part.sizeMm[0];
    items.push(
      `<item objectid="${oid}" transform="1 0 0 0 1 0 0 0 1 ${f(cursorX)} 0 0"/>`,
    );
    cursorX += width + 10;
  });
  const model =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
    `<resources>${objects.join('')}</resources><build>${items.join('')}</build></model>`;
  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`;
  const rels =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    '3D/3dmodel.model': strToU8(model),
  });
}

function f(n: number): string {
  return (Math.round(n * 1000) / 1000).toString();
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ---------------- DXF + SVG of the face outlines -------------------- */

export function buildDxf(permit: ExportPermit): string {
  requirePermit(permit);
  const { layout } = permit;
  const out: string[] = [
    '0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015',
    '9', '$INSUNITS', '70', '4', // millimetres
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
  ];
  layout.glyphs.forEach((glyph, gi) => {
    for (const ring of glyph.rings) {
      out.push(
        '0', 'LWPOLYLINE',
        '8', `FACE-${gi + 1}`,
        '90', String(ring.points.length),
        '70', '1', // closed
      );
      for (const [x, y] of ring.points) {
        out.push('10', f(x), '20', f(y));
      }
    }
  });
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n') + '\n';
}

export function buildFacesSvg(permit: ExportPermit): string {
  requirePermit(permit);
  const { layout } = permit;
  const W = Math.max(1, layout.widthMm);
  const H = Math.max(1, layout.heightMm);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${Math.round(W)}" height="${Math.round(H)}">` +
    `<path d="${ringsToSvgPath(layout.rings, H)}" fill="none" stroke="#21303E" stroke-width="0.7"/></svg>`
  );
}

/* ---------------- the full print kit ZIP ---------------------------- */

export function buildKitZip(permit: ExportPermit): Uint8Array {
  requirePermit(permit);
  const data = buildAssemblyData(permit);
  const files: Record<string, Uint8Array> = {};
  for (const part of permit.parts) {
    files[part.file] = buildStl(permit, part);
  }
  const slug = permit.projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'sign';
  files[`${slug}.3mf`] = build3mf(permit);
  files['faces.dxf'] = strToU8(buildDxf(permit));
  files['faces.svg'] = strToU8(buildFacesSvg(permit));
  files['assembly-map.svg'] = strToU8(assemblyMapSvg(permit));
  if (data.wiring) files['wiring-diagram.svg'] = strToU8(wiringDiagramSvg(permit));
  files['assembly.json'] = strToU8(JSON.stringify(data, null, 2));
  files['build-cards.html'] = strToU8(buildCardsHtml(permit, data));
  files['START-HERE.txt'] = strToU8(startHereText(permit, data));
  return zipSync(files);
}
