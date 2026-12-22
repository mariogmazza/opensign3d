import type { ExportPermit } from '../checks/assess';
import { CONNECTORS } from '../splitting/planner';
import { material } from '../data/materials';
import { resolvePrinter } from '../data/printers';
import { ledProduct } from '../led/products';
import { ringsToSvgPath } from '../text-layout/layout';

/**
 * assembly — the data behind the kit's pictures and words (ENG §2.5).
 * One source: assembly.json, the SVG assembly map, the build cards and
 * START-HERE all render from this structure, so they cannot disagree.
 */

export interface AssemblyPart {
  id: string;
  letter: string;
  role: string;
  file: string;
  sizeMm: [number, number, number];
  rotation: [number, number, number];
  faceDown: boolean;
  printOrder: number;
  grams: number;
}

export interface AssemblySeam {
  cut: number;
  letter: string;
  between: string[];
  connector: string;
  adhesive: string;
  steps: string[];
}

export interface AssemblyData {
  sign: string;
  bed: { x: number; y: number; z: number };
  material: string;
  environment: string;
  parts: AssemblyPart[];
  seams: AssemblySeam[];
  steps: string[];
}

export function buildAssemblyData(permit: ExportPermit): AssemblyData {
  const { project, plan, kernel } = permit;
  const mat = material(project.material);
  const printer = resolvePrinter(project);
  const reportById = new Map(permit.print.parts.map((r) => [r.partId, r] as const));

  const parts: AssemblyPart[] = permit.parts.map((p) => {
    const report = reportById.get(p.id);
    return {
      id: p.id,
      letter: p.char,
      role: p.role,
      file: p.file,
      sizeMm: [
        Math.round(p.sizeMm[0] * 10) / 10,
        Math.round(p.sizeMm[1] * 10) / 10,
        Math.round(p.sizeMm[2] * 10) / 10,
      ],
      rotation: report?.orientation.rotDeg ?? [0, 0, 0],
      faceDown: report?.orientation.faceDown ?? false,
      printOrder: p.printOrder,
      grams: Math.round(p.grams * 10) / 10,
    };
  });

  // Kernel cut indices are per-glyph (the order cuts were handed over).
  const perGlyphCutIndex = new Map<object, number>();
  {
    const counts = new Map<number, number>();
    for (const cut of plan.cuts) {
      const idx = counts.get(cut.glyphIndex) ?? 0;
      perGlyphCutIndex.set(cut, idx);
      counts.set(cut.glyphIndex, idx + 1);
    }
  }
  const seams: AssemblySeam[] = plan.cuts.map((cut, i) => {
    const outcome = kernel.connectorOutcomes.find(
      (o) => o.glyphIndex === cut.glyphIndex && o.cutIndex === perGlyphCutIndex.get(cut),
    );
    const applied = outcome?.applied ?? cut.connector === 'none';
    const connectorId = applied ? cut.connector : 'none';
    const spec = CONNECTORS[connectorId];
    const between = permit.parts
      .filter((p) => p.glyphIndex === cut.glyphIndex && p.rect)
      .filter((p) => {
        const rect = p.rect!;
        const atLocal = cut.atMm - (cut.axis === 'x' ? p.glyphMin[0] : p.glyphMin[1]);
        const edge = cut.axis === 'x' ? [rect.x0, rect.x1] : [rect.y0, rect.y1];
        return Math.abs(edge[0] - atLocal) < 0.05 || Math.abs(edge[1] - atLocal) < 0.05;
      })
      .map((p) => p.id)
      .filter((v, idx, arr) => arr.indexOf(v) === idx);
    return {
      cut: i + 1,
      letter: permit.layout.glyphs[cut.glyphIndex]?.char ?? '?',
      between,
      connector: connectorId,
      adhesive: mat.seamAdhesive,
      steps:
        connectorId === 'none'
          ? ['Dry-fit the two halves', `Glue with ${mat.seamAdhesive.toLowerCase()}`, 'Cure flat on the back plate']
          : [
              'Dry-fit the two halves',
              `Fit the ${spec.name.toLowerCase()} (${spec.dims})`,
              `Glue with ${mat.seamAdhesive.toLowerCase()}`,
              'Cure flat on the back plate',
            ],
    };
  });

  const product = ledProduct(project.ledProductId);
  const fitTest = permit.parts.find((p) => p.printOrder === 1);
  const steps: string[] = [
    `Print the pieces in the order in assembly.json — piece 1 (${fitTest?.name ?? 'the fit-test piece'}) is your fit test: check a joint and the ${product.widthMm} mm light channel before printing the rest.`,
    'Dry-fit all pieces against the assembly map. Photograph the dry fit before any glue.',
    `Glue one seam at a time with ${mat.seamAdhesive.toLowerCase()}. ${mat.seamNote}`,
    project.lightingMode !== 'none'
      ? `Wire the ${product.name.toLowerCase()} through each letter's back hole, following the light path from the app. Leave a 20 mm service loop per letter.`
      : 'No lights in this sign — skip the wiring steps.',
    'Light-leak test in a dark room before hanging: bright seams get a touch of glue from inside, never on the face.',
    'Only then mount the sign.',
  ];

  return {
    sign: project.name,
    bed: printer.bed,
    material: project.material,
    environment: project.environment,
    parts,
    seams,
    steps,
  };
}

/** Front-view assembly map: outlines, piece boxes, piece numbers, cut
 *  lines and connector markers (ENG §2.5). */
export function assemblyMapSvg(permit: ExportPermit): string {
  const { layout, plan } = permit;
  const W = Math.max(1, layout.widthMm);
  const H = Math.max(1, layout.heightMm);
  const pad = Math.max(8, W * 0.04);
  const fs = Math.max(7, H * 0.07);
  const parts: string[] = [];
  parts.push(
    `<rect x="0" y="0" width="${W + pad * 2}" height="${H + pad * 2}" fill="#0E2A47"/>`,
  );
  // Face outlines (sign space, y flipped for SVG).
  parts.push(
    `<path d="${ringsToSvgPath(layout.rings, H)}" transform="translate(${pad} ${pad})" fill="rgba(234,244,255,0.10)" stroke="#EAF4FF" stroke-width="${Math.max(0.8, H * 0.004)}"/>`,
  );
  // Piece boxes + numbers. Rects are glyph-local; the glyph's sign-space
  // min corner (part.glyphMin) places them on the map.
  for (const part of permit.parts) {
    if (!part.rect || part.role !== 'shell') continue;
    const gx = part.glyphMin[0];
    const gy = part.glyphMin[1];
    const px = gx + part.rect.x0 + pad;
    const py = H - (gy + part.rect.y1) + pad;
    const pw = part.rect.x1 - part.rect.x0;
    const ph = part.rect.y1 - part.rect.y0;
    parts.push(
      `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" fill="none" stroke="#3FD6FF" stroke-width="${Math.max(0.6, H * 0.003)}" stroke-dasharray="4 3"/>`,
      `<text x="${(px + pw / 2).toFixed(1)}" y="${(py + ph / 2 + fs * 0.35).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="${fs}" fill="#FFD98A">${part.pieceNumber}</text>`,
    );
  }
  // Cut lines + connector markers.
  plan.cuts.forEach((cut) => {
    const glyph = layout.glyphs[cut.glyphIndex]!;
    const spec = CONNECTORS[cut.connector];
    if (cut.axis === 'x') {
      const x = cut.atMm + pad;
      parts.push(
        `<line x1="${x.toFixed(1)}" y1="${(H - (glyph.minY + glyph.heightMm) + pad).toFixed(1)}" x2="${x.toFixed(1)}" y2="${(H - glyph.minY + pad).toFixed(1)}" stroke="#FF6B57" stroke-width="${Math.max(0.8, H * 0.004)}"/>`,
        `<text x="${(x + 3).toFixed(1)}" y="${(H - (glyph.minY + glyph.heightMm / 2)).toFixed(1)}" font-family="monospace" font-size="${fs * 0.8}" fill="#FF6B57">${spec.code}</text>`,
      );
    } else {
      const y = H - cut.atMm + pad;
      parts.push(
        `<line x1="${(glyph.minX + pad).toFixed(1)}" y1="${y.toFixed(1)}" x2="${(glyph.minX + glyph.widthMm + pad).toFixed(1)}" y2="${y.toFixed(1)}" stroke="#FF6B57" stroke-width="${Math.max(0.8, H * 0.004)}"/>`,
        `<text x="${(glyph.minX + glyph.widthMm / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="${fs * 0.8}" fill="#FF6B57">${spec.code}</text>`,
      );
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W + pad * 2} ${H + pad * 2}" width="${Math.round(W + pad * 2)}" height="${Math.round(H + pad * 2)}">${parts.join('')}</svg>`;
}

/** One-page printable build cards (HTML for the kit ZIP). */
export function buildCardsHtml(permit: ExportPermit, data: AssemblyData): string {
  const mat = material(permit.project.material);
  const rows = [...permit.parts]
    .sort((a, b) => a.printOrder - b.printOrder)
    .map(
      (p) =>
        `<tr><td>${p.printOrder}</td><td>${escapeHtml(p.name)}</td><td>${p.sizeMm.map((v) => Math.round(v)).join(' × ')} mm</td><td>${p.grams.toFixed(0)} g</td></tr>`,
    )
    .join('');
  const seamRows = data.seams
    .map(
      (s) =>
        `<li><b>Seam ${s.cut} (letter ${escapeHtml(s.letter)})</b> — ${escapeHtml(CONNECTORS[s.connector as keyof typeof CONNECTORS]?.name ?? s.connector)}: ${s.steps.map(escapeHtml).join(' → ')}</li>`,
    )
    .join('');
  const stepRows = data.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(data.sign)} — build cards</title>
<style>
body{font-family:system-ui,sans-serif;margin:24px;color:#21303E;max-width:720px}
h1{font-size:24px} h2{font-size:17px;margin-top:26px}
table{border-collapse:collapse;width:100%} td,th{border:1px solid #B9CBD8;padding:6px 8px;font-size:13px;text-align:left}
li{margin-bottom:8px;font-size:14px;line-height:1.45}
.note{background:#FFF6DE;border-radius:10px;padding:10px 14px;font-size:13.5px}
svg{max-width:100%;height:auto}
</style></head><body>
<h1>${escapeHtml(data.sign)} — build cards</h1>
<p>${escapeHtml(mat.name)} · ${escapeHtml(permit.project.environment)} · bed ${data.bed.x} × ${data.bed.y} × ${data.bed.z} mm</p>
<p class="note">Slicer settings for ${escapeHtml(mat.name)}: nozzle ${mat.temps.nozzle}, bed ${mat.temps.bed}, chamber ${mat.temps.chamber}. Layer height ≤ ${mat.adhesion.layerMaxMm} mm on shells and connectors. Faces: 100% concentric top layers, no sparse infill under the glowing area.</p>
<h2>The map</h2>
${assemblyMapSvg(permit)}
<h2>Print in this order</h2>
<table><tr><th>#</th><th>Piece</th><th>Size</th><th>Filament</th></tr>${rows}</table>
<h2>Build steps</h2>
<ol>${stepRows}</ol>
${data.seams.length > 0 ? `<h2>Seams</h2><ul>${seamRows}</ul>` : ''}
</body></html>`;
}

export function startHereText(permit: ExportPermit, data: AssemblyData): string {
  const mat = material(permit.project.material);
  const lines = [
    `${data.sign} — print kit`,
    `Material: ${mat.name} (nozzle ${mat.temps.nozzle}, bed ${mat.temps.bed}, chamber ${mat.temps.chamber})`,
    `Printer bed used: ${data.bed.x} × ${data.bed.y} × ${data.bed.z} mm · Environment: ${data.environment}`,
    '',
    'PRINT ORDER',
    ...[...permit.parts]
      .sort((a, b) => a.printOrder - b.printOrder)
      .map((p) => `  ${p.printOrder}. ${p.name} — ${p.file} (${p.grams.toFixed(0)} g)`),
    '',
    'BUILD STEPS',
    ...data.steps.map((s, i) => `  ${i + 1}. ${s}`),
    '',
    'Faces print face-down unless assembly.json says otherwise (rotation/faceDown per part).',
    'Every part in this kit passed the printability checks — nothing in here prints in the air.',
  ];
  return lines.join('\n');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
