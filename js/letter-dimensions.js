// Optional, absolute millimetre overrides. Missing keys inherit the sign
// settings dynamically, including after a global slider or lighting change.
export const DIMENSION_RANGES = Object.freeze({
  depth: Object.freeze([5, 500]), wall: Object.freeze([1.2, 6]),
  baseT: Object.freeze([1, 10]), faceT: Object.freeze([1, 8])
});
export const DIMENSION_KEYS = Object.freeze(Object.keys(DIMENSION_RANGES));

export function readLetterDimensions(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid letter dimensions.');
  const out = {};
  for (const [key, n] of Object.entries(value)) {
    const range = DIMENSION_RANGES[key];
    if (!Object.hasOwn(DIMENSION_RANGES, key) || typeof n !== 'number' || !Number.isFinite(n) || n < range[0] || n > range[1])
      throw Error('Invalid letter dimension: ' + key);
    out[key] = n;
  }
  return out;
}

export function letterParams(global, edit, target = 'printer') {
  return { ...global, ...(target === 'laser' ? {} : edit?.dimensions), solid: Boolean(edit?.solid) };
}

// Keep a diffuser inside the shell height and leave at least 1 mm of
// internal Z room for hollow letters. This is a geometric floor, not a
// claim that an actual LED strip fits. Preserve the requested thickness in
// the project so it is restored when the letter is made deeper again.
export function fabricationDimensions(opts, { face, solid }) {
  const { depth, wall, baseT, faceT } = opts;
  const effectiveFace = face ? Math.min(faceT, depth - (solid ? 0 : 1)) : faceT;
  return { depth, wall, baseT, faceT: effectiveFace, requestedFaceT: faceT, hasFace: face, solid };
}

// Slice fill comes from each letter's actual Z extent, not the tallest
// letter's top plane. Halo spacers remain outline-only below the back.
export function sliceSlabPart(d, z) {
  if (!d || z < 0 || z >= d.baseT + d.depth) return null;
  if (z < d.baseT) return 'base';
  if (d.hasFace && z >= d.baseT + d.depth - d.faceT) return 'face';
  return d.solid ? 'shell' : null;
}
