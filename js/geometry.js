import { fabricationDimensions } from './letter-dimensions.js';
import {readTextLayout,rowOffsets,validText,arcPose} from './text-layout.js';
// OpenSign3D geometry core.
// Builds channel-letter parts (back base, hollow wall shell, diffuser face)
// from THREE.Shape outlines. All units are millimetres. Model space: text
// lies in the XY plane, extrusion runs along +Z (back base at z=0).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIGHTING, readLighting } from './lighting.js';

export const PARTS = ['shell', 'base', 'face'];

/* ------------------------------------------------------------------ */
/* Contour helpers                                                     */
/* ------------------------------------------------------------------ */

export function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

/**
 * Remove consecutive duplicate points and a duplicated closing point
 * (font paths and many DXF/SVG sources repeat the first point at the
 * end). A duplicated point creates a zero-length contour edge, which
 * makes ExtrudeGeometry emit a doubled, non-manifold wall seam.
 */
export function cleanContour(pts) {
  const out = [];
  for (const p of pts) {
    if (!out.length || out[out.length - 1].distanceToSquared(p) > 1e-12) out.push(p);
  }
  while (out.length > 1 && out[0].distanceToSquared(out[out.length - 1]) <= 1e-12) out.pop();
  return out;
}

function orientSign(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
function segmentsProperlyCross(p1, p2, p3, p4) {
  const d1 = orientSign(p3, p4, p1), d2 = orientSign(p3, p4, p2);
  const d3 = orientSign(p1, p2, p3), d4 = orientSign(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * True when the closed polygon does not cross itself. Miter offsets of
 * thin strokes can loop back over themselves while keeping a positive
 * signed area, so area checks alone cannot detect the failure.
 */
export function isSimplePolygon(pts) {
  const n = pts.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // wrap-around neighbours
      const c = pts[j], d = pts[(j + 1) % n];
      if (segmentsProperlyCross(a, b, c, d)) return false;
    }
  }
  return true;
}

/** True when any segment of closed polygon `a` properly crosses one of `b`. */
export function contoursCross(a, b) {
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i], a2 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      if (segmentsProperlyCross(a1, a2, b[j], b[(j + 1) % b.length])) return true;
    }
  }
  return false;
}

function bboxOf(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}
function bboxInside(inner, outer, eps = 0.05) {
  return inner.minX >= outer.minX - eps && inner.maxX <= outer.maxX + eps &&
         inner.minY >= outer.minY - eps && inner.maxY <= outer.maxY + eps;
}

export function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
    if ((yi > pt.y) !== (yj > pt.y) && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Turn a flat list of closed contours (arrays of Vector2) into THREE.Shape
 * objects, assigning holes by containment parity (even depth = solid,
 * odd depth = hole of the smallest containing solid).
 */
export function contoursToShapes(contours) {
  const items = contours
    .filter(c => c.length >= 3 && Math.abs(signedArea(c)) > 0.01)
    .map(pts => ({ pts, area: Math.abs(signedArea(pts)), depth: 0, holes: [] }));
  for (const a of items) {
    for (const b of items) {
      if (a !== b && pointInPolygon(a.pts[0], b.pts)) a.depth++;
    }
  }
  const solids = items.filter(i => i.depth % 2 === 0);
  const holes = items.filter(i => i.depth % 2 === 1);
  for (const h of holes) {
    let best = null;
    for (const s of solids) {
      if (pointInPolygon(h.pts[0], s.pts) && (!best || s.area < best.area)) best = s;
    }
    if (best) best.holes.push(h.pts);
  }
  return solids.map(s => {
    const shape = new THREE.Shape(s.pts);
    for (const h of s.holes) shape.holes.push(new THREE.Path(h));
    return shape;
  });
}

/**
 * Offset a closed polygon by `dist` (positive = grow, negative = shrink).
 * Miter joins with clamping; adequate for sign-scale contours. The polygon
 * is normalised to CCW first so "grow" always means away from the interior.
 */
export function offsetPolygon(input, dist) {
  if (input.length < 3 || dist === 0) return input.slice();
  const pts = signedArea(input) < 0 ? input.slice().reverse() : input.slice();
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
    const e1 = new THREE.Vector2().subVectors(cur, prev);
    const e2 = new THREE.Vector2().subVectors(next, cur);
    if (e1.lengthSq() === 0 || e2.lengthSq() === 0) { out.push(cur.clone()); continue; }
    e1.normalize(); e2.normalize();
    // Outward normal for CCW winding is (dy, -dx).
    const n1 = new THREE.Vector2(e1.y, -e1.x);
    const n2 = new THREE.Vector2(e2.y, -e2.x);
    const miter = new THREE.Vector2().addVectors(n1, n2);
    if (miter.lengthSq() < 1e-8) { out.push(cur.clone().addScaledVector(n1, dist)); continue; }
    miter.normalize();
    const denom = Math.max(0.35, miter.dot(n1)); // clamp sharp spikes
    out.push(cur.clone().addScaledVector(miter, dist / denom));
  }
  return out;
}

export function contourLength(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) {
    L += pts[i].distanceTo(pts[(i + 1) % pts.length]);
  }
  return L;
}

/* ------------------------------------------------------------------ */
/* Font → shapes                                                       */
/* ------------------------------------------------------------------ */

/** Convert an opentype.js glyph path into raw contours (y flipped to math orientation). */
export function opentypePathToContours(path) {
  const contours = [];
  let cur = null;
  for (const c of path.commands) {
    if (c.type === 'M') { cur = [new THREE.Vector2(c.x, -c.y)]; contours.push(cur); }
    else if (c.type === 'L') { cur.push(new THREE.Vector2(c.x, -c.y)); }
    else if (c.type === 'C') {
      const p0 = cur[cur.length - 1];
      const curve = new THREE.CubicBezierCurve(p0,
        new THREE.Vector2(c.x1, -c.y1), new THREE.Vector2(c.x2, -c.y2), new THREE.Vector2(c.x, -c.y));
      cur.push(...curve.getPoints(10).slice(1));
    } else if (c.type === 'Q') {
      const p0 = cur[cur.length - 1];
      const curve = new THREE.QuadraticBezierCurve(p0,
        new THREE.Vector2(c.x1, -c.y1), new THREE.Vector2(c.x, -c.y));
      cur.push(...curve.getPoints(8).slice(1));
    }
    // 'Z' just closes the contour; our contours are implicitly closed.
  }
  return contours.filter(c => c.length >= 3);
}

/**
 * Lay out text into positioned shapes.
 * charShapes(ch, size) -> THREE.Shape[] drawn at origin for one character.
 * advanceOf(ch, size)  -> pen advance in mm (before letter spacing).
 */
/**
 * Lay out text keeping each character's shapes grouped per letter, so
 * callers can edit letters individually (scale / nudge / solid).
 * Returns { letters: [{char, shapes}], width }.
 */
export function layoutTextLetters(text, size, spacing, charShapes, advanceOf, options) {
  const {align,lineHeight,arc=0}=readTextLayout(options);
  if(!validText(text))throw Error('Use up to 24 characters and four lines.');
  const rows=text.split('\n'),rowLetters=[],bounds=[];
  let totalPoints=0,width=0;
  for(const [row,line] of rows.entries()){
    const letters=[];let penX=0,min=Infinity,max=-Infinity;
    for (const ch of line) {
      if (ch === ' ') { penX += size * 0.45 + spacing; continue; }
      const glyphShapes = charShapes(ch, size) || [];
      const moved = glyphShapes.map(s => {
        const pts = s.extractPoints(6);
        totalPoints+=pts.shape.length+pts.holes.reduce((n,h)=>n+h.length,0);
        if(totalPoints>12000)throw Error('Text outline exceeds the safe detail limit. Shorten the text or choose a simpler font.');
        const move=p=>new THREE.Vector2(p.x+penX,p.y-row*size*lineHeight/100);
        const outer=pts.shape.map(move);
        for(const p of outer){min=Math.min(min,p.x);max=Math.max(max,p.x);}
        const sh=new THREE.Shape(outer);
        for (const h of pts.holes) sh.holes.push(new THREE.Path(h.map(move)));
        return sh;
      });
      if(moved.length)letters.push({char:ch,shapes:moved});
      penX += advanceOf(ch,size)+spacing;
    }
    width=Math.max(width,penX-spacing);
    rowLetters.push(letters);bounds.push({min,max});
  }
  if(rows.length>1){
    const offsets=rowOffsets(bounds,align);
    for(const [i,letters] of rowLetters.entries())for(const letter of letters)letter.shapes=letter.shapes.map(s=>{
      const pts=s.extractPoints(1),move=p=>new THREE.Vector2(p.x+offsets[i],p.y);
      const sh=new THREE.Shape(pts.shape.map(move));
      for(const h of pts.holes)sh.holes.push(new THREE.Path(h.map(move)));
      return sh;
    });
  }
  const letters=rowLetters.flat();
  if(arc&&rows.length===1&&letters.length>1){
    const {min,max}=bounds[0];
    for(const letter of letters){
      let lo=Infinity,hi=-Infinity;
      const extracted=letter.shapes.map(s=>s.extractPoints(1));
      for(const pts of extracted)for(const p of pts.shape){lo=Math.min(lo,p.x);hi=Math.max(hi,p.x);}
      const pivot=(lo+hi)/2,pose=arcPose(pivot,min,max,arc),c=Math.cos(pose.angle),s=Math.sin(pose.angle);
      const move=p=>new THREE.Vector2(pose.x+(p.x-pivot)*c-p.y*s,pose.y+(p.x-pivot)*s+p.y*c);
      letter.shapes=extracted.map(pts=>{const sh=new THREE.Shape(pts.shape.map(move));for(const hole of pts.holes)sh.holes.push(new THREE.Path(hole.map(move)));return sh;});
    }
  }
  return {letters,width};
}

export function layoutText(text, size, spacing, charShapes, advanceOf) {
  const { letters, width } = layoutTextLetters(text, size, spacing, charShapes, advanceOf);
  return { shapes: letters.flatMap(l => l.shapes), width };
}

/** Merge a list of BufferGeometries into one (null when empty). */
export function mergeGeometryList(list) {
  const geos = list.filter(Boolean);
  if (!geos.length) return null;
  const normalized=geos.map(g=>g.index?g.toNonIndexed():g);
  let merged;
  try{merged=geos.length===1?geos[0]:mergeGeometries(normalized,false);}
  finally{normalized.forEach((g,i)=>{if(g!==geos[i])g.dispose();});}
  if (merged) merged.computeBoundingBox();
  return merged;
}

/** Adapter for an opentype.js Font object. */
/**
 * Cap height of an opentype.js font, in font units. "Letter height"
 * in sign making means cap height, so adapters scale by it: without
 * this, an uploaded font's em size is used raw and a 150 mm letter
 * comes out at capHeight/unitsPerEm of that (e.g. 109 mm for
 * DejaVu Sans Bold) — a sign ~27% smaller than ordered.
 */
function opentypeCapHeight(font) {
  if (typeof font.getCapHeight === 'function') {
    const v = font.getCapHeight();
    if (v > 0) return v;
  }
  const os2 = font.tables && font.tables.os2;
  if (os2 && os2.sCapHeight > 0) return os2.sCapHeight;
  const glyph = font.charToGlyph('H');
  if (glyph) {
    const bb = glyph.getPath(0, 0, font.unitsPerEm).getBoundingBox();
    if (bb.y2 > bb.y1) return bb.y2 - bb.y1;
  }
  return font.unitsPerEm * 0.7;
}

export function opentypeAdapter(font) {
  const capH = opentypeCapHeight(font);
  return {
    charShapes(ch, size) {
      const glyph = font.charToGlyph(ch);
      if (!glyph || glyph.index === 0) return [];
      const path=glyph.getPath(0,0,size*font.unitsPerEm/capH);
      const estimated=path.commands.reduce((n,c)=>n+(c.type==='C'?10:c.type==='Q'?8:1),0);
      if(estimated>3000||path.commands.filter(c=>c.type==='M').length>128)throw Error('Glyph outline is too detailed for safe preview. Choose a simpler font.');
      return contoursToShapes(opentypePathToContours(path));
    },
    advanceOf(ch, size) {
      const glyph = font.charToGlyph(ch);
      return glyph && glyph.advanceWidth ? glyph.advanceWidth * size / capH : size * 0.5;
    }
  };
}

/** Adapter for a three.js FontLoader font (typeface.json). */
export function typefaceAdapter(font) {
  const res = font.data.resolution;
  // Measure the raw cap height ('H' span at scale 1) so `size` means
  // cap height exactly, matching the opentype adapter. Helvetiker's
  // caps are 101.3% of its 1000-unit grid, so unscaled output ran
  // ~1.3% oversize.
  let capRaw = res;
  try {
    const h = font.generateShapes('H', res);
    if (h.length) {
      const pts = h[0].extractPoints(4).shape;
      const ys = pts.map(p => p.y);
      const span = Math.max(...ys) - Math.min(...ys);
      if (span > 0) capRaw = span;
    }
  } catch { /* keep capRaw = res */ }
  const eff = size => size * res / capRaw;
  return {
    charShapes(ch, size) {
      return font.generateShapes(ch, eff(size));
    },
    advanceOf(ch, size) {
      const g = font.data.glyphs[ch] || font.data.glyphs['?'];
      return g ? g.ha * eff(size) / res : size * 0.5;
    }
  };
}

/* ------------------------------------------------------------------ */
/* Part construction                                                   */
/* ------------------------------------------------------------------ */

function extrude(shape, depth, z) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: false, curveSegments: 4, steps: 1
  });
  geo.translate(0, 0, z);
  return geo;
}

/**
 * Extrude and verify: the mesh volume must match the analytic
 * cross-section area x depth. Earcut absorbs small offset defects
 * silently, but when an offset contour is badly self-intersecting the
 * triangulated area drifts far from the polygon area — that drift is
 * the reliable signal that the part would be wrong. Returns null (and
 * disposes the geometry) when verification fails.
 */
function extrudeChecked(shape, depth, z, expectedArea) {
  const geo = extrude(shape, depth, z);
  const expected = expectedArea * depth;
  if (!(expected > 0) || Math.abs(geometryVolumeMm3(geo) - expected) / expected > 0.05) {
    geo.dispose();
    return null;
  }
  return geo;
}

/**
 * Build the three sign parts from outline shapes.
 * opts: { depth, wall, baseT, faceT, tolerance }
 * Returns { geometries: {shell, base, face}, contours, perimeter, bounds }
 * where contours are the flat design outlines (for DXF/SVG/nesting).
 */
/* Wire hole: the spot inside the light channel furthest from every wall,
   so a round hole there never cuts a wall. null when no spot has room. */
function distToPolygon(p, poly) {
  let best = Infinity;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}
// Room around each point inside `outline` (and outside its holes, which
// carry a wall of `wall` mm), sampled on a grid.
function clearanceGrid(outline, holes, wall) {
  const box = bboxOf(outline);
  const step = Math.max(0.5, Math.hypot(box.maxX - box.minX, box.maxY - box.minY) / 90);
  const pts = [];
  for (let y = box.minY + step / 2; y < box.maxY; y += step) {
    for (let x = box.minX + step / 2; x < box.maxX; x += step) {
      const p = { x, y };
      if (!pointInPolygon(p, outline) || holes.some(h => pointInPolygon(p, h))) continue;
      let d = distToPolygon(p, outline);
      for (const h of holes) d = Math.min(d, distToPolygon(p, h) - wall);
      pts.push({ x, y, d });
    }
  }
  return { pts, box };
}
export function findWireHole(inner, holes, wall, r = 3, margin = 1) {
  let best = null, bestD = r + margin;
  for (const p of clearanceGrid(inner, holes, wall).pts) if (p.d >= bestD) { bestD = p.d; best = { x: p.x, y: p.y }; }
  return best;
}
/* Halo spacers: up to two round pegs on the back of the back plate, as far
   apart as the letter allows (one each side of its middle), each with room
   for a tube of radius R and away from the wire hole. */
export function findSpacerSpots(outer, holes, R, avoid) {
  const { pts, box } = clearanceGrid(outer, holes, 0);
  const wide = box.maxX - box.minX >= box.maxY - box.minY;
  const mid = wide ? (box.minX + box.maxX) / 2 : (box.minY + box.maxY) / 2;
  const ok = p => p.d >= R + 0.8 && (!avoid || Math.hypot(p.x - avoid.x, p.y - avoid.y) >= R + 5);
  const pick = side => {
    let best = null;
    for (const p of pts) {
      if (!ok(p) || (wide ? p.x : p.y) < mid !== side) continue;
      // Prefer points far from the middle, then roomy ones.
      const score = Math.abs((wide ? p.x : p.y) - mid) + p.d * 2;
      if (!best || score > best.score) best = { x: p.x, y: p.y, score };
    }
    return best;
  };
  const spots = [pick(true), pick(false)].filter(Boolean);
  if (spots.length === 2 && Math.hypot(spots[0].x - spots[1].x, spots[0].y - spots[1].y) < 4 * R) spots.pop();
  if (!spots.length) {
    let best = null;
    for (const p of pts) if (ok(p) && (!best || p.d > best.d)) best = p;
    if (best) spots.push(best);
  }
  return spots;
}
function circlePath(c, r, n = 28) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push(new THREE.Vector2(c.x + r * Math.cos(a), c.y + r * Math.sin(a))); }
  return new THREE.Path(pts);
}

export function buildParts(shapes, opts) {
  const { tolerance } = opts;
  // Where the LEDs go decides which parts exist: open-front and plain
  // letters have no front cover, plain letters are solid, lit letters
  // get a wire hole in the back plate.
  const mode = readLighting(opts.lighting);
  const light = LIGHTING[mode];
  const solid = !!opts.solid || light.solid;
  const dimensions = fabricationDimensions(opts, {face:light.face,solid});
  const {depth,wall,baseT,faceT}=dimensions;
  // Neon groove: a groove of the strip's width (plus 0.4 mm to press it
  // in) down the middle of each stroke. The walls either side are half
  // of what is left of the letter's typical stroke width.
  const neon = mode === 'neon' && !solid;
  const grooveW = (opts.neonWidth || 6) + 0.4;
  const grooveD = neon ? Math.max(2, Math.min(depth - 2, (opts.neonWidth || 6) >= 8 ? 16 : 12.5)) : depth;
  let W = wall;
  const haloGap = mode === 'halo' ? Math.max(0, Math.min(40, opts.haloGap ?? 20)) : 0;
  if (neon) {
    let a = 0, l = 0;
    for (const shape of shapes) {
      const r = shape.extractPoints(6);
      a += Math.abs(signedArea(r.shape)); l += contourLength(r.shape);
      for (const h of r.holes) { a -= Math.abs(signedArea(h)); l += contourLength(h); }
    }
    const stroke = l > 0 ? (2 * a) / l : 0;
    W = Math.max(1.2, (stroke - grooveW) / 2);
  }
  const ringH = neon ? grooveD : depth, ringZ = neon ? baseT + depth - grooveD : baseT;
  const shellGeos = [], baseGeos = [], faceGeos = [], glowGeos = [];
  const bases = [];
  const contours = [];
  const warnings = [];
  if (dimensions.faceT !== dimensions.requestedFaceT) warnings.push('Diffuser thickness limited by shell depth');
  if (neon && grooveD < ((opts.neonWidth || 6) >= 8 ? 16 : 12.5)) warnings.push('Neon groove depth limited by shell depth');
  let perimeter = 0, wireHoles = 0, spacers = 0;

  for (const shape of shapes) {
    const raw = shape.extractPoints(6);
    const outer = cleanContour(raw.shape);
    const holes = raw.holes.map(cleanContour).filter(h => h.length >= 3);
    if (outer.length < 3) continue;
    contours.push({ outer, holes });
    perimeter += contourLength(outer);
    const outerArea = Math.abs(signedArea(outer));
    const outerBox = bboxOf(outer);

    // Back base: the full solid outline (with its counter holes).
    const baseShape = new THREE.Shape(outer);
    for (const h of holes) baseShape.holes.push(new THREE.Path(h));
    const baseEntry = { outer, holes, area: outerArea, wire: null };
    bases.push(baseEntry);

    // Channel shell: outer ring (outer minus inner offset) plus a ring
    // around every counter (letter hole), so the channel is truly hollow.
    // An offset contour is only trusted when it stays strictly inside
    // the outline (smaller area, contained bbox, no crossings) AND the
    // extruded ring's measured volume matches its analytic area: a
    // miter offset of a too-thin stroke can collapse or loop, which
    // would otherwise extrude into a bloated, broken wall.
    const inner = offsetPolygon(outer, -W);
    const innerArea = Math.abs(signedArea(inner));
    let ringGeo = null;
    // The 8% floor rejects sliver channels: when the offset residue is
    // a tiny fraction of the letter, it is numerical noise around a
    // collapsed stroke, not a usable light channel.
    if (inner.length >= 3 && innerArea > Math.max(0.5, 0.08 * outerArea) && innerArea < outerArea &&
        bboxInside(bboxOf(inner), outerBox) && !contoursCross(inner, outer) &&
        pointInPolygon(inner[0], outer)) {
      const ring = new THREE.Shape(outer);
      ring.holes.push(new THREE.Path(inner));
      ringGeo = extrudeChecked(ring, ringH, ringZ, outerArea - innerArea);
    }
    if (ringGeo && light.wireHole && !solid) baseEntry.wire = neon ? findWireHole(inner, holes, W, 2.5, 0.2) : findWireHole(inner, holes, W);
    if (ringGeo && neon) {
      // Below the groove the letter is solid (it carries the wire hole too).
      baseEntry.neonBottom = { z: baseT, h: depth - grooveD };
      // Preview only: the neon strip glowing in the groove.
      const strip = new THREE.Shape(inner);
      for (const h of holes) { const g = offsetPolygon(h, W); strip.holes.push(new THREE.Path(isSimplePolygon(g) ? g : h)); }
      glowGeos.push(extrude(strip, Math.max(1, grooveD - 1.5), ringZ));
    }
    if (solid) {
      // Solid letter: the channel region is filled completely — the
      // shell slot carries a full-depth solid extrusion of the outline
      // (the base below and the diffuser cap on top still apply, so
      // the letter reads as one filled piece with a face on top).
      if (ringGeo) ringGeo.dispose();
      shellGeos.push(extrude(baseShape, depth, baseT));
    } else if (ringGeo) {
      shellGeos.push(ringGeo);
      for (const h of holes) {
        // Wall ring around the counter. The grown contour must stay in
        // the counter's share of the channel region: inside the inner
        // boundary, around the counter, never crossing either contour
        // (crossing or engulfing merges the two walls and blocks the
        // channel). Retry with thinner walls; if no ring verifies,
        // plug the counter solid (the base and face still cut the
        // opening, so the letter keeps its silhouette).
        const holeArea = Math.abs(signedArea(h));
        let counterGeo = null;
        for (const w of [W, W / 2, W / 4]) {
          const grown = offsetPolygon(h, w);
          const grownArea = Math.abs(signedArea(grown));
          if (grown.length >= 3 && grownArea > holeArea && isSimplePolygon(grown) &&
              bboxInside(bboxOf(grown), outerBox) &&
              !contoursCross(grown, outer) && !contoursCross(grown, inner) &&
              pointInPolygon(grown[0], inner) && pointInPolygon(h[0], grown)) {
            const ring2 = new THREE.Shape(grown);
            ring2.holes.push(new THREE.Path(h));
            counterGeo = extrudeChecked(ring2, ringH, ringZ, grownArea - holeArea);
            if (counterGeo) break;
          }
        }
        if (!counterGeo) { warnings.push('Counter wall fallback'); counterGeo = extrudeChecked(new THREE.Shape(h), depth, baseT, holeArea); }
        if (counterGeo) shellGeos.push(counterGeo);
      }
    } else {
      // Stroke too thin to hollow at this wall thickness: solid wall
      // block. The solid already contains the counter walls, so no
      // counter rings are added on top of it.
      warnings.push('Hollow channel fallback');
      shellGeos.push(extrude(baseShape, depth, baseT));
    }

    if (opts.lighting === 'halo') {
      // Preview only: the halo of light on the wall behind the sign.
      let glow = offsetPolygon(outer, Math.max(4, Math.min(14, 0.12 * Math.sqrt(outerArea))));
      if (!isSimplePolygon(glow)) glow = outer;
      glowGeos.push(extrude(new THREE.Shape(glow), 0.4, -haloGap + 0.2));
    }
    if (!light.face) continue;

    // Diffuser face: outline shrunk by the snap-fit tolerance, sitting
    // inside the channel with its front flush with the shell front.
    // If a tolerance offset collapses (micro-features), fall back to
    // the un-offset contour rather than emitting broken geometry.
    let faceOuter = offsetPolygon(outer, -tolerance);
    if (faceOuter.length < 3 || Math.abs(signedArea(faceOuter)) >= outerArea) {
      if(tolerance>0)warnings.push('Face outline tolerance fallback');
      faceOuter = outer;
    }
    const faceHoles = [];
    let faceArea = Math.abs(signedArea(faceOuter));
    for (const h of holes) {
      let shrunkHole = offsetPolygon(h, tolerance);
      if (shrunkHole.length < 3 || Math.abs(signedArea(shrunkHole)) <= Math.abs(signedArea(h))) {
        if(tolerance>0)warnings.push('Face counter tolerance fallback');
        shrunkHole = h;
      }
      faceHoles.push(shrunkHole);
      faceArea -= Math.abs(signedArea(shrunkHole));
    }
    const faceShape = new THREE.Shape(faceOuter);
    for (const fh of faceHoles) faceShape.holes.push(new THREE.Path(fh));
    let faceGeo = extrudeChecked(faceShape, faceT, baseT + depth - faceT, faceArea);
    if (!faceGeo) {
      // Zero-tolerance fallback: the exact outline, counters included.
      warnings.push('Face extrusion fallback');
      const exactShape = new THREE.Shape(outer);
      for (const h of holes) exactShape.holes.push(new THREE.Path(h));
      faceGeo = extrude(exactShape, faceT, baseT + depth - faceT);
    }
    faceGeos.push(faceGeo);
  }

  // Back plates. One wire hole per letter, in its biggest piece.
  const main = bases.reduce((m, b) => (b.wire && (!m || b.area > m.area) ? b : m), null);
  for (const b of bases) {
    const plate = () => {
      const shape = new THREE.Shape(b.outer);
      for (const h of b.holes) shape.holes.push(new THREE.Path(h));
      if (b === main) shape.holes.push(circlePath(b.wire, neon ? 2.5 : 3));
      return shape;
    };
    if (b === main) wireHoles++;
    baseGeos.push(extrude(plate(), baseT, 0));
    if (b.neonBottom && b.neonBottom.h > 0.2) shellGeos.push(extrude(plate(), b.neonBottom.h, b.neonBottom.z));
  }
  // Halo spacers: tubes 12 mm across with a 4.4 mm screw hole, as long as
  // the gap to the wall, printed as part of the back plate.
  if (mode === 'halo' && haloGap > 0) {
    const biggest = bases.reduce((m, b) => (!m || b.area > m.area ? b : m), null);
    if (biggest) {
      for (const c of findSpacerSpots(biggest.outer, biggest.holes, 6, biggest === main ? main.wire : null)) {
        const tube = new THREE.Shape(circlePath(c, 6).getPoints());
        tube.holes.push(circlePath(c, 2.2));
        baseGeos.push(extrude(tube, haloGap, -haloGap));
        spacers++;
      }
    }
  }

  const merge = list => {
    if(!list.length)return null;
    if(list.length===1)return list[0];
    const normalized=list.map(g=>g.index?g.toNonIndexed():g);
    try{return mergeGeometries(normalized,false);}
    finally{for(const g of new Set([...list,...normalized]))g.dispose();}
  };
  const geometries = { shell: merge(shellGeos), base: merge(baseGeos), face: merge(faceGeos) };

  const box = new THREE.Box3();
  for (const g of Object.values(geometries)) {
    if (g) { g.computeBoundingBox(); box.union(g.boundingBox); }
  }
  return { geometries, contours, perimeter, bounds: box, warnings, wireHoles, spacers, glow: merge(glowGeos), lighting: mode, dimensions:{...dimensions,wall:W} };
}

/* ------------------------------------------------------------------ */
/* Connector bars: join loose pieces (the dot on an i, script letters  */
/* that do not touch) with thin bars on the back, so the sign prints   */
/* and hangs as one piece.                                             */
/* ------------------------------------------------------------------ */

// Closest points between two closed outlines (vertices of each against
// the edges of the other). Returns { d, p, q } with p on a and q on b.
function closestBetween(a, b) {
  const found = [];
  let bestD = Infinity;
  const scan = (from, to, flip, collect) => {
    for (const v of from) {
      for (let i = 0, n = to.length; i < n; i++) {
        const s = to[i], e = to[(i + 1) % n];
        const dx = e.x - s.x, dy = e.y - s.y, len2 = dx * dx + dy * dy;
        const t = len2 ? Math.max(0, Math.min(1, ((v.x - s.x) * dx + (v.y - s.y) * dy) / len2)) : 0;
        const cx = s.x + t * dx, cy = s.y + t * dy, d = Math.hypot(v.x - cx, v.y - cy);
        if (!collect) { if (d < bestD) bestD = d; continue; }
        if (d > bestD + 0.5) continue;
        found.push(flip ? { d, p: [cx, cy], q: [v.x, v.y] } : { d, p: [v.x, v.y], q: [cx, cy] });
      }
    }
  };
  scan(a, b, false, false); scan(b, a, true, false);
  scan(a, b, false, true); scan(b, a, true, true);
  const near = found.filter(f => f.d <= bestD + 0.5);
  if (!near.length) return { d: Infinity, p: null, q: null };
  // Several spots are (almost) as close, as between two parallel edges or
  // a dot over a stem: put the bar in the middle of them when that middle
  // still lies on both outlines, so the bar sits on the pieces, not their corners.
  const mean = k => new THREE.Vector2(near.reduce((s, f) => s + f[k][0], 0) / near.length, near.reduce((s, f) => s + f[k][1], 0) / near.length);
  const pm = mean('p'), qm = mean('q');
  if (distToPolygon(pm, a) < 0.5 && distToPolygon(qm, b) < 0.5 && pm.distanceTo(qm) <= bestD + 0.5) return { d: pm.distanceTo(qm), p: pm, q: qm };
  const f = near.reduce((m, x) => (x.d < m.d ? x : m));
  return { d: f.d, p: new THREE.Vector2(...f.p), q: new THREE.Vector2(...f.q) };
}
function boxGap(A, B) {
  const gx = Math.max(0, Math.max(A.minX, B.minX) - Math.min(A.maxX, B.maxX));
  const gy = Math.max(0, Math.max(A.minY, B.minY) - Math.min(A.maxY, B.maxY));
  return Math.hypot(gx, gy);
}
// True when outline `a` sits on the solid part of piece `b` (inside its
// outline and not in one of its holes).
function sitsOn(a, b) {
  return pointInPolygon(a.outer[0], b.outer) && !b.holes.some(h => pointInPolygon(a.outer[0], h));
}

/**
 * Work out which outlines already touch, and the shortest set of bars
 * that joins every separate piece. contours: [{ outer, holes }].
 * Returns { pieces, bars } where pieces is how many separate pieces the
 * sign has without bars, and each bar is { p, q, length } (p and q are
 * the closest points of the two pieces it joins).
 */
export function connectorPlan(contours) {
  const list = contours.filter(c => c.outer && c.outer.length >= 3);
  const n = list.length;
  if (n < 2) return { pieces: n, bars: [] };
  const boxes = list.map(c => bboxOf(c.outer));
  const parent = list.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (i, j) => { const a = find(i), b = find(j); if (a === b) return false; parent[a] = b; return true; };
  const exact = new Map();
  const dist = (i, j) => {
    const k = i < j ? i + ',' + j : j + ',' + i;
    if (!exact.has(k)) exact.set(k, closestBetween(list[i].outer, list[j].outer));
    return exact.get(k);
  };
  // 1. Outlines that overlap or touch are one piece already.
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (boxGap(boxes[i], boxes[j]) > 0.3) continue;
    if (contoursCross(list[i].outer, list[j].outer) || sitsOn(list[i], list[j]) || sitsOn(list[j], list[i]) || dist(i, j).d < 0.3) join(i, j);
  }
  const roots = new Set(list.map((_, i) => find(i)));
  const pieces = roots.size;
  if (pieces < 2) return { pieces, bars: [] };
  // 2. Shortest bars between pieces (Kruskal). Exact distances are only
  // worked out for each outline's nearest neighbours by bounding box;
  // if that leaves the sign in parts, every remaining pair is tried.
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j, boxGap(boxes[i], boxes[j])]);
  const near = new Set();
  for (let i = 0; i < n; i++) {
    pairs.filter(([a, b]) => a === i || b === i).sort((x, y) => x[2] - y[2]).slice(0, 6).forEach(pr => near.add(pr));
  }
  const bars = [];
  const run = candidates => {
    const edges = candidates.filter(([i, j]) => find(i) !== find(j)).map(([i, j]) => ({ i, j, c: dist(i, j) })).sort((x, y) => x.c.d - y.c.d);
    for (const e of edges) if (join(e.i, e.j)) bars.push({ p: e.c.p, q: e.c.q, length: e.c.d });
  };
  run([...near]);
  if (new Set(list.map((_, i) => find(i))).size > 1) run(pairs);
  return { pieces, bars };
}

/** One flat bar per entry of connectorPlan().bars, on the back plate (z 0 to baseT). */
export function connectorBarGeometry(bars, { width = 5, baseT = 3, overlap = 1.5 } = {}) {
  const geos = [];
  for (const { p, q, length } of bars) {
    if (!(length > 0)) continue;
    const dx = (q.x - p.x) / length, dy = (q.y - p.y) / length, nx = -dy * width / 2, ny = dx * width / 2;
    const a = new THREE.Vector2(p.x - dx * overlap, p.y - dy * overlap), b = new THREE.Vector2(q.x + dx * overlap, q.y + dy * overlap);
    const shape = new THREE.Shape([
      new THREE.Vector2(a.x - nx, a.y - ny), new THREE.Vector2(b.x - nx, b.y - ny),
      new THREE.Vector2(b.x + nx, b.y + ny), new THREE.Vector2(a.x + nx, a.y + ny)
    ]);
    geos.push(extrude(shape, baseT, 0));
  }
  const merged = mergeGeometryList(geos);
  if (geos.length > 1) geos.forEach(g => g.dispose());
  return merged;
}

/* ------------------------------------------------------------------ */
/* Estimates / BOM                                                     */
/* ------------------------------------------------------------------ */

export function geometryVolumeMm3(geo) {
  if (!geo) return 0;
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position;
  let v = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    v += a.dot(new THREE.Vector3().crossVectors(b, c)) / 6;
  }
  return Math.abs(v);
}

export function estimateBom(design, opts) {
  // Plain letters print solid with low infill: count about a third of their volume.
  const fill = p => (p === 'shell' && readLighting(opts.lighting) === 'none' ? 0.35 : 1);
  const volCm3 = PARTS.reduce((s, p) => s + geometryVolumeMm3(design.geometries[p]) * fill(p), 0) / 1000;
  const filamentG = volCm3 * 1.24; // PLA density g/cm3
  const litPerimeter = design.letters ? design.letters.reduce((n,d)=>n+(d.dimensions?.solid?0:d.perimeter),0) : design.perimeter;
  const ledM = (litPerimeter / 1000) * LIGHTING[readLighting(opts.lighting)].led; // one run per outline (half for a neon centre line, none unlit)
  const psuW = Math.ceil((ledM * 14.4 * 1.25) / 10) * 10; // 14.4 W/m strip + 25% headroom, round to 10 W
  const size = new THREE.Vector3();
  design.bounds.getSize(size);
  return { filamentG, ledM, psuW, widthMm: size.x, heightMm: size.y, depthMm: size.z };
}

/* ------------------------------------------------------------------ */
/* 2D sheet nesting (shelf packing of outline bounding boxes)          */
/* ------------------------------------------------------------------ */

export function nestContours(contours, sheetW, sheetH, gap) {
  const items = [];
  contours.forEach((c, idx) => {
    const box = new THREE.Box2();
    for (const p of c.outer) box.expandByPoint(p);
    const size = new THREE.Vector2(); box.getSize(size);
    items.push({ idx, min: box.min.clone(), w: size.x, h: size.y, x: 0, y: 0, placed: true });
  });
  items.sort((a, b) => b.h - a.h);
  let x = gap, y = gap, shelfH = 0, sheets = 1;
  for (const it of items) {
    // A part larger than the sheet itself can never be cut from it.
    // Flag it instead of silently placing it hanging off the edge:
    // the preview and the DXF/SVG exports use these placements.
    it.overflow = it.w + gap * 2 > sheetW || it.h + gap * 2 > sheetH;
    if (x + it.w + gap > sheetW) { x = gap; y += shelfH + gap; shelfH = 0; }
    if (y + it.h + gap > sheetH) { sheets++; x = gap; y = gap; shelfH = 0; }
    it.x = x; it.y = y;
    x += it.w + gap; shelfH = Math.max(shelfH, it.h);
  }
  // Placement transform for a contour point: sheet coords, y down from top.
  for (const it of items) {
    it.dx = it.x - it.min.x;
    it.dy = it.y - it.min.y;
  }
  return { items, sheets, overflowCount: items.filter(it => it.overflow).length };
}
