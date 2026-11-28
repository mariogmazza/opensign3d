// OpenSign3D geometry core.
// Builds channel-letter parts (back base, hollow wall shell, diffuser face)
// from THREE.Shape outlines. All units are millimetres. Model space: text
// lies in the XY plane, extrusion runs along +Z (back base at z=0).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

function pointInPolygon(pt, poly) {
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
export function layoutText(text, size, spacing, charShapes, advanceOf) {
  const shapes = [];
  let penX = 0;
  for (const ch of text) {
    if (ch === ' ') { penX += size * 0.45 + spacing; continue; }
    const glyphShapes = charShapes(ch, size) || [];
    for (const s of glyphShapes) {
      const pts = s.extractPoints(6);
      const moved = new THREE.Shape(pts.shape.map(p => new THREE.Vector2(p.x + penX, p.y)));
      for (const h of pts.holes) moved.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x + penX, p.y))));
      shapes.push(moved);
    }
    penX += advanceOf(ch, size) + spacing;
  }
  return { shapes, width: Math.max(0, penX - spacing) };
}

/** Adapter for an opentype.js Font object. */
export function opentypeAdapter(font) {
  return {
    charShapes(ch, size) {
      const glyph = font.charToGlyph(ch);
      if (!glyph || glyph.index === 0) return [];
      return contoursToShapes(opentypePathToContours(glyph.getPath(0, 0, size)));
    },
    advanceOf(ch, size) {
      const glyph = font.charToGlyph(ch);
      const scale = size / font.unitsPerEm;
      return glyph && glyph.advanceWidth ? glyph.advanceWidth * scale : size * 0.5;
    }
  };
}

/** Adapter for a three.js FontLoader font (typeface.json). */
export function typefaceAdapter(font) {
  const scale = size => size / font.data.resolution;
  return {
    charShapes(ch, size) {
      return font.generateShapes(ch, size);
    },
    advanceOf(ch, size) {
      const g = font.data.glyphs[ch] || font.data.glyphs['?'];
      return g ? g.ha * scale(size) : size * 0.5;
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
 * Build the three sign parts from outline shapes.
 * opts: { depth, wall, baseT, faceT, tolerance }
 * Returns { geometries: {shell, base, face}, contours, perimeter, bounds }
 * where contours are the flat design outlines (for DXF/SVG/nesting).
 */
export function buildParts(shapes, opts) {
  const { depth, wall, baseT, faceT, tolerance } = opts;
  const shellGeos = [], baseGeos = [], faceGeos = [];
  const contours = [];
  let perimeter = 0;

  for (const shape of shapes) {
    const { shape: outer, holes } = shape.extractPoints(6);
    contours.push({ outer, holes });
    perimeter += contourLength(outer);

    // Back base: the full solid outline (with its counter holes).
    const baseShape = new THREE.Shape(outer);
    for (const h of holes) baseShape.holes.push(new THREE.Path(h));
    baseGeos.push(extrude(baseShape, baseT, 0));

    // Channel shell: outer ring (outer minus inner offset) plus a ring
    // around every counter (letter hole), so the channel is truly hollow.
    const inner = offsetPolygon(outer, -wall);
    if (inner.length >= 3 && signedArea(inner) > 0.5) {
      const ring = new THREE.Shape(outer);
      ring.holes.push(new THREE.Path(inner));
      shellGeos.push(extrude(ring, depth, baseT));
    } else {
      // Stroke too thin to hollow at this wall thickness: solid wall block.
      shellGeos.push(extrude(baseShape, depth, baseT));
    }
    for (const h of holes) {
      const grown = offsetPolygon(h, wall);
      if (grown.length >= 3) {
        const ring = new THREE.Shape(grown);
        ring.holes.push(new THREE.Path(h));
        shellGeos.push(extrude(ring, depth, baseT));
      }
    }

    // Diffuser face: outline shrunk by the snap-fit tolerance, sitting
    // inside the channel with its front flush with the shell front.
    const faceOuter = offsetPolygon(outer, -tolerance);
    if (faceOuter.length >= 3) {
      const faceShape = new THREE.Shape(faceOuter);
      for (const h of holes) {
        const shrunkHole = offsetPolygon(h, tolerance);
        if (shrunkHole.length >= 3) faceShape.holes.push(new THREE.Path(shrunkHole));
      }
      faceGeos.push(extrude(faceShape, faceT, baseT + depth - faceT));
    }
  }

  const merge = list => (list.length ? mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g), false) : null);
  const geometries = { shell: merge(shellGeos), base: merge(baseGeos), face: merge(faceGeos) };

  const box = new THREE.Box3();
  for (const g of Object.values(geometries)) {
    if (g) { g.computeBoundingBox(); box.union(g.boundingBox); }
  }
  return { geometries, contours, perimeter, bounds: box };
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
  const volCm3 = PARTS.reduce((s, p) => s + geometryVolumeMm3(design.geometries[p]), 0) / 1000;
  const filamentG = volCm3 * 1.24; // PLA density g/cm3
  const ledM = design.perimeter / 1000; // one LED run around each letter outline
  const psuW = Math.ceil((ledM * 14.4 * 1.25) / 10) * 10; // 14.4 W/m strip + 25% headroom, round to 10 W
  const size = new THREE.Vector3();
  design.bounds.getSize(size);
  return { filamentG, ledM, psuW, widthMm: size.x, heightMm: size.y, depthMm: opts.baseT + opts.depth };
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
  return { items, sheets };
}
