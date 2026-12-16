// OpenSign3D import / export.
// Imports: SVG, DXF, 3MF, STL, STEP (occt-import-js, lazy), font files.
// Exports: 3MF (colour, multi-part), binary STL, DXF (R12-style
// LWPOLYLINE), SVG, STEP AP214 (faceted, experimental), ZIP package + BOM.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { contoursToShapes } from './geometry.js';
import { rgbaMask, traceMask } from './raster.js';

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
export function importSvg(text) {
  // Parse detached XML; never insert user markup into the live page.
  const parsed = new SVGLoader().parse(text);
  const shapes=[];
  const flip=p=>new THREE.Vector2(p.x,-p.y);
  for(const path of parsed.paths) {
    const style=path.userData?.style;
    if(style?.fill==='none' || Number(style?.fillOpacity)===0) continue;
    for(const shape of SVGLoader.createShapes(path)) {
      const pts=shape.extractPoints(24);
      const result=new THREE.Shape(pts.shape.map(flip));
      for(const hole of pts.holes)result.holes.push(new THREE.Path(hole.map(flip)));
      shapes.push(result);
    }
  }
  if(!shapes.length)throw Error('No filled vector outlines found. Convert text and strokes to paths first.');
  return shapes;
}

export async function importRaster(file,foreground,threshold){
  const bitmap=await createImageBitmap(file);
  try{
    const scale=Math.min(1,256/Math.max(bitmap.width,bitmap.height));
    const w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0,w,h);
    const mask=rgbaMask(ctx.getImageData(0,0,w,h).data,foreground,threshold);
    const contours=traceMask(mask,w,h).map(loop=>loop.map(([x,y])=>new THREE.Vector2(x,-y)));
    return contoursToShapes(contours);
  }finally{bitmap.close();}
}

export function validateMesh(geo) {
  const pos=geo?.getAttribute('position');
  const count=geo?.index?.count ?? pos?.count;
  if(!pos || !count || count%3!==0)throw Error('No valid triangle mesh found.');
  for(let i=0;i<pos.count;i++)if(![pos.getX(i),pos.getY(i),pos.getZ(i)].every(Number.isFinite))throw Error('Mesh has invalid coordinates.');
  if(geo.index)for(let i=0;i<geo.index.count;i++)if(geo.index.getX(i)<0||geo.index.getX(i)>=pos.count)throw Error('Mesh has invalid triangle indices.');
  geo.computeBoundingBox();
  geo.computeVertexNormals();
  return geo;
}
export function importObj(text) {
  const group=new OBJLoader().parse(text);
  const result=[];
  group.updateMatrixWorld(true);
  group.traverse(obj=>{
    if(obj.isMesh)result.push(validateMesh(obj.geometry.clone().applyMatrix4(obj.matrixWorld)));
  });
  if(!result.length)throw Error('OBJ contains no triangle surfaces.');
  return result;
}
export function importPly(buffer) {
  const geo=new PLYLoader().parse(buffer);
  if(!geo.index)throw Error('Point-cloud PLY is not a printable surface.');
  return validateMesh(geo);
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
  return validateMesh(geo);
}

/** 3MF import: reads the first model file in the package and merges its meshes. */
export async function import3mf(arrayBuffer) {
  const zip=await JSZip.loadAsync(arrayBuffer);
  const modelName=Object.keys(zip.files).find(n=>/^3d\/3dmodel\.model$/i.test(n)) || Object.keys(zip.files).find(n=>/\.model$/i.test(n));
  const file=modelName&&zip.file(modelName);
  if(!file)throw Error('No model part found in 3MF.');
  const xml=await file.async('string');
  if(xml.length>100*1024*1024)throw Error('Expanded 3MF model exceeds limit.');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  const root=doc.documentElement;
  if(root.localName!=='model'||doc.querySelector('parsererror'))throw Error('Invalid 3MF XML.');
  const children=(node,name)=>Array.from(node?.children||[]).filter(el=>el.localName===name);
  const child=(node,name)=>children(node,name)[0];
  const units={micron:.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000};
  const scale=units[root.getAttribute('unit')||'millimeter'];
  if(!scale)throw Error('Unsupported 3MF unit.');
  const objects=new Map(children(child(root,'resources'),'object').map(el=>[el.getAttribute('id'),el]));
  const transform=el=>{
    const raw=el.getAttribute('transform');
    if(!raw)return new THREE.Matrix4();
    const v=raw.trim().split(/\s+/).map(Number);
    if(v.length!==12||!v.every(Number.isFinite))throw Error('Invalid 3MF transform.');
    return new THREE.Matrix4().set(v[0],v[3],v[6],v[9],v[1],v[4],v[7],v[10],v[2],v[5],v[8],v[11],0,0,0,1);
  };
  const output=[];
  let totalTriangles=0;
  function visit(id,matrix,ancestors) {
    if(ancestors.has(id)||ancestors.size>32)throw Error('Cyclic or too deeply nested 3MF assembly.');
    const obj=objects.get(id);if(!obj)throw Error('Missing 3MF object '+id);
    const mesh=child(obj,'mesh');
    if(mesh){
      const vertices=children(child(mesh,'vertices'),'vertex').map(v=>['x','y','z'].map(k=>Number(v.getAttribute(k))));
      const triangles=children(child(mesh,'triangles'),'triangle');
      totalTriangles+=triangles.length;
      if(totalTriangles>2000000)throw Error('3MF exceeds two million imported triangles.');
      const positions=[];
      for(const tri of triangles){
        const order=matrix.determinant()<0?['v1','v3','v2']:['v1','v2','v3'];
        for(const k of order){const v=vertices[Number(tri.getAttribute(k))];if(!v)throw Error('Invalid 3MF vertex reference.');positions.push(...v);}
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geo.applyMatrix4(matrix);geo.scale(scale,scale,scale);
      output.push(validateMesh(geo));
    }else{
      const next=new Set(ancestors);next.add(id);
      for(const component of children(child(obj,'components'),'component')){
        if(Array.from(component.attributes).some(a=>a.localName==='path'))throw Error('External 3MF component files are not supported.');
        visit(component.getAttribute('objectid'),matrix.clone().multiply(transform(component)),next);
      }
    }
  }
  for(const item of children(child(root,'build'),'item')){
    if(Array.from(item.attributes).some(a=>a.localName==='path'))throw Error('External 3MF build items are not supported.');
    visit(item.getAttribute('objectid'),transform(item),new Set());
  }
  if(!output.length)throw Error('No build meshes found in 3MF.');
  return output;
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
  const occt = await occtPromise.catch(err=>{occtPromise=null;throw err;});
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

const xmlEscape=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
function geometryXml(geo, propertyId, propertyIndex, useObjectColor) {
  const pos=geo.attributes.position, index=geo.index;
  const count=index?.count??pos.count;
  const vertices=new Map(), verts=[], tris=[];
  function vertex(i){
    const coords=[pos.getX(i),pos.getY(i),pos.getZ(i)];
    if(!coords.every(Number.isFinite))throw Error('Invalid export coordinates.');
    const key=coords.map(v=>Number(v.toFixed(5))).join(',');
    if(!vertices.has(key)){
      vertices.set(key,verts.length);
      const [x,y,z]=key.split(',');
      verts.push('<vertex x="'+x+'" y="'+y+'" z="'+z+'"/>');
    }
    return vertices.get(key);
  }
  for(let i=0;i<count;i+=3){
    const ids=[0,1,2].map(k=>vertex(index?index.getX(i+k):i+k));
    if(new Set(ids).size!==3)continue;
    const property=useObjectColor?'':' pid="'+propertyId+'" p1="'+propertyIndex+'"';
    tris.push('<triangle v1="'+ids[0]+'" v2="'+ids[1]+'" v3="'+ids[2]+'"'+property+'/>');
  }
  if(!tris.length)throw Error('No non-degenerate triangles to export.');
  return {verts:verts.join(''),tris:tris.join('')};
}

export function build3mf(parts, name, { assembly = false, orcaColors = false } = {}) {
  // parts: [{ id, name, geometry, colorHex }]
  const zip = new JSZip();
  if (assembly && orcaColors) throw Error('Use Standard 3MF to keep positioned parts together.');
  const color = p => {
    const rgb=String(p.colorHex).replace(/^#/, '').toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(rgb)) throw Error('Invalid export part colour.');
    return '#' + rgb + 'FF';
  };
  const palette = new Map();
  if (orcaColors) for (const part of parts) {
    const rgba=color(part);
    if (!palette.has(rgba)) palette.set(rgba, parts.length + 2 + palette.size);
  }
  const resources = orcaColors
    ? [...palette].map(([rgba,id]) => `<m:colorgroup id="${id}"><m:color color="${rgba}"/></m:colorgroup>`).join('')
    : `<basematerials id="1">${parts.map(p => `<base name="${xmlEscape(p.name)}" displaycolor="${color(p)}"/>`).join('')}</basematerials>`;
  let objects = '', items = '';
  const components = [];
  parts.forEach((p, i) => {
    const pid=orcaColors ? palette.get(color(p)) : 1;
    const pindex=orcaColors ? 0 : i;
    const { verts, tris } = geometryXml(p.geometry, pid, pindex, orcaColors);
    const oid = i + 2;
    objects += `<object id="${oid}" name="${xmlEscape(p.name)}" type="model" pid="${pid}" pindex="${pindex}"><mesh><vertices>${verts}</vertices><triangles>${tris}</triangles></mesh></object>`;
    items += `<item objectid="${oid}"/>`;
    components.push(`<component objectid="${oid}"/>`);
  });
  if(assembly&&parts.length>1){
    const id=parts.length+2;
    objects += `<object id="${id}" name="${xmlEscape(name)} assembly" type="model"><components>${components.join('')}</components></object>`;
    items = `<item objectid="${id}"/>`;
  }
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">
<metadata name="Application">OpenSign3D</metadata>
<metadata name="Title">${xmlEscape(name)}</metadata>
<resources>${resources}${objects}</resources>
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

/* One STL per colour. Some slicers drop the colours of a 3MF from another
   program and load it as one grey shape. These files all share the same
   origin, so loading them together lines the pieces up again, ready for
   one filament each. */
const COLOUR_NAMES = [
  ['white', 245, 245, 245], ['black', 20, 20, 20], ['grey', 128, 128, 128], ['dark grey', 64, 70, 80], ['silver', 192, 192, 192],
  ['red', 215, 35, 35], ['orange', 245, 130, 20], ['yellow', 250, 215, 30], ['gold', 205, 165, 50], ['beige', 230, 215, 180],
  ['brown', 120, 75, 40], ['green', 40, 160, 70], ['dark green', 20, 90, 45], ['teal', 0, 140, 140], ['light blue', 120, 185, 240],
  ['blue', 40, 100, 225], ['navy', 25, 35, 95], ['purple', 125, 60, 180], ['pink', 240, 125, 175], ['warm white', 255, 225, 180]
];
export function colourName(hex) {
  const n = parseInt(String(hex || '#000000').replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  let best = COLOUR_NAMES[0], bd = Infinity;
  for (const c of COLOUR_NAMES) { const d = (c[1] - r) ** 2 * 2 + (c[2] - g) ** 2 * 4 + (c[3] - b) ** 2 * 3; if (d < bd) { bd = d; best = c; } }
  return best[0];
}
/** Group parts by colour and merge each group into one geometry (positions only). */
export function partsByColour(parts) {
  const groups = new Map();
  for (const p of parts) {
    if (!p.geometry || !p.geometry.getAttribute('position')) continue;
    const key = String(p.colorHex || '#808080').toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const used = new Map();
  return [...groups.entries()].map(([hex, list], i) => {
    const arrays = list.map(p => { const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry; const a = g.getAttribute('position').array.slice(); if (g !== p.geometry) g.dispose(); return a; });
    const pos = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    let o = 0; for (const a of arrays) { pos.set(a, o); o += a.length; }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    let label = colourName(hex); const k = (used.get(label) || 0) + 1; used.set(label, k); if (k > 1) label += ' ' + k;
    return { slot: i + 1, colorHex: hex, label, pieces: list.map(p => p.name), geometry };
  });
}
export async function buildColourStlZip(parts, name) {
  const groups = partsByColour(parts);
  const zip = new JSZip();
  const files = [];
  for (const g of groups) {
    const file = `${slug(name)}-colour-${g.slot}-${slug(g.label)}.stl`;
    zip.file(file, buildStlBlob(g.geometry)); files.push([file, g]); g.geometry.dispose();
  }
  zip.file('HOW-TO-LOAD.txt',
`OpenSign3D - one STL per colour
Sign: ${name}

Files (one per filament colour):
${files.map(([f, g]) => `- ${f}   colour ${g.slot}: ${g.label} (${g.colorHex})`).join('\n')}

How to load them:
1. Open your slicer (Bambu Studio, OrcaSlicer or PrusaSlicer).
2. Import all of these files in one go (select them all, then open).
3. When the slicer asks "Load these files as a single object with multiple parts?", choose Yes.
   The pieces line up by themselves because they share the same origin.
4. Give each part its filament: colour 1 to filament 1, colour 2 to filament 2, and so on.

If you only have one colour of filament, print the files one at a time instead.
Generated by OpenSign3D.
`);
  return { blob: await zip.generateAsync({ type: 'blob' }), count: groups.length };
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

export async function buildPackage({ parts, contoursNested, svgW, svgH, bom, name, dxfText, svgText, assembly = false }) {
  const zip = new JSZip();
  const threeMf = await build3mf(parts, name, { assembly });
  zip.file(`${slug(name)}.3mf`, threeMf);
  const partsFolder = zip.folder('parts-stl');
  for (const p of parts) partsFolder.file(`${slug(p.name)}-${p.id}.stl`, buildStlBlob(p.geometry));
  const colourFolder = zip.folder('stl-per-colour');
  for (const g of partsByColour(parts)) { colourFolder.file(`${slug(name)}-colour-${g.slot}-${slug(g.label)}.stl`, buildStlBlob(g.geometry)); g.geometry.dispose(); }
  zip.file(`${slug(name)}-cut.dxf`, dxfText);
  zip.file(`${slug(name)}-cut.svg`, svgText);
  const bomText =
`OpenSign3D — Bill of Materials (estimate)
Sign: ${name}
Overall size: ${bom.widthMm.toFixed(0)} x ${bom.heightMm.toFixed(0)} x ${bom.depthMm.toFixed(0)} mm (W x H x D)

Filament (sign components only, PLA @ 1.24 g/cm3; excludes added 3D objects): ${bom.filamentG.toFixed(0)} g
LED strip (one run per letter outline): ${bom.ledM.toFixed(2)} m of 12V strip (14.4 W/m class)
12V PSU recommended: ${bom.psuW} W (load + 25% headroom, rounded up)

Package contents:
- ${slug(name)}.3mf         vendor-neutral, named parts with colours
- parts-stl/*.stl           per-part binary STL (geometry only, no colour)
- stl-per-colour/*.stl      one STL per filament colour; load them together as one object
- ${slug(name)}-cut.dxf     nested face/back outlines for laser / CNC
- ${slug(name)}-cut.svg     same outlines as SVG

Estimates only — weigh a test print and measure your strip before ordering.
Generated by OpenSign3D.
`;
  zip.file('BOM.txt', bomText);
  return zip.generateAsync({ type: 'blob' });
}

export { slug };
