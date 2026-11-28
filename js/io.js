// OpenSign3D import / export.
// Imports: SVG, DXF, 3MF, STL, STEP (occt-import-js, lazy), font files.
// Exports: 3MF (colour, multi-part), binary STL, DXF (R12-style
// LWPOLYLINE), SVG, STEP AP214 (faceted, experimental), ZIP package + BOM.
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { contoursToShapes } from './geometry.js';

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const slug = name => (name || 'sign').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'sign';

/* ================================================================== */
/* Importers                                                           */
/* ================================================================== */

/** Sample every geometry element of an SVG document into contours (mm-ish user units). */
export function importSvg(text, hostEl) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg) throw new Error('No <svg> root element found.');
  hostEl.innerHTML = '';
  const live = document.importNode(svg, true);
  live.setAttribute('width', '1000'); live.setAttribute('height', '1000');
  hostEl.appendChild(live);
  const contours = [];
  const els = live.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon');
  els.forEach(el => {
    if (typeof el.getTotalLength !== 'function') return;
    const len = el.getTotalLength();
    if (!len || !isFinite(len)) return;
    const steps = Math.min(512, Math.max(24, Math.round(len / 1.5)));
    const ctm = el.getCTM();
    const pts = [];
    for (let i = 0; i < steps; i++) {
      const p = el.getPointAtLength((len * i) / steps);
      // Apply the element's CTM manually (Vector2 has no homogeneous w):
      // x' = a*x + c*y + e ; y' = b*x + d*y + f
      const x = ctm ? ctm.a * p.x + ctm.c * p.y + ctm.e : p.x;
      const y = ctm ? ctm.b * p.x + ctm.d * p.y + ctm.f : p.y;
      pts.push(new THREE.Vector2(x, -y)); // SVG y-down -> model y-up
    }
    if (pts.length >= 3) contours.push(pts);
  });
  hostEl.innerHTML = '';
  if (!contours.length) throw new Error('No usable vector geometry found in the SVG.');
  return contoursToShapes(contours);
}

/** Minimal DXF reader: LWPOLYLINE and legacy POLYLINE contours. */
export function importDxf(text) {
  const lines = text.split(/\r?\n/).map(s => s.trim());
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i], lines[i + 1]]);
  const contours = [];
  let cur = null, pendingX = null;
  const flush = () => { if (cur && cur.length >= 3) contours.push(cur); cur = null; pendingX = null; };
  for (const [code, val] of pairs) {
    if (code === '0' && (val === 'LWPOLYLINE' || val === 'POLYLINE')) { flush(); cur = []; }
    else if (code === '0' && val !== 'VERTEX') { if (cur && val !== 'SEQEND') flush(); }
    else if (cur) {
      if (code === '10') pendingX = parseFloat(val);
      else if (code === '20' && pendingX !== null) { cur.push(new THREE.Vector2(pendingX, parseFloat(val))); pendingX = null; }
    }
  }
  flush();
  if (!contours.length) throw new Error('No LWPOLYLINE/POLYLINE contours found in the DXF.');
  return contoursToShapes(contours);
}

export function importStl(arrayBuffer) {
  const loader = new STLLoader();
  const geo = loader.parse(arrayBuffer);
  geo.computeVertexNormals();
  return geo;
}

/** 3MF import: reads the first model file in the package and merges its meshes. */
export async function import3mf(arrayBuffer) {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const modelName = Object.keys(zip.files).find(n => /3dmodel\.model$/i.test(n)) || '3D/3dmodel.model';
  const file = zip.file(modelName);
  if (!file) throw new Error('No 3D model part found inside the 3MF package.');
  const xml = await file.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const geos = [];
  doc.querySelectorAll('mesh').forEach(mesh => {
    const verts = [];
    mesh.querySelectorAll('vertex').forEach(v => verts.push([+v.getAttribute('x'), +v.getAttribute('y'), +v.getAttribute('z')]));
    const pos = [];
    mesh.querySelectorAll('triangle').forEach(t => {
      for (const attr of ['v1', 'v2', 'v3']) {
        const v = verts[+t.getAttribute(attr)];
        if (v) pos.push(v[0], v[1], v[2]);
      }
    });
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      geos.push(g);
    }
  });
  if (!geos.length) throw new Error('No meshes found in the 3MF.');
  return geos;
}

const OCCT_BASE = 'https://unpkg.com/occt-import-js@0.0.23/dist/';
let occtPromise = null;
/** STEP import via occt-import-js WASM (loaded lazily; needs network the first time). */
export async function importStep(arrayBuffer) {
  if (!occtPromise) {
    occtPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = OCCT_BASE + 'occt-import-js.js';
      s.onload = resolve; s.onerror = () => reject(new Error('Could not load occt-import-js from CDN.'));
      document.head.appendChild(s);
    }).then(() => window.occtimportjs({ locateFile: f => OCCT_BASE + f }));
  }
  const occt = await occtPromise;
  const result = occt.ReadStepFile(new Uint8Array(arrayBuffer), null);
  if (!result || !result.success || !result.meshes || !result.meshes.length) {
    throw new Error('STEP file could not be read (no meshes returned).');
  }
  return result.meshes.map(m => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
    if (m.attributes.normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
    if (m.index) g.setIndex(m.index.array);
    if (!m.attributes.normal) g.computeVertexNormals();
    return g;
  });
}

/* ================================================================== */
/* 3MF export (vendor-neutral, named objects + basematerials)         */
/* ================================================================== */

function geometryXml(geo, materialIndex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position;
  let verts = '', tris = '';
  for (let i = 0; i < pos.count; i++) {
    verts += `<vertex x="${pos.getX(i).toFixed(3)}" y="${pos.getY(i).toFixed(3)}" z="${pos.getZ(i).toFixed(3)}"/>`;
  }
  for (let i = 0; i < pos.count; i += 3) {
    tris += `<triangle v1="${i}" v2="${i + 1}" v3="${i + 2}" pid="1" p1="${materialIndex}"/>`;
  }
  return { verts, tris };
}

export function build3mf(parts, name) {
  // parts: [{ id, name, geometry, colorHex }]
  const zip = new JSZip();
  const mats = parts.map((p, i) =>
    `<base name="${p.name}" displaycolor="${p.colorHex.replace('#', '').toUpperCase()}FF"/>`).join('');
  let objects = '', items = '';
  parts.forEach((p, i) => {
    const { verts, tris } = geometryXml(p.geometry, i);
    const oid = i + 2;
    objects += `<object id="${oid}" name="${p.name}" type="model"><mesh><vertices>${verts}</vertices><triangles>${tris}</triangles></mesh></object>`;
    items += `<item objectid="${oid}"/>`;
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">
<metadata name="Application">OpenSign3D</metadata>
<metadata name="Title">${name}</metadata>
<resources><basematerials id="1">${mats}</basematerials>${objects}</resources>
<build>${items}</build></model>`;
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`);
  zip.folder('_rels').file('.rels', `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`);
  zip.folder('3D').file('3dmodel.model', model);
  return zip.generateAsync({ type: 'blob', mimeType: 'model/3mf' });
}

/* ================================================================== */
/* STL / DXF / SVG / STEP exports                                      */
/* ================================================================== */

const stlExporter = new STLExporter();
export function buildStlBlob(geometry) {
  const mesh = new THREE.Mesh(geometry);
  const data = stlExporter.parse(mesh, { binary: true });
  return new Blob([data], { type: 'model/stl' });
}

/** Nearest AutoCAD Colour Index for a #rrggbb colour (DXF group 62). */
const ACI_PALETTE = [
  [1, 255, 0, 0], [2, 255, 255, 0], [3, 0, 255, 0], [4, 0, 255, 255], [5, 0, 0, 255],
  [6, 255, 0, 255], [7, 255, 255, 255], [8, 128, 128, 128], [9, 192, 192, 192],
  [10, 255, 0, 0], [20, 255, 127, 0], [30, 255, 170, 0], [40, 255, 255, 0], [50, 170, 255, 0],
  [60, 0, 255, 0], [70, 0, 255, 127], [80, 0, 255, 255], [90, 0, 170, 255], [100, 0, 0, 255],
  [110, 127, 0, 255], [120, 255, 0, 255], [130, 255, 0, 127], [150, 0, 127, 255],
  [170, 0, 255, 170], [190, 127, 255, 0], [210, 255, 127, 127], [230, 200, 200, 200],
  [250, 51, 51, 51], [251, 80, 80, 80], [252, 105, 105, 105], [253, 150, 150, 150],
  [254, 215, 215, 215], [255, 255, 255, 255]
];
export function hexToAci(hex) {
  const n = parseInt(String(hex || '#000000').replace('#', ''), 16);
  if (isNaN(n)) return 7;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  let best = 7, bestD = Infinity;
  for (const [aci, pr, pg, pb] of ACI_PALETTE) {
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (d < bestD) { bestD = d; best = aci; }
  }
  return best;
}

/** Closed contours -> DXF text (minimal R12-style header, LWPOLYLINE entities). */
export function buildDxf(contoursWithTransforms) {
  // R12 (AC1009) with legacy POLYLINE/VERTEX entities. LWPOLYLINE
  // would require AC1014+, and strict CAD/CAM readers reject or drop
  // it in an R12 file; POLYLINE is the R12-native closed contour and
  // the dialect laser/CNC software accepts most widely.
  let out = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES'];
  for (const { pts, dx = 0, dy = 0, layer = 'CUT', colorHex } of contoursWithTransforms) {
    out.push('0', 'POLYLINE', '8', layer, ...(colorHex ? ['62', String(hexToAci(colorHex))] : []), '66', '1', '70', '1');
    for (const p of pts) {
      out.push('0', 'VERTEX', '8', layer, '10', (p.x + dx).toFixed(3), '20', (p.y + dy).toFixed(3), '30', '0');
    }
    out.push('0', 'SEQEND', '8', layer);
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}

export function contoursToSvgPath(contoursWithTransforms) {
  return contoursWithTransforms.map(({ pts, dx = 0, dy = 0 }) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${(p.x + dx).toFixed(2)},${(-(p.y + dy)).toFixed(2)}`).join(' ') + ' Z'
  ).join(' ');
}

export function buildSvg(contoursWithTransforms, widthMm, heightMm) {
  const d = contoursToSvgPath(contoursWithTransforms);
  // Frame the actual content, not the caller's nominal sheet size:
  // model Y runs negative for descenders and overshoot, so a viewBox
  // anchored at the baseline clips them, and a laser importing the
  // file at face value would cut a clipped, short sign. (SVG y is
  // -modelY, so the box top is -maxY.)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const { pts, dx = 0, dy = 0 } of contoursWithTransforms) {
    for (const p of pts) {
      if (p.x + dx < minX) minX = p.x + dx;
      if (p.x + dx > maxX) maxX = p.x + dx;
      if (p.y + dy < minY) minY = p.y + dy;
      if (p.y + dy > maxY) maxY = p.y + dy;
    }
  }
  if (!isFinite(minX)) { minX = 0; minY = 0; maxX = widthMm; maxY = heightMm; }
  const stroke = (contoursWithTransforms.find(c => c.colorHex) || {}).colorHex || '#000';
  // Round the frame outward to 0.1mm so no point sits on or outside
  // the edge after the path's own 2-decimal rounding.
  const vbX = Math.floor(minX * 10) / 10;
  const vbY = Math.floor(-maxY * 10) / 10;
  const w = Math.ceil(maxX * 10) / 10 - vbX;
  const h = Math.ceil(-minY * 10) / 10 - vbY;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(1)}mm" height="${h.toFixed(1)}mm" viewBox="${vbX.toFixed(1)} ${vbY.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}">
<path d="${d}" fill="none" stroke="${stroke}" stroke-width="0.25"/>
</svg>`;
}

/**
 * Faceted STEP AP214 writer: one ADVANCED_FACE (POLY_LOOP) per triangle,
 * grouped into a CLOSED_SHELL per part. Experimental — opens in most CAD
 * viewers as a faceted B-Rep; it is not a smooth analytic solid.
 */
export function buildStep(parts, name) {
  const lines = [];
  let id = 0;
  const nid = () => ++id;
  const fmt = n => {
    const s = n.toFixed(4);
    return s.includes('.') ? s : s + '.0';
  };
  const bodies = [];
  for (const part of parts) {
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    const pos = g.attributes.position;
    const faceIds = [];
    for (let i = 0; i < pos.count; i += 3) {
      const ptIds = [];
      for (let k = 0; k < 3; k++) {
        const pid = nid();
        lines.push(`#${pid}=CARTESIAN_POINT('',(${fmt(pos.getX(i + k))},${fmt(pos.getY(i + k))},${fmt(pos.getZ(i + k))}));`);
        ptIds.push(pid);
      }
      const loopId = nid();
      lines.push(`#${loopId}=POLY_LOOP('',(#${ptIds.join(',#')}));`);
      const [ax, ay, az] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const ux = pos.getX(i + 1) - ax, uy = pos.getY(i + 1) - ay, uz = pos.getZ(i + 1) - az;
      const vx = pos.getX(i + 2) - ax, vy = pos.getY(i + 2) - ay, vz = pos.getZ(i + 2) - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const locId = nid();
      lines.push(`#${locId}=CARTESIAN_POINT('',(${fmt(ax)},${fmt(ay)},${fmt(az)}));`);
      const dirId = nid();
      lines.push(`#${dirId}=DIRECTION('',(${fmt(nx)},${fmt(ny)},${fmt(nz)}));`);
      const refId = nid();
      const rl = Math.hypot(ux, uy, uz) || 1;
      lines.push(`#${refId}=DIRECTION('',(${fmt(ux / rl)},${fmt(uy / rl)},${fmt(uz / rl)}));`);
      const placeId = nid();
      lines.push(`#${placeId}=AXIS2_PLACEMENT_3D('',#${locId},#${dirId},#${refId});`);
      const planeId = nid();
      lines.push(`#${planeId}=PLANE('',#${placeId});`);
      const boundId = nid();
      lines.push(`#${boundId}=FACE_BOUND('',#${loopId},.T.);`);
      const faceId = nid();
      lines.push(`#${faceId}=ADVANCED_FACE('',(#${boundId}),#${planeId},.T.);`);
      faceIds.push(faceId);
    }
    const shellId = nid();
    lines.push(`#${shellId}=CLOSED_SHELL('',(#${faceIds.join(',#')}));`);
    const brepId = nid();
    lines.push(`#${brepId}=FACETED_BREP('${part.name}',#${shellId});`);
    bodies.push(brepId);
  }
  const header = [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('OpenSign3D faceted export'),'2;1');`,
    `FILE_NAME('${name}.step','2026-11-28T00:00:00',('OpenSign3D'),('OpenSign3D'),'OpenSign3D','','');`,
    `FILE_SCHEMA(('AP214IS'));`,
    'ENDSEC;',
    'DATA;'
  ];
  const footer = ['ENDSEC;', 'END-ISO-10303-21;'];
  // FACETED_BREP items are the solids; no further wrapper entity is needed.
  void bodies;
  return [...header, ...lines, ...footer].join('\n');
}

/* ================================================================== */
/* ZIP fabrication package                                             */
/* ================================================================== */

export async function buildPackage({ parts, contoursNested, svgW, svgH, bom, name, dxfText, svgText }) {
  const zip = new JSZip();
  const threeMf = await build3mf(parts, name);
  zip.file(`${slug(name)}.3mf`, threeMf);
  const partsFolder = zip.folder('parts-stl');
  for (const p of parts) partsFolder.file(`${p.name}.stl`, buildStlBlob(p.geometry));
  zip.file(`${slug(name)}-cut.dxf`, dxfText);
  zip.file(`${slug(name)}-cut.svg`, svgText);
  const bomText =
`OpenSign3D — Bill of Materials (estimate)
Sign: ${name}
Overall size: ${bom.widthMm.toFixed(0)} x ${bom.heightMm.toFixed(0)} x ${bom.depthMm.toFixed(0)} mm (W x H x D)

Filament (all printed parts, PLA @ 1.24 g/cm3): ${bom.filamentG.toFixed(0)} g
LED strip (one run per letter outline): ${bom.ledM.toFixed(2)} m of 12V strip (14.4 W/m class)
12V PSU recommended: ${bom.psuW} W (load + 25% headroom, rounded up)

Package contents:
- ${slug(name)}.3mf         vendor-neutral, named parts with colours
- parts-stl/*.stl           per-part binary STL (geometry only, no colour)
- ${slug(name)}-cut.dxf     nested face/back outlines for laser / CNC
- ${slug(name)}-cut.svg     same outlines as SVG

Estimates only — weigh a test print and measure your strip before ordering.
Generated by OpenSign3D.
`;
  zip.file('BOM.txt', bomText);
  return zip.generateAsync({ type: 'blob' });
}

export { slug };
