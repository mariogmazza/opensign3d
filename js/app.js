// OpenSign3D — main application: studio UI, three.js viewport, state.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import {
  PARTS, layoutText, opentypeAdapter, typefaceAdapter,
  buildParts, estimateBom, nestContours, contourLength
} from './geometry.js';
import {
  download, slug, importSvg, importDxf, importStl, import3mf, importStep,
  build3mf, buildStlBlob, buildDxf, buildSvg, buildStep, buildPackage
} from './io.js';

const DEFAULT_FONT_URL = 'https://unpkg.com/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json';
const PART_LABEL = { shell: 'Channel_Shell', base: 'Back_Base', face: 'Diffuser_Face' };
const PART_EXPLODE = { base: -1, shell: 0, face: 1 };

const state = {
  target: 'printer',
  expert: false,
  text: 'OPEN',
  height: 150,
  depth: 60,
  wall: 2.4,
  baseT: 3,
  faceT: 3,
  tolerance: 0.3,
  spacing: 0,
  colors: { shell: '#2f6fed', base: '#39424f', face: '#f5f7fa' },
  ledColor: '#ffd9a0',
  ledIntensity: 0.7,
  sheet: { w: 600, h: 400, gap: 6 },
  source: { kind: 'text' }, // text | shapes | mesh
  shapes: null,             // outline shapes for shapes-source
  importedGeos: null,       // geometries for mesh-source
  design: null,             // buildParts result
  nesting: null,
  visible: { shell: true, base: true, face: true }
};

const $ = id => document.getElementById(id);
const els = {};
['textInput', 'heightRange', 'heightOut', 'depthRange', 'depthOut', 'fontSelect', 'dropzone', 'fileInput',
 'sourceLabel', 'expertToggle', 'themeSelect', 'installBtn', 'wallRange', 'wallOut', 'baseRange', 'baseOut',
 'faceRange', 'faceOut', 'tolRange', 'tolOut', 'spacingRange', 'spacingOut', 'colorShell', 'colorBase',
 'colorFace', 'gridToggle', 'axesToggle', 'explodeRange', 'ledColor', 'ledRange', 'ledOut', 'sheetCard',
 'sheetW', 'sheetH', 'sheetGap', 'nestingPreview', 'nestingInfo', 'exportFormat', 'formatWarning',
 'exportBtn', 'bomFilament', 'bomLed', 'bomPsu', 'bomSize', 'viewport', 'toast', 'svgImportHost', 'bgCustom',
 'bomLabelFilament', 'bomLabelLed', 'bomLabelPsu', 'bomLabelSize',
 'colorPop', 'colorPopTitle', 'colorPopHex', 'colorPopClose', 'popPreview', 'popH', 'popS', 'popL',
 'popHOut', 'popSOut', 'popLOut'
].forEach(id => els[id] = $(id));

let toastTimer = null;
function toast(msg, ms = 3400) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.hidden = true, ms);
}

/* ------------------------------------------------------------------ */
/* three.js scene                                                      */
/* ------------------------------------------------------------------ */

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
els.viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b0f17');
const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 20000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const GRID_THEMES = {
  dark: [0x445577, 0x223349],
  light: [0x7d8ea3, 0xaeb9c6],
  blueprint: [0x7fa8e0, 0x2c5aa0]
};
function makeGrid([c1, c2]) {
  const g = new THREE.GridHelper(2000, 40, c1, c2);
  g.rotation.x = Math.PI / 2; // model space: XY plane is the sign face, Z is depth
  return g;
}
let grid = makeGrid(GRID_THEMES.dark);
function setGridTheme(name) {
  const vis = grid.visible;
  scene.remove(grid);
  grid.geometry.dispose(); grid.material.dispose();
  grid = makeGrid(GRID_THEMES[name] || GRID_THEMES.dark);
  grid.visible = vis;
  scene.add(grid);
}
scene.add(grid);
const axes = new THREE.AxesHelper(120);
axes.visible = false;
scene.add(axes);

scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
keyLight.position.set(220, 320, 420);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xbfd4ff, 0.5);
fillLight.position.set(-260, -120, 240);
scene.add(fillLight);
const ledLight = new THREE.PointLight(0xffd9a0, 0, 0); // distance 0 = infinite
ledLight.decay = 0; // predictable glow regardless of sign size
scene.add(ledLight);

const signGroup = new THREE.Group();
scene.add(signGroup);
const partMeshes = {};

/* Theme-appropriate default viewport backgrounds. Switching the UI
   theme also re-skins the 3D view (a light theme with a near-black
   viewport reads as "theme does not work"), and the grid colours
   follow the background luminance so lines stay visible. */
const THEME_BG = { dark: '#0b0f17', light: '#dfe5ec', blueprint: '#0a2a5e' };
function gridThemeFor(hex) {
  const c = new THREE.Color(hex);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (lum > 0.55) return 'light';
  if (c.b > c.r + 0.08 && c.b > c.g + 0.03) return 'blueprint';
  return 'dark';
}
function applyViewportBg(hex) {
  scene.background.set(hex);
  els.bgCustom.value = hex;
  syncColorTrigger(els.bgCustom);
  setGridTheme(gridThemeFor(hex));
}

function resize() {
  const w = els.viewport.clientWidth || 600, h = els.viewport.clientHeight || 420;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

function frameCamera() {
  if (!state.design && !state.importedGeos) return;
  const box = new THREE.Box3().setFromObject(signGroup);
  if (box.isEmpty()) return;
  const center = new THREE.Vector3(); box.getCenter(center);
  const size = new THREE.Vector3(); box.getSize(size);
  const r = Math.max(size.x, size.y, size.z, 50);
  controls.target.copy(center);
  camera.position.set(center.x + r * 0.9, center.y + r * 0.55, center.z + r * 1.15);
  camera.near = Math.max(0.5, r / 100); camera.far = r * 40;
  camera.updateProjectionMatrix();
}

const POVS = {
  iso: (c, r) => [c.x + r * 0.9, c.y + r * 0.55, c.z + r * 1.15],
  front: (c, r) => [c.x, c.y, c.z + r * 1.6],
  back: (c, r) => [c.x, c.y, c.z - r * 1.6],
  top: (c, r) => [c.x, c.y + r * 1.6, c.z + 0.01],
  side: (c, r) => [c.x + r * 1.6, c.y, c.z]
};
document.querySelectorAll('[data-pov]').forEach(btn => btn.addEventListener('click', () => {
  const box = new THREE.Box3().setFromObject(signGroup);
  if (box.isEmpty()) return;
  const c = new THREE.Vector3(); box.getCenter(c);
  const s = new THREE.Vector3(); box.getSize(s);
  const r = Math.max(s.x, s.y, s.z, 50);
  const [x, y, z] = POVS[btn.dataset.pov](c, r);
  camera.position.set(x, y, z);
  controls.target.copy(c);
}));

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

/* ------------------------------------------------------------------ */
/* Fonts                                                               */
/* ------------------------------------------------------------------ */

const fontAdapters = new Map(); // select value -> adapter
let fontReady = false;

async function loadDefaultFont() {
  try {
    const font = await new FontLoader().loadAsync(DEFAULT_FONT_URL);
    fontAdapters.set('default', typefaceAdapter(font));
    fontReady = true;
    rebuild();
  } catch (err) {
    toast('Could not load the bundled font from CDN. Upload a .TTF font to continue.');
    console.error(err);
  }
}

function addUploadedFont(name, arrayBuffer) {
  const font = window.opentype.parse(arrayBuffer);
  const value = 'upload:' + name;
  fontAdapters.set(value, opentypeAdapter(font));
  const opt = document.createElement('option');
  opt.value = value; opt.textContent = name;
  els.fontSelect.appendChild(opt);
  els.fontSelect.value = value;
  fontReady = true;
  toast(`Font "${name}" loaded.`);
  refitOnRebuild = true;
  rebuild();
}

/* ------------------------------------------------------------------ */
/* Rebuild pipeline                                                    */
/* ------------------------------------------------------------------ */

function currentParams() {
  return {
    depth: state.depth, wall: state.wall, baseT: state.baseT,
    faceT: state.faceT, tolerance: state.tolerance
  };
}

function clearGroup() {
  for (const key of Object.keys(partMeshes)) {
    signGroup.remove(partMeshes[key]);
    delete partMeshes[key];
  }
}

function addPartMesh(key, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = PART_LABEL[key] || key;
  partMeshes[key] = mesh;
  signGroup.add(mesh);
}

function rebuild() {
  clearGroup();
  state.design = null;
  state.nesting = null;

  if (state.source.kind === 'mesh' && state.importedGeos) {
    const mat = new THREE.MeshStandardMaterial({ color: state.colors.shell, roughness: 0.55, metalness: 0.05 });
    state.importedGeos.forEach((g, i) => addPartMesh('imported' + i, g, mat));
    frameCamera();
    updateBom(null);
    return;
  }

  let shapes = null;
  if (state.source.kind === 'shapes' && state.shapes) {
    shapes = state.shapes;
  } else {
    const adapter = fontAdapters.get(els.fontSelect.value) || fontAdapters.get('default');
    if (!adapter || !state.text.trim()) { updateBom(null); return; }
    shapes = layoutText(state.text, state.height, state.spacing, adapter.charShapes, adapter.advanceOf).shapes;
  }
  if (!shapes || !shapes.length) { updateBom(null); return; }

  const design = buildParts(shapes, currentParams());
  state.design = design;

  const mats = {
    shell: new THREE.MeshStandardMaterial({ color: state.colors.shell, roughness: 0.5, metalness: 0.05 }),
    base: new THREE.MeshStandardMaterial({ color: state.colors.base, roughness: 0.7, metalness: 0.05 }),
    face: new THREE.MeshStandardMaterial({
      color: state.colors.face, roughness: 0.35, metalness: 0.0,
      emissive: new THREE.Color(state.ledColor), emissiveIntensity: state.ledIntensity * 0.55,
      transparent: true, opacity: 0.96
    })
  };
  for (const p of PARTS) {
    if (design.geometries[p]) addPartMesh(p, design.geometries[p], mats[p]);
  }
  applyVisibility();
  applyExplode();
  // LED light sits just in front of the sign centre.
  const c = new THREE.Vector3(); design.bounds.getCenter(c);
  ledLight.position.set(c.x, c.y, c.z + 60);
  ledLight.color.set(state.ledColor);
  ledLight.intensity = state.ledIntensity * 1.6;

  updateNesting();
  updateBom(estimateBom(design, currentParams()));
  // Refit only when the layout itself changed (text / font / size /
  // import) — never yank the camera for a fabrication slider tweak.
  if (refitOnRebuild) { refitOnRebuild = false; frameCamera(); }
}

function applyVisibility() {
  for (const p of PARTS) {
    if (partMeshes[p]) partMeshes[p].visible = state.visible[p] && targetShowsPart(p);
  }
}
function targetShowsPart(p) {
  if (state.target === 'laser') return p !== 'shell'; // sheet goods: base + face outlines
  return true;
}
function applyExplode() {
  const e = parseFloat(els.explodeRange.value) * state.depth * 0.9;
  for (const p of PARTS) {
    if (partMeshes[p]) partMeshes[p].position.z = PART_EXPLODE[p] * e;
  }
}

function updateBom(bom) {
  state.lastBom = bom;
  const laser = state.target === 'laser';
  els.bomLabelFilament.textContent = laser ? 'Sheets needed:' : 'Filament:';
  els.bomLabelLed.textContent = laser ? 'Sheet size:' : 'LED strip:';
  els.bomLabelPsu.textContent = laser ? 'Cut length:' : '12V PSU:';
  if (!bom) {
    els.bomFilament.textContent = els.bomLed.textContent = els.bomPsu.textContent = els.bomSize.textContent = '–';
    return;
  }
  els.bomSize.textContent = `${bom.widthMm.toFixed(0)} × ${bom.heightMm.toFixed(0)} × ${bom.depthMm.toFixed(0)} mm`;
  if (laser && state.design) {
    // Sheet-goods BOM: sheets consumed, sheet size, total cut length.
    let cutMm = 0;
    for (const c of state.design.contours) {
      cutMm += contourLength(c.outer);
      for (const h of c.holes) cutMm += contourLength(h);
    }
    els.bomFilament.textContent = `${state.nesting ? state.nesting.sheets : 1}`;
    els.bomLed.textContent = `${state.sheet.w} × ${state.sheet.h} mm`;
    els.bomPsu.textContent = `${(cutMm / 1000).toFixed(2)} m`;
    return;
  }
  els.bomFilament.textContent = `${bom.filamentG.toFixed(0)} g`;
  els.bomLed.textContent = `${bom.ledM.toFixed(2)} m`;
  els.bomPsu.textContent = `${bom.psuW} W`;
}

/* ------------------------------------------------------------------ */
/* Nesting preview (Laser / CNC and Hybrid)                            */
/* ------------------------------------------------------------------ */

function nestedContourList() {
  if (!state.design) return { list: [], sheets: 0, w: state.sheet.w, h: state.sheet.h };
  const flat = [];
  for (const c of state.design.contours) flat.push({ outer: c.outer, holes: c.holes });
  const nesting = nestContours(flat, state.sheet.w, state.sheet.h, state.sheet.gap);
  state.nesting = nesting;
  const byIdx = new Map(nesting.items.map(it => [it.idx, it]));
  const list = [];
  flat.forEach((c, idx) => {
    const it = byIdx.get(idx);
    if (!it) return;
    list.push({ pts: c.outer, dx: it.dx, dy: it.dy - 0, layer: 'FACE', overflow: !!it.overflow, colorHex: state.colors.face });
    // SVG/DXF space below uses y-up sheet coords; holes ride along.
    for (const h of c.holes) list.push({ pts: h, dx: it.dx, dy: it.dy, layer: 'FACE', overflow: !!it.overflow, colorHex: state.colors.face });
  });
  return { list, sheets: nesting.sheets, overflowCount: nesting.overflowCount || 0, w: state.sheet.w, h: state.sheet.h };
}

function updateNesting() {
  const show = state.target !== 'printer';
  // The nesting preview is a core Laser/Hybrid feature, not an expert
  // extra: the sheet card follows the target, not the Expert toggle.
  els.sheetCard.hidden = !show;
  if (!show || !state.design) { els.nestingPreview.innerHTML = ''; els.nestingInfo.textContent = ''; return; }
  const { list, sheets, overflowCount, w, h } = nestedContourList();
  const paths = list.map(({ pts, dx, dy, overflow }) =>
    `<polygon points="${pts.map(p => `${(p.x + dx).toFixed(1)},${(h - (p.y + dy)).toFixed(1)}`).join(' ')}" fill="${overflow ? 'rgba(220,53,69,.25)' : 'rgba(47,111,237,.18)'}" stroke="${overflow ? '#dc3545' : '#2f6fed'}" stroke-width="1"/>`
  ).join('');
  els.nestingPreview.innerHTML =
    `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Sheet nesting layout"><rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff" stroke="#999"/>${paths}</svg>`;
  els.nestingInfo.textContent = `${list.length} outlines nested on ${sheets} sheet${sheets > 1 ? 's' : ''} (${w} × ${h} mm). DXF/SVG exports use this layout.` +
    (overflowCount ? ` Warning: ${overflowCount} outline${overflowCount > 1 ? 's are' : ' is'} larger than the sheet (shown in red) and will not fit — increase the sheet size or reduce the letter height.` : '');
}

/* ------------------------------------------------------------------ */
/* Exports                                                             */
/* ------------------------------------------------------------------ */

function exportParts() {
  if (!state.design) return null;
  return PARTS.filter(p => state.design.geometries[p]).map(p => ({
    id: p, name: PART_LABEL[p], geometry: state.design.geometries[p], colorHex: state.colors[p]
  }));
}

function cutContours() {
  // Nested face outlines for laser/hybrid; plain outlines for printer target.
  if (state.target === 'printer' || !state.design) {
    if (!state.design) return { list: [], w: 0, h: 0 };
    const list = [];
    let maxX = 0, maxY = 0;
    for (const c of state.design.contours) {
      list.push({ pts: c.outer, layer: 'FACE', colorHex: state.colors.face });
      for (const h of c.holes) list.push({ pts: h, layer: 'FACE', colorHex: state.colors.face });
      for (const p of c.outer) { maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
    }
    return { list, w: maxX, h: maxY };
  }
  const { list, w, h } = nestedContourList();
  return { list, w, h };
}

const FORMAT_NOTES = {
  stl: '⚠ STL stores geometry only — it cannot save part colours or part names. Use .3MF if you want the shell / base / diffuser colours preserved.',
  dxf: 'ℹ DXF is a 2D format: it carries the flat outlines only, with no Z-depth and no materials. Channel depth is set on the machine / by the printed shell.',
  svg: 'ℹ SVG is a 2D format: it carries the flat outlines only, with no Z-depth and no materials.',
  step: 'ℹ STEP export is faceted (one planar face per triangle) and experimental. For fabrication, prefer .3MF or .STL.'
};

function updateFormatWarning() {
  const note = FORMAT_NOTES[els.exportFormat.value];
  els.formatWarning.hidden = !note;
  els.formatWarning.textContent = note || '';
}

async function doExport() {
  const format = els.exportFormat.value;
  const name = state.text.trim() || 'sign';
  try {
    if (state.source.kind === 'mesh') {
      if (!state.importedGeos) { toast('Nothing to export yet.'); return; }
      if (format === 'stl') {
        download(buildStlBlob(state.importedGeos[0]), `${slug(name)}-imported.stl`);
      } else if (format === '3mf') {
        const parts = state.importedGeos.map((g, i) => ({ id: 'm' + i, name: 'Imported_' + (i + 1), geometry: g, colorHex: state.colors.shell }));
        download(await build3mf(parts, name), `${slug(name)}.3mf`);
      } else {
        toast('Imported meshes can be re-exported as .STL or .3MF only.');
      }
      return;
    }

    const parts = exportParts();
    if (!parts) { toast('Design is empty — type some text or import artwork first.'); return; }

    if (format === '3mf') {
      download(await build3mf(parts, name), `${slug(name)}.3mf`);
    } else if (format === 'stl') {
      const visible = parts.filter(p => state.visible[p.id] && targetShowsPart(p.id));
      const use = visible.length ? visible : parts;
      for (const p of use) download(buildStlBlob(p.geometry), `${slug(name)}-${p.name}.stl`);
      toast('STL exported (geometry only — colours are not stored in STL).');
    } else if (format === 'dxf') {
      const { list } = cutContours();
      download(new Blob([buildDxf(list)], { type: 'application/dxf' }), `${slug(name)}-cut.dxf`);
    } else if (format === 'svg') {
      const { list, w, h } = cutContours();
      download(new Blob([buildSvg(list, w, h)], { type: 'image/svg+xml' }), `${slug(name)}-cut.svg`);
    } else if (format === 'step') {
      download(new Blob([buildStep(parts, name)], { type: 'model/step' }), `${slug(name)}.step`);
    } else if (format === 'zip') {
      const { list, w, h } = cutContours();
      const blob = await buildPackage({
        parts, name,
        contoursNested: list, svgW: w, svgH: h,
        bom: estimateBom(state.design, currentParams()),
        dxfText: buildDxf(list), svgText: buildSvg(list, w, h)
      });
      download(blob, `${slug(name)}-fabrication.zip`);
    }
    toast(`Exported ${format.toUpperCase()} package for “${name}”.`);
  } catch (err) {
    console.error(err);
    toast('Export failed: ' + err.message);
  }
}

/* ------------------------------------------------------------------ */
/* File import                                                         */
/* ------------------------------------------------------------------ */

function normalizeShapesToHeight(shapes, targetH) {
  const box = new THREE.Box3();
  for (const s of shapes) {
    const pts = s.extractPoints(6);
    for (const p of [...pts.shape, ...pts.holes.flat()]) box.expandByPoint(new THREE.Vector3(p.x, p.y, 0));
  }
  const size = new THREE.Vector3(); box.getSize(size);
  if (!size.y) return shapes;
  const k = targetH / size.y;
  const cx = (box.min.x + box.max.x) / 2, cy = (box.min.y + box.max.y) / 2;
  return shapes.map(s => {
    const pts = s.extractPoints(6);
    const map = p => new THREE.Vector2((p.x - cx) * k, (p.y - cy) * k);
    const out = new THREE.Shape(pts.shape.map(map));
    for (const h of pts.holes) out.holes.push(new THREE.Path(h.map(map)));
    return out;
  });
}

async function handleFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  try {
    if (['ttf', 'otf', 'woff'].includes(ext)) {
      addUploadedFont(file.name, await file.arrayBuffer());
      return;
    }
    if (ext === 'svg') {
      const shapes = importSvg(await file.text(), els.svgImportHost);
      state.source = { kind: 'shapes' };
      state.shapes = normalizeShapesToHeight(shapes, state.height);
      els.sourceLabel.textContent = `Source: ${file.name} (SVG artwork)`;
    } else if (ext === 'dxf') {
      const shapes = importDxf(await file.text());
      state.source = { kind: 'shapes' };
      state.shapes = normalizeShapesToHeight(shapes, state.height);
      els.sourceLabel.textContent = `Source: ${file.name} (DXF artwork)`;
    } else if (ext === 'stl') {
      state.source = { kind: 'mesh' };
      state.importedGeos = [importStl(await file.arrayBuffer())];
      els.sourceLabel.textContent = `Source: ${file.name} (STL mesh)`;
    } else if (ext === '3mf') {
      state.source = { kind: 'mesh' };
      state.importedGeos = await import3mf(await file.arrayBuffer());
      els.sourceLabel.textContent = `Source: ${file.name} (3MF mesh)`;
    } else if (ext === 'step' || ext === 'stp') {
      toast('Loading STEP kernel (first time needs network)…', 5000);
      state.source = { kind: 'mesh' };
      state.importedGeos = await importStep(await file.arrayBuffer());
      els.sourceLabel.textContent = `Source: ${file.name} (STEP mesh)`;
    } else {
      toast('Unsupported file type: .' + ext);
      return;
    }
    refitOnRebuild = true;
    rebuild();
  } catch (err) {
    console.error(err);
    toast('Import failed: ' + err.message);
  }
}

/* ------------------------------------------------------------------ */
/* UI wiring                                                           */
/* ------------------------------------------------------------------ */

let rebuildTimer = null;
let refitOnRebuild = true; // the initial build frames the camera
function scheduleRebuild(refit = false) {
  if (refit) refitOnRebuild = true;
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(rebuild, 120);
}

els.textInput.addEventListener('input', () => {
  state.text = els.textInput.value;
  if (state.source.kind !== 'text') {
    state.source = { kind: 'text' };
    els.sourceLabel.textContent = 'Source: typed text';
  }
  scheduleRebuild(true);
});
els.heightRange.addEventListener('input', () => {
  state.height = +els.heightRange.value;
  els.heightOut.textContent = `${state.height} mm`;
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', +b.dataset.height === state.height));
  if (state.source.kind === 'shapes' && state.shapes) {
    state.shapes = normalizeShapesToHeight(state.shapes, state.height);
  }
  scheduleRebuild(true);
});
document.querySelectorAll('.preset-btn').forEach(btn => btn.addEventListener('click', () => {
  els.heightRange.value = btn.dataset.height;
  els.heightRange.dispatchEvent(new Event('input'));
}));
els.depthRange.addEventListener('input', () => {
  state.depth = +els.depthRange.value;
  els.depthOut.textContent = `${state.depth} mm`;
  applyExplode();
  scheduleRebuild();
});
const libFontLoading = new Set();
async function ensureLibFont(value) {
  if (!value.startsWith('lib:') || fontAdapters.has(value) || libFontLoading.has(value)) return;
  libFontLoading.add(value);
  try {
    const res = await fetch('fonts/' + value.slice(4));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const font = window.opentype.parse(await res.arrayBuffer());
    fontAdapters.set(value, opentypeAdapter(font));
    fontReady = true;
  } catch (err) {
    console.error(err);
    toast('Could not load that bundled font.');
  } finally {
    libFontLoading.delete(value);
  }
}
els.fontSelect.addEventListener('change', async () => {
  await ensureLibFont(els.fontSelect.value);
  scheduleRebuild(true);
});

const bindExpert = (range, out, fmt, apply) => {
  els[range].addEventListener('input', () => {
    const v = parseFloat(els[range].value);
    els[out].textContent = fmt(v);
    apply(v);
    scheduleRebuild();
  });
};
bindExpert('wallRange', 'wallOut', v => `${v.toFixed(1)} mm`, v => state.wall = v);
bindExpert('baseRange', 'baseOut', v => `${v} mm`, v => state.baseT = v);
bindExpert('faceRange', 'faceOut', v => `${v} mm`, v => state.faceT = v);
bindExpert('tolRange', 'tolOut', v => `${v.toFixed(2)} mm`, v => state.tolerance = v);
bindExpert('spacingRange', 'spacingOut', v => `${v} mm`, v => state.spacing = v);

els.colorShell.addEventListener('input', () => { state.colors.shell = els.colorShell.value; scheduleRebuild(); });
els.colorBase.addEventListener('input', () => { state.colors.base = els.colorBase.value; scheduleRebuild(); });
els.colorFace.addEventListener('input', () => { state.colors.face = els.colorFace.value; scheduleRebuild(); });
els.gridToggle.addEventListener('change', () => grid.visible = els.gridToggle.checked);
els.axesToggle.addEventListener('change', () => axes.visible = els.axesToggle.checked);

els.expertToggle.addEventListener('change', () => {
  state.expert = els.expertToggle.checked;
  document.querySelectorAll('.expert-only').forEach(el => {
    if (el.id === 'sheetCard') return; // handled by updateNesting
    el.hidden = !state.expert;
  });
  updateNesting();
});
els.themeSelect.addEventListener('change', () => {
  document.documentElement.dataset.theme = els.themeSelect.value;
  applyViewportBg(THEME_BG[els.themeSelect.value] || THEME_BG.dark);
});
document.querySelectorAll('.target-btn').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.target-btn').forEach(b => b.classList.toggle('active', b === btn));
  state.target = btn.dataset.target;
  // Laser work is 2D: default the export to DXF (SVG stays one click
  // away). Hybrid keeps the printer behaviour and format choice.
  if (state.target === 'laser') els.exportFormat.value = 'dxf';
  updateFormatWarning();
  applyVisibility();
  updateNesting();
  updateBom(state.lastBom);
}));

document.querySelectorAll('#partChecks input').forEach(cb => cb.addEventListener('change', () => {
  state.visible[cb.dataset.part] = cb.checked;
  applyVisibility();
}));
els.explodeRange.addEventListener('input', applyExplode);
els.ledColor.addEventListener('input', () => { state.ledColor = els.ledColor.value; scheduleRebuild(); });
els.ledRange.addEventListener('input', () => {
  state.ledIntensity = parseFloat(els.ledRange.value);
  els.ledOut.textContent = `${Math.round(state.ledIntensity * 100)}%`;
  scheduleRebuild();
});

for (const id of ['sheetW', 'sheetH', 'sheetGap']) {
  els[id].addEventListener('input', () => {
    state.sheet = { w: +els.sheetW.value || 600, h: +els.sheetH.value || 400, gap: +els.sheetGap.value || 0 };
    updateNesting();
    updateBom(state.lastBom);
  });
}

document.querySelectorAll('.swatch').forEach(sw => sw.addEventListener('click', () => {
  applyViewportBg(sw.dataset.bg);
}));
els.bgCustom.addEventListener('input', () => applyViewportBg(els.bgCustom.value));

/* ------------------------------------------------------------------ */
/* Colour popover — one shared editor for every colour control.        */
/* The native colour popup anchors to its input and renders mostly     */
/* off-screen for controls in the left panel, so the real <input       */
/* type="color"> elements stay hidden (.color-proxy) as value/event    */
/* holders, trigger buttons show the current colour, and this popover  */
/* (HSL sliders + hex + presets) edits them. It is positioned with     */
/* anchor + clamp logic so it always opens fully inside the viewport.  */
/* ------------------------------------------------------------------ */

function hexToHsl(hex) {
  const n = parseInt(String(hex || '#000000').slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(l * 100)];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
}
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = x => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}
function syncColorTrigger(input) {
  const btn = document.querySelector(`.color-trigger[data-color-input="${input.id}"]`);
  if (!btn) return;
  btn.querySelector('.color-chip').style.background = input.value;
  btn.querySelector('.color-hex').textContent = input.value;
}
function syncAllColorTriggers() {
  for (const id of ['bgCustom', 'colorShell', 'colorBase', 'colorFace', 'ledColor']) syncColorTrigger(els[id]);
}

const popState = { input: null, trigger: null };
function setPopFromHex(hex) {
  const [h, s, l] = hexToHsl(hex);
  els.popH.value = h; els.popS.value = s; els.popL.value = l;
  els.popHOut.textContent = `${h}°`; els.popSOut.textContent = `${s}%`; els.popLOut.textContent = `${l}%`;
  els.colorPopHex.value = hex;
  els.popPreview.style.background = hex;
}
function popApply(hex) {
  if (!popState.input) return;
  els.popPreview.style.background = hex;
  els.colorPopHex.value = hex;
  popState.input.value = hex;
  popState.input.dispatchEvent(new Event('input', { bubbles: true }));
  syncColorTrigger(popState.input);
}
function openColorPop(trigger) {
  const input = els[trigger.dataset.colorInput];
  if (!input) return;
  popState.input = input; popState.trigger = trigger;
  els.colorPopTitle.textContent = trigger.dataset.colorTitle || 'Colour';
  setPopFromHex(input.value);
  els.colorPop.hidden = false;
  // Anchor under the trigger, then clamp so the whole popover — on
  // desktop and mobile widths alike — stays inside the viewport.
  const pw = els.colorPop.offsetWidth, ph = els.colorPop.offsetHeight;
  const r = trigger.getBoundingClientRect();
  let left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8));
  let top = r.bottom + 6;
  if (top + ph > window.innerHeight - 8) top = r.top - ph - 6;
  top = Math.max(8, Math.min(top, window.innerHeight - ph - 8));
  els.colorPop.style.left = `${left}px`;
  els.colorPop.style.top = `${top}px`;
}
function closeColorPop() {
  els.colorPop.hidden = true;
  popState.input = null; popState.trigger = null;
}
document.querySelectorAll('.color-trigger').forEach(btn => btn.addEventListener('click', e => {
  e.preventDefault();
  if (popState.trigger === btn && !els.colorPop.hidden) closeColorPop();
  else openColorPop(btn);
}));
for (const id of ['popH', 'popS', 'popL']) {
  els[id].addEventListener('input', () => {
    els.popHOut.textContent = `${els.popH.value}°`;
    els.popSOut.textContent = `${els.popS.value}%`;
    els.popLOut.textContent = `${els.popL.value}%`;
    popApply(hslToHex(+els.popH.value, +els.popS.value, +els.popL.value));
  });
}
els.colorPopHex.addEventListener('input', () => {
  const v = els.colorPopHex.value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) { setPopFromHex(v); popApply(v); }
});
document.querySelectorAll('.pop-swatch').forEach(sw => sw.addEventListener('click', () => {
  setPopFromHex(sw.dataset.hex);
  popApply(sw.dataset.hex);
}));
els.colorPopClose.addEventListener('click', closeColorPop);
document.addEventListener('pointerdown', e => {
  if (els.colorPop.hidden) return;
  if (els.colorPop.contains(e.target) || (popState.trigger && popState.trigger.contains(e.target))) return;
  closeColorPop();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeColorPop(); });

els.exportFormat.addEventListener('change', updateFormatWarning);
els.exportBtn.addEventListener('click', doExport);
document.querySelectorAll('[data-part-export]').forEach(btn => btn.addEventListener('click', () => {
  if (!state.design) { toast('Nothing to export yet.'); return; }
  const name = state.text.trim() || 'sign';
  const kind = btn.dataset.partExport;
  if (kind.endsWith('-dxf') || kind.endsWith('-svg')) {
    const part = kind.split('-')[0];
    const list = [];
    for (const c of state.design.contours) {
      // Face/back outlines only; both share the same outline in v1.
      list.push({ pts: c.outer, layer: part.toUpperCase(), colorHex: state.colors[part] || state.colors.face });
      for (const h of c.holes) list.push({ pts: h, layer: part.toUpperCase(), colorHex: state.colors[part] || state.colors.face });
    }
    let maxX = 0, maxY = 0;
    for (const c of list) for (const p of c.pts) { maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
    if (kind.endsWith('-dxf')) download(new Blob([buildDxf(list)], { type: 'application/dxf' }), `${slug(name)}-${part}.dxf`);
    else download(new Blob([buildSvg(list, maxX, maxY)], { type: 'image/svg+xml' }), `${slug(name)}-${part}.svg`);
  } else {
    const geo = state.design.geometries[kind];
    if (geo) download(buildStlBlob(geo), `${slug(name)}-${PART_LABEL[kind]}.stl`);
  }
}));

/* Dropzone */
els.dropzone.addEventListener('click', () => els.fileInput.click());
els.dropzone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') els.fileInput.click(); });
els.fileInput.addEventListener('change', () => {
  if (els.fileInput.files[0]) handleFile(els.fileInput.files[0]);
  els.fileInput.value = '';
});
for (const evt of ['dragover', 'dragenter']) {
  els.dropzone.addEventListener(evt, e => { e.preventDefault(); els.dropzone.classList.add('drag'); });
}
for (const evt of ['dragleave', 'drop']) {
  els.dropzone.addEventListener(evt, e => { e.preventDefault(); els.dropzone.classList.remove('drag'); });
}
els.dropzone.addEventListener('drop', e => {
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) handleFile(f);
});

/* Install prompt */
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstall = e;
  els.installBtn.hidden = false;
});
els.installBtn.addEventListener('click', async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  els.installBtn.hidden = true;
});

/* Service worker */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW registration failed', err));
  });
}

/* Boot */
resize();
updateFormatWarning();
syncAllColorTriggers();
loadDefaultFont();
animate();
