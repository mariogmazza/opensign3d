// Turn checked per-letter plans into independent slicer files and an assembly map.
import { build3mf, slug } from './io.js';
import { onBuildPlate } from './print-plan.js';

const fmt = n => (Math.round(n * 10) / 10).toFixed(1);
const xml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'}[char]));
const letterName = (group, i) => `${i + 1}. ${group.label}`;
const jointDescription = cut => ({ flush: ' (recessed glue key)', dowel: ' (blind-hole alignment pin)', plug: ' (integrated plug and socket)' }[cut.connector] ?? (cut.bridge ? ' (back bridge)' : ''));
const description = (cut, bounds) => {
  const joint = jointDescription(cut);
  if (cut.start) {
    const coords = p => `(${fmt(p[0] - bounds.min.x)}, ${fmt(p[1] - bounds.min.y)})`;
    const angle = Math.atan2(cut.end[1] - cut.start[1], cut.end[0] - cut.start[0]) * 180 / Math.PI;
    return `${fmt(angle)}° from ${coords(cut.start)} to ${coords(cut.end)} mm${joint}`;
  }
  const x = cut.axis === 'X';
  return `${x ? 'Vertical' : 'Horizontal'} cut ${fmt(cut.at - bounds.min[x ? 'x' : 'y'])} mm from the ${x ? 'left' : 'bottom'}${joint}`;
};

export function assemblyMap(groups) {
  if (!groups.length) return '';
  const xmin = Math.min(...groups.map(g => g.bounds.min.x));
  const ymin = Math.min(...groups.map(g => g.bounds.min.y));
  const xmax = Math.max(...groups.map(g => g.bounds.max.x));
  const ymax = Math.max(...groups.map(g => g.bounds.max.y));
  const nx = x => fmt(x - xmin), ny = y => fmt(ymax - y);
  const width = xmax - xmin, height = ymax - ymin;
  const labelHeight = Math.max(4, Math.min(width, height) / 18);
  const ring = points => points.length ? `M${points.map(p => `${nx(p.x)},${ny(p.y)}`).join(' L')}Z` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Front view of sign showing suggested cut lines" viewBox="-4 -4 ${fmt(width + 8)} ${fmt(height + 8)}"><title>Cut map: dashed red lines are shell/back cuts; dotted blue lines are independent front cuts</title>
  <rect x="-4" y="-4" width="${fmt(width + 8)}" height="${fmt(height + 8)}" fill="#f5f7fb"/>
  ${groups.map((g, index) => {
    const { min, max } = g.bounds;
    const shape = g.outline.map(p => ring(p.outer) + p.holes.map(ring).join('')).join('');
    const renderLines = (cuts, front) => cuts.map((c, i) => {
      const x = c.axis === 'X';
      const a = c.start ?? (x ? [c.at, c.span[0]] : [c.span[0], c.at]);
      const b = c.end ?? (x ? [c.at, c.span[1]] : [c.span[1], c.at]);
      const x1 = nx(a[0]), x2 = nx(b[0]), y1 = ny(a[1]), y2 = ny(b[1]);
      return `<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${front ? '#124dd3' : '#b42318'}" stroke-width="1.5" stroke-dasharray="${front ? '2 4' : '5 3'}" vector-effect="non-scaling-stroke"><title>${front ? 'Front cut' : 'Shell/back cut'} ${i + 1}${jointDescription(c)}</title></line>`;
    }).join('');
    const markers = g.parts.filter(p => p.connector).map(p => {
      const b = p.geometry.boundingBox, x = nx((b.min.x + b.max.x) / 2), y = ny((b.min.y + b.max.y) / 2);
      return `<text x="${x}" y="${y}" text-anchor="middle" font-family="sans-serif" font-weight="bold" fill="#143b27" font-size="${labelHeight}">${p.connectorType === 'flush' ? 'K' : p.connectorType === 'dowel' ? 'P' : 'B'}${p.cutNumber}</text>`;
    }).join('');
    const integral = g.cuts.flatMap((cut, i) => (cut.integratedJoints ?? []).map(({ center: [x, y] }) =>
      `<text x="${nx(x)}" y="${ny(y)}" text-anchor="middle" font-family="sans-serif" font-weight="bold" fill="#71317c" font-size="${labelHeight}">J${i + 1}</text>`)).join('');
    return `<g><title>${xml(letterName(g, index))}</title><path d="${shape}" fill="#9ab3d5" fill-rule="evenodd"/>${renderLines(g.cuts, false)}${renderLines(g.frontPlan?.cuts ?? [], true)}<text x="${nx((max.x + min.x) / 2)}" y="${ny(max.y - labelHeight)}" text-anchor="middle" font-family="sans-serif" font-weight="bold" fill="#142741" font-size="${labelHeight}">${index + 1}</text>${markers}${integral}</g>`;
  }).join('')}</svg>`;
}

export async function buildPrintKit(groups, bed, name, options) {
  const zip = new JSZip();
  const lines = [], warnings = options.joined ? ['Whole-sign joining bars aren’t included in this separate-letter export. Arrange and mount the letters individually.'] : [];
  let count = 0, bridges = 0, keys = 0, pins = 0, plugs = 0, cuts = 0, faceCuts = 0;
  const limits = [bed.width - 2 * bed.margin, bed.depth - 2 * bed.margin, bed.height];
  const files = [];
  const map = assemblyMap(groups);
  for (const [index, group] of groups.entries()) {
    const label = letterName(group, index), prefix = `${String(index + 1).padStart(2, '0')}-${slug(group.label)}`;
    cuts += group.cuts.length;
    faceCuts += group.frontPlan?.cuts.length ?? 0;
    plugs += group.cuts.filter(c => c.connector === 'plug').length;
    const pieces = [...group.parts, ...(group.frontPlan?.parts ?? [])];
    for (const [i, piece] of pieces.entries()) {
      if (++count > 200) throw Error('This plan has over 200 files. Try a larger bed or export fewer letters at a time.');
      const pieceType = piece.connector ? ({ flush: 'recessed-key', dowel: 'alignment-pin' }[piece.connectorType] ?? 'back-connector') : slug(piece.id);
      const segment = piece.connector ? piece.cutNumber : piece.segment;
      const roles = (piece.joints ?? []).map(j => `-cut${j.cutNumber}-${j.role}`).join('');
      if (piece.connectorType === 'flush') keys++;
      else if (piece.connectorType === 'dowel') pins++;
      else if (piece.connector) bridges++;
      const file = `${prefix}/${String(i + 1).padStart(2, '0')}-${pieceType}-${segment}${roles}.3mf`;
      const faceDown = options.frontOrientation === 'front' && /^face(?:-|$)/.test(piece.id);
      const stock = faceDown ? piece.geometry.clone().rotateX(Math.PI) : piece.geometry;
      const fitted = onBuildPlate(stock, piece.rotation);
      if (faceDown) stock.dispose();
      fitted.translate(bed.width / 2, bed.depth / 2, 0);
      try {
        fitted.computeBoundingBox();
        const b = fitted.boundingBox, size = ['x', 'y', 'z'].map(k => b.max[k] - b.min[k]);
        if (size.some((n, axis) => !Number.isFinite(n) || n <= 0 || n > limits[axis] + 0.001)) {
          throw Error(`${label}: a planned part exceeds the printable dimensions. Try a larger bed.`);
        }
        const blob = await build3mf([{ ...piece, geometry: fitted }], piece.name);
        zip.file(file, await blob.arrayBuffer());
        files.push(`- ${file} — ${size.map(fmt).join(' × ')} mm${piece.rotation ? ' (rotated on bed)' : ''}${faceDown ? ' (visible face down)' : ''}`);
      } finally { fitted.dispose(); }
    }
    if (group.cuts.length) lines.push(`${label}: ${group.cuts.map((cut, i) => `Cut ${i + 1}: ${description(cut, group.bounds)}`).join('; ')}.`);
    if (group.frontTip) lines.push(`${label} front: ${group.frontTip}${group.frontPlan.cuts.length ?
      ' ' + group.frontPlan.cuts.map((cut, i) => `Front cut ${i + 1}: ${description(cut, group.bounds)}`).join('; ') + '.' : ''}`);
    warnings.push(...group.warnings.map(w => `${label}: ${w}`), ...(group.frontPlan?.warnings ?? []).map(w => `${label} front: ${w}`));
  }
  const summary = `${groups.length} letter${groups.length === 1 ? '' : 's'} · ${cuts} cut${cuts === 1 ? '' : 's'} · ${count} printable file${count === 1 ? '' : 's'}${bridges ? ` · ${bridges} back connector${bridges === 1 ? '' : 's'}` : ''}${keys ? ` · ${keys} recessed key${keys === 1 ? '' : 's'}` : ''}${pins ? ` · ${pins} alignment pin${pins === 1 ? '' : 's'}` : ''}${plugs ? ` · ${plugs} integrated plug${plugs === 1 ? '' : 's'}` : ''}${faceCuts ? ` · ${faceCuts} front cut${faceCuts === 1 ? '' : 's'}` : ''}`;
  zip.file('START-HERE.txt', [
    name, summary,
    `Bed: ${bed.width} × ${bed.depth} × ${bed.height} mm. The plan leaves ${bed.margin} mm around each XY edge. Your slicer's brim, purge tower and blocked areas may need more space.`,
    '', '1. Unzip and open assembly-map.svg in a browser. It shows the front, numbered letters, red dashes for shell/back cuts, dotted blue for independent front cuts, B for glue-on bridges, K for recessed keys P for alignment pins, and J for integrated plug joints.',
    '2. Open one 3MF at a time in your slicer. Confirm the plate and material before slicing. Set the filament yourself if the slicer ignores the saved color. Some files contain multiple loose pieces. Keep them together and dry-fit them on the matching base.',
    '3. Match parts to their letter folders. Dry-fit the faces and sides with the matching rear pieces. Every 3MF is laid flat separately, so its export position is not its assembly position.',
    ...(bridges ? ['4. B bridges: glue the bridge across the indicated cut from behind. Leave at least 2 mm behind the sign, plus any adhesive.'] : []),
    ...(keys ? ['K keys: dry-fit the key into the two recessed pockets, then glue it from the back. The design has 0.3 mm side clearance per edge; the key is 0.2 mm shallower than the pocket. Actual fit depends on your printer and material. Use only enough adhesive to avoid leaving a bump.'] : []),
    ...(pins ? ['P pins: dry-fit in the two blind holes. Glue only after the seam closes fully. These printed dowels are for alignment, not structural mounting.'] : []),
    ...(plugs ? ['Integrated plugs: slide the two pieces together along the direction normal to the cut instead of forcing the plug sideways. Dry-fit before gluing.'] : []),
    ...(faceCuts ? ['Front cuts: fit the shell and backing first, then align the visible front edges. Keep adhesive out of the light path and test on scrap. On lit signs, even a fine seam can still show.'] : []),
    ...(cuts || faceCuts ? ['To hide a seam, match the face edges before gluing. Use a material-compatible adhesive; test on scrap first. These connectors are not structural mounts. Clear wiring and mounting holes before installation. Illuminated fronts can reveal even a fine seam.'] : []),
    '', 'Cut plan:', ...(lines.length ? lines.map(line => `- ${line}`) : ['- No cuts needed. Print the letters separately.']),
    ...(warnings.length ? ['', 'Check before printing:', ...warnings.map(w => `- ${w}`)] : []),
    '', 'Print files:', ...files, ''
  ].join('\n'));
  zip.file('assembly-map.svg', map);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
  return { blob, summary, lines, warnings, map };
}
