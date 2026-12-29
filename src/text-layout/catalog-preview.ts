import type opentype from 'opentype.js';

export interface CatalogPreview {
  path: string;
  viewBox: string;
}

/** Render the same real, fixed font outlines used by the sign editor.
 * No browser fallback typeface or user text is sent to a font service.
 * Keep a short, single-line sample so the comparison stays readable. */
export function catalogPreview(font: opentype.Font, text: string): CatalogPreview | null {
  const sample = Array.from(text.trim().replace(/\s+/g, ' ') || 'OPEN').slice(0, 24).join('');
  if (Array.from(sample).some(c => c !== ' ' && !font.charToGlyphIndex(c))) return null;
  const path = font.getPath(sample, 0, 0, 100);
  const { x1, y1, x2, y2 } = path.getBoundingBox();
  const width = x2 - x1, height = y2 - y1;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const pad = Math.max(1, height * 0.04);
  return { path: path.toPathData(2), viewBox: [x1 - pad, y1 - pad, width + 2 * pad, height + 2 * pad].join(' ') };
}
