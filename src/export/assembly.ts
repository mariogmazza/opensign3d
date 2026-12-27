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

export interface AssemblyWiring {
  psuLabel: string;
  voltage: number;
  totalWatts: number;
  mainFuseA: number;
  branches: Array<{
    letter: string;
    stripMm: number;
    fuseA: number;
    gaugeAwg: number;
    wireMm: number;
    dropPct: number;
    injectionPoints: number;
  }>;
  buyList: Array<{ label: string; qty: string; note?: string }>;
}

export interface AssemblyWeather {
  environment: string;
  drains: number;
  drainDiaMm: number;
  glandLetter: string | null;
  gasketParts: number;
  faceScrews: number;
  seamSeal: string;
  notes: string[];
}

export interface AssemblyData {
  sign: string;
  bed: { x: number; y: number; z: number };
  material: string;
  environment: string;
  parts: AssemblyPart[];
  seams: AssemblySeam[];
  steps: string[];
  wiring?: AssemblyWiring;
  weather?: AssemblyWeather;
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
          : connectorId === 'boss'
            ? [
                'Dry-fit the two halves — the boss posts should meet face to face',
                'Press the M3 heat-set inserts into the boss pockets with a soldering iron, straight and slow',
                'Bolt the posts together with M3 × 12 screws — hand-tight only, ≤ 0.4 N·m in printed bosses',
                'This joint stays reversible: unbolt it to service the letter',
              ]
            : connectorId === 'dovetail'
              ? [
                  'Dry-fit the two halves — the rails on the back must line up into one keyway',
                  'Slide the dovetail key in from the letter edge until it crosses the seam (chamfered end first)',
                  `Glue with ${mat.seamAdhesive.toLowerCase()} if the joint should be permanent`,
                  'Cure flat on the back plate',
                ]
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

  /* ---- Phase 5: the wiring plan (fused parallel branches) ---- */
  const power = permit.power;
  let wiring: AssemblyWiring | undefined;
  if (power.lit && power.branches.length > 0) {
    wiring = {
      psuLabel: `${power.psu.watts} W ${power.voltage} V supply${
        project.environment !== 'indoor' && project.psuLocation === 'external'
          ? ' — IP67 weatherproof brick'
          : ''
      }`,
      voltage: power.voltage,
      totalWatts: Math.round(power.totalWatts * 10) / 10,
      mainFuseA: power.mainFuseA,
      branches: power.branches.map((b) => ({
        letter: b.char,
        stripMm: b.stripMm,
        fuseA: b.fuseA,
        gaugeAwg: b.gauge.awg,
        wireMm: b.wireMm,
        dropPct: Math.round(b.dropPct * 10) / 10,
        injectionPoints: b.injectionPoints,
      })),
      buyList: power.partsList.map(({ label, qty, note }) => ({ label, qty, note })),
    };
    const wireStep =
      `Wire every letter as its OWN fused branch from the supply (see the wiring page) — parallel branches, never letter-to-letter in series. Fuse each branch at the supply end: ${power.branches.map((b) => `${b.char} = ${b.fuseA} A`).join(', ')}.`;
    steps.splice(4, 0, wireStep);
    if (power.totalInjectionPoints > 0) {
      steps.splice(
        5,
        0,
        `Feed the light again at the ${power.totalInjectionPoints} marked injection point${power.totalInjectionPoints > 1 ? 's' : ''} — that's what keeps the far ends as bright as the starts.`,
      );
    }
  }

  /* ---- Phase 6: the weather kit, when the sign lives outdoors ---- */
  let weather: AssemblyWeather | undefined;
  if (project.environment !== 'indoor') {
    const w = permit.weather;
    const glandGi = w.glandGlyphIndex;
    const glandLetter =
      glandGi != null && permit.kernel.weather[glandGi]?.glandApplied
        ? (permit.layout.glyphs[glandGi]?.char ?? null)
        : null;
    const faceScrews = permit.kernel.weather.reduce((s, o) => s + o.screwsApplied, 0);
    const gasketParts = permit.parts.filter((pt) => pt.role === 'gasket').length;
    const notes: string[] = [
      'This sign is built for outdoor weather as a design intent — home-printed parts carry no certified IP rating; the drains, gland and gasket are the real-world practice, done properly.',
      'Hang the sign exactly as designed, never rotated: the weep holes sit at the letters\' true low points only in this orientation.',
      'Mount on standoffs with at least 10 mm of air behind the sign so the drains can weep. Stainless (A2/A4) fasteners only.',
    ];
    if (w.profile.seamSeal !== 'none') {
      notes.push(
        'Seal every seam from INSIDE with neutral-cure silicone or MS polymer before fitting the faces. Never acetoxy silicone near electronics — its vinegar fumes corrode them.',
      );
    }
    if (glandLetter) {
      notes.push(
        `The power cable enters letter ${glandLetter} from below through the printed gland boss — fit a PG7 gland (clamps 3–6.5 mm cable; PG7 and M12×1.5 are different thread standards — this boss is PG7), and leave a drip loop in the cable below the boss so water runs off, not in.`,
      );
    }
    if (w.profile.vents === 'membrane') {
      notes.push(
        'No open vents outdoors: heat is handled by the supply\'s extra headroom. A glue-in membrane vent (Ø10) is the optional extra if the sign bakes in full sun.',
      );
    }
    weather = {
      environment: project.environment,
      drains: permit.kernel.weather.reduce((s, o) => s + o.drainsApplied, 0),
      drainDiaMm: w.profile.drainDiaMm,
      glandLetter,
      gasketParts,
      faceScrews,
      seamSeal: w.profile.seamSeal,
      notes,
    };
    if (wiring) {
      if (glandLetter) {
        wiring.buyList.push({
          label: 'Cable gland PG7 (clamps 3–6.5 mm cable)',
          qty: '1',
          note: `For the printed boss on letter ${glandLetter}.`,
        });
      }
      wiring.buyList.push({
        label: 'Rubber grommets for the plain wire holes',
        qty: `${Math.max(0, power.branches.length - (glandLetter ? 1 : 0))}`,
        note: 'Every non-gland letter entry gets a grommet so the cable can\'t chafe.',
      });
    }
    if (faceScrews > 0) {
      steps.splice(
        steps.length - 1,
        0,
        `Screw every face down onto its gasket cord with the M3 screws (${faceScrews} total) — snug them evenly, hand-tight. The gasket only seals under that even squeeze.`,
      );
    }
    if (w.profile.seamSeal !== 'none') {
      steps.splice(
        steps.length - 1,
        0,
        'Before the faces go on: run a bead of neutral-cure silicone along every seam from inside (never acetoxy — it corrodes electronics).',
      );
    }
    // Weather buy items live on the wiring buy list when lit; an unlit
    // outdoor sign gets them on the weather notes instead.
    const weatherBuy: Array<{ label: string; qty: string; note?: string }> = [];
    if (w.profile.seamSeal !== 'none') {
      weatherBuy.push({
        label: 'Neutral-cure silicone or MS-polymer sealant',
        qty: '1 tube',
        note: 'For the inside seam beads. NOT acetoxy silicone.',
      });
    }
    if (faceScrews > 0) {
      weatherBuy.push({
        label: 'M3 × 10 self-tapping screws, stainless',
        qty: `${faceScrews}`,
        note: 'One per face-screw pilot in the shell rims.',
      });
    }
    if (wiring) {
      wiring.buyList.push(...weatherBuy);
    } else if (weatherBuy.length > 0) {
      weather.notes.push(
        ...weatherBuy.map((b) => `Buy: ${b.label} × ${b.qty}. ${b.note ?? ''}`),
      );
    }
  }

  return {
    sign: project.name,
    bed: printer.bed,
    material: project.material,
    environment: project.environment,
    parts,
    seams,
    steps,
    wiring,
    weather,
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

/**
 * The wiring page (ENG §3.6): the back of the sign as a C-plate —
 * the supply, one fused branch per letter to its wire hole, injection
 * points marked, and the gland boss ringed at the exit letter. Drawn
 * from the same power plan the checks approved.
 */
export function wiringDiagramSvg(permit: ExportPermit): string {
  const { layout, power, led, weather } = permit;
  const W = Math.max(1, layout.widthMm);
  const H = Math.max(1, layout.heightMm);
  const psu = power.psuPos;
  // Frame in the assembly-map's flipped frame (y down), extended to
  // wherever the supply sits.
  const px = (x: number) => x;
  const py = (y: number) => H - y;
  const psuSx = px(psu.x);
  const psuSy = py(psu.y);
  const x0 = Math.min(-14, psuSx - 60);
  const x1 = Math.max(W + 14, psuSx + 60);
  const y0 = Math.min(-14, psuSy - 30);
  const y1 = Math.max(H + 14, psuSy + 30);
  const fs = Math.max(7, H * 0.055);
  const parts: string[] = [];
  parts.push(
    `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="#0E2A47"/>`,
    `<path d="${ringsToSvgPath(layout.rings, H)}" fill="rgba(234,244,255,0.08)" stroke="#EAF4FF" stroke-width="${Math.max(0.8, H * 0.004)}"/>`,
  );
  // Branches: supply → each letter's wire hole, fuse tick mid-way.
  for (const b of power.branches) {
    const hole = led.glyphs[b.glyphIndex]?.wireHole;
    if (!hole) continue;
    const hx = px(hole.x);
    const hy = py(hole.y);
    const isGland = weather.glandGlyphIndex === b.glyphIndex;
    parts.push(
      `<line x1="${psuSx.toFixed(1)}" y1="${psuSy.toFixed(1)}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="#FFD98A" stroke-width="${Math.max(0.7, H * 0.003)}"/>`,
      `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="${Math.max(2.4, H * 0.016)}" fill="none" stroke="${isGland ? '#FF6B57' : '#3FD6FF'}" stroke-width="${Math.max(0.8, H * 0.004)}"/>`,
      `<text x="${((psuSx + hx) / 2 + 3).toFixed(1)}" y="${((psuSy + hy) / 2 - 2).toFixed(1)}" font-family="monospace" font-size="${fs * 0.8}" fill="#FFD98A">${b.fuseA}A</text>`,
    );
    if (b.injectionPoints > 0) {
      parts.push(
        `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="${Math.max(4.5, H * 0.03)}" fill="none" stroke="#FF6B57" stroke-width="${Math.max(0.7, H * 0.003)}" stroke-dasharray="3 2"/>`,
        `<text x="${(hx + 6).toFixed(1)}" y="${(hy - 5).toFixed(1)}" font-family="monospace" font-size="${fs * 0.75}" fill="#FF6B57">+${b.injectionPoints} FEED</text>`,
      );
    }
    if (isGland) {
      parts.push(
        `<text x="${(hx + 6).toFixed(1)}" y="${(hy + fs).toFixed(1)}" font-family="monospace" font-size="${fs * 0.75}" fill="#FF6B57">GLAND PG7</text>`,
      );
    }
  }
  // The supply itself.
  parts.push(
    `<rect x="${(psuSx - 26).toFixed(1)}" y="${(psuSy - 11).toFixed(1)}" width="52" height="22" fill="#12395E" stroke="#FFD98A" stroke-width="1.2"/>`,
    `<text x="${psuSx.toFixed(1)}" y="${(psuSy + fs * 0.35).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="${fs * 0.85}" fill="#FFD98A">PSU ${power.psu.watts}W</text>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" width="${Math.round(x1 - x0)}" height="${Math.round(y1 - y0)}">${parts.join('')}</svg>`;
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
  const wiringSection = data.wiring
    ? `<h2>Wiring — fused parallel branches</h2>
${wiringDiagramSvg(permit)}
<p>Supply: <b>${escapeHtml(data.wiring.psuLabel)}</b> · total light load ${data.wiring.totalWatts} W · main fuse ${data.wiring.mainFuseA} A. Every letter is its own branch — never wire letters in series.</p>
<table><tr><th>Letter</th><th>Light inside</th><th>Fuse</th><th>Wire</th><th>Wire to buy</th><th>Drop</th></tr>${data.wiring.branches
        .map(
          (b) =>
            `<tr><td>${escapeHtml(b.letter)}</td><td>${b.stripMm} mm</td><td>${b.fuseA} A</td><td>${b.gaugeAwg} AWG</td><td>${(b.wireMm / 1000).toFixed(1)} m</td><td>${b.dropPct}%${b.injectionPoints > 0 ? ` (+${b.injectionPoints} feed)` : ''}</td></tr>`,
        )
        .join('')}</table>
<h3>Buy list (electrics + weather)</h3>
<ul>${data.wiring.buyList.map((i) => `<li><b>${escapeHtml(i.label)}</b> — ${escapeHtml(i.qty)}${i.note ? ` · ${escapeHtml(i.note)}` : ''}</li>`).join('')}</ul>`
    : '';
  const weatherSection = data.weather
    ? `<h2>Weather kit — built for outdoor weather</h2>
<ul>
<li><b>${data.weather.drains} weep holes</b> (Ø${data.weather.drainDiaMm} mm) at the letters' low points — drainage, not sealing, is what keeps a sign dry.</li>
${data.weather.glandLetter ? `<li><b>Cable gland boss</b> on letter ${escapeHtml(data.weather.glandLetter)} — PG7 gland, cable enters from below with a drip loop.</li>` : ''}
${data.weather.gasketParts > 0 ? `<li><b>${data.weather.gasketParts} gasket cord pieces</b> (TPU) in rim grooves, faces screwed down with ${data.weather.faceScrews} M3 screws.</li>` : ''}
</ul>
<ul>${data.weather.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`
    : '';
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
${wiringSection}
${weatherSection}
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
  ];
  if (data.wiring) {
    lines.push(
      '',
      'WIRING — FUSED PARALLEL BRANCHES (never series)',
      `  Supply: ${data.wiring.psuLabel} · light load ${data.wiring.totalWatts} W · main fuse ${data.wiring.mainFuseA} A`,
      ...data.wiring.branches.map(
        (b) =>
          `  Letter ${b.letter}: ${b.stripMm} mm of light · fuse ${b.fuseA} A · wire ${b.gaugeAwg} AWG (${(b.wireMm / 1000).toFixed(1)} m) · drop ${b.dropPct}%${b.injectionPoints > 0 ? ` · +${b.injectionPoints} injection feed(s)` : ''}`,
      ),
      '',
      'BUY LIST',
      ...data.wiring.buyList.map((i) => `  - ${i.label} — ${i.qty}${i.note ? ` (${i.note})` : ''}`),
    );
  }
  if (data.weather) {
    lines.push(
      '',
      `WEATHER KIT — ${data.weather.environment.toUpperCase()} (built for outdoor weather; design intent, no certified IP rating)`,
      `  Weep holes: ${data.weather.drains} × Ø${data.weather.drainDiaMm} mm at the letters' low points`,
      ...(data.weather.glandLetter
        ? [`  Cable gland boss on letter ${data.weather.glandLetter} — PG7 gland, entry from below, drip loop`]
        : []),
      ...(data.weather.gasketParts > 0
        ? [`  Gasket cord pieces: ${data.weather.gasketParts} (TPU) · face screws: ${data.weather.faceScrews} × M3`]
        : []),
      ...data.weather.notes.map((n) => `  - ${n}`),
    );
  }
  lines.push(
    '',
    'Faces print face-down unless assembly.json says otherwise (rotation/faceDown per part).',
    'Every part in this kit passed the printability checks — nothing in here prints in the air.',
  );
  return lines.join('\n');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
