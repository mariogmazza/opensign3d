// OpenSign3D — main application: studio UI, three.js viewport, state.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import {
  PARTS, layoutTextLetters, opentypeAdapter, typefaceAdapter,
  buildParts, estimateBom, nestContours, contourLength, mergeGeometryList, connectorPlan, connectorBarGeometry
} from './geometry.js';
import {
  download, slug, importSvg, importDxf, importStl, import3mf, importStep, importObj, importPly, importRaster, validateMesh,
  build3mf, buildStlBlob, buildDxf, buildSvg, buildStep, buildPackage, buildColourStlZip
} from './io.js';

import { PROJECT_KEY, readProject, captureProject, createHistory } from './project.js';
import { LIGHTING, readLighting, strokeWidth, suggestColors } from './lighting.js';

import { clamp, dragEdit, transformPoint } from './workplane.js';
import { applyLetterPlacement, letterPlacementFlags } from './letter-placement.js';
import { mountLetterPlacementUI } from './letter-placement-ui.js';

import { createObjectEditor } from './object-editor.js';

import { BUNDLED, OFFLINE_CATALOG, getCatalog, fontMatches, upstreamURL, fetchFont, listCustom, getCustom, storeCustom, deleteCustom, MAX_FONT_BYTES } from './font-library.js';

import { createGuide } from './guide-ui.js';
import { assess } from './guide-checks.js';

import {DEFAULT_TEXT_LAYOUT,readTextLayout,validText,letterColor} from './text-layout.js';

import {TEMPLATES,templateProject} from './templates.js';
import {readDeepLink} from './deep-link.js';
import {DIMENSION_KEYS,DIMENSION_RANGES,letterParams,sliceSlabPart} from './letter-dimensions.js';
import {mountLetterMenu,isNarrow,faceMode,withFaceMode,letterMode,letterFaces,anyChanged} from './letter-menu.js';

const DEFAULT_FONT_URL = 'https://unpkg.com/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json';
const PART_LABEL = { shell: 'Channel_Shell', base: 'Back_Base', face: 'Diffuser_Face' };
const PART_EXPLODE = { base: -1, shell: 0, face: 1 };

let guideController=null,guideBuildFailed=false;
let letterPanelFolded=false,letterMenuReady=false; // letter pop-up (see mountLetterMenu below)
const state = {
  objects: [],
  textLayout:{...DEFAULT_TEXT_LAYOUT},
  workplane:{axis:'z',offset:0},
  target: 'printer',
  expert: false,
  text: 'OPEN',
  height: 150,
  depth: 60,
  targetWidth: null,   // overall sign width override (mm); null = natural
  naturalWidth: null,  // measured outline width at 100% for the current design
  widthScale: 1,
  wall: 2.4,
  baseT: 3,
  faceT: 3,
  tolerance: 0.3,
  spacing: 0,
  colors: { shell: '#2f6fed', base: '#39424f', face: '#f5f7fa' },
  ledColor: '#ffd9a0',
  ledIntensity: 0.7,
  lighting: 'front',        // where the LEDs go: front | halo | sides | all | neon | none
  haloGap: 20,              // halo: gap to the wall, set by the spacer pegs (mm)
  neonWidth: 6,             // neon: strip width; the groove is 0.4 mm wider
  joinPieces: false,        // thin bars on the back that join loose pieces into one
  sheet: { w: 600, h: 400, gap: 6 },
  source: { kind: 'text' }, // text | shapes | mesh
  shapes: null,             // outline shapes for shapes-source
  importedGeos: null,       // geometries for mesh-source
  design: null,             // buildParts result (aggregated, with .letters)
  nesting: null,
  visible: { shell: true, base: true, face: true },
  letterLabels: [],         // display label per letter index
  letterEdits: [],          // per letter: { scale %, dx, dy, solid }
  letterVis: [],            // per letter: { shell, base, face }: true (show), 'glass' (see-through) or false (hide) — view only
  selectedLetter: -1,
  ledVisible: true,
  meshVis: [],              // per imported-mesh visibility (mesh source)
  cut: 0,                   // cutaway amount 0..1 (0 = off) — view only
  ghost: false,             // ghost shell — view only
  xray: false,              // see-through view of the whole sign — view only
  signMats: [],             // sign materials (for clipping / ghost)
  faceMat: null,
  slice: { layerH: 0.2, layer: 1 }
};

const $ = id => document.getElementById(id);
const els = {};
['textInput', 'heightRange', 'heightNum', 'heightOut', 'depthRange', 'depthNum', 'depthOut',
 'widthRange', 'widthNum', 'widthOut', 'widthReset', 'targetBanner', 'targetCard', 'exportCard',
 'helpBtn', 'helpOverlay', 'helpClose', 'helpStart', 'epOutline', 'epParts', 'epNote', 'epDims',
 'fontSelect', 'dropzone', 'fileInput',
 'sourceLabel', 'expertToggle', 'themeSelect', 'installBtn', 'wallRange', 'wallOut', 'baseRange', 'baseOut',
 'faceRange', 'faceOut', 'tolRange', 'tolOut', 'spacingRange', 'spacingOut', 'colorShell', 'colorBase',
 'colorFace', 'gridToggle', 'axesToggle', 'explodeRange', 'ledColor', 'ledRange', 'ledOut', 'sheetCard',
 'sheetW', 'sheetH', 'sheetGap', 'nestingPreview', 'nestingInfo', 'exportFormat', 'formatWarning',
 'exportBtn', 'bomFilament', 'bomLed', 'bomPsu', 'bomSize', 'viewport', 'toast', 'svgImportHost', 'bgCustom',
 'bomLabelFilament', 'bomLabelLed', 'bomLabelPsu', 'bomLabelSize',
 'colorPop', 'colorPopTitle', 'colorPopHex', 'colorPopClose', 'popPreview', 'popH', 'popS', 'popL',
 'popHOut', 'popSOut', 'popLOut',
 'layersList', 'letterEditor', 'edTitle', 'edScaleRange', 'edScaleNum', 'edScaleOut',
 'edNudgeX', 'edNudgeY', 'edHollowBtn', 'edSolidBtn', 'resetEditsBtn', 'edModeHint',
 'cutRange', 'cutOut', 'ghostToggle',
 'sliceCard', 'sliceLayerH', 'sliceRange', 'sliceOut', 'sliceInfo', 'sliceCanvas',
 'lgShell', 'lgBase', 'lgFace'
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

// Conservative defaults: no MSAA, no forced discrete GPU and bounded framebuffer.
const renderer = new THREE.WebGLRenderer({ antialias:false, powerPreference:'low-power', preserveDrawingBuffer:false });
renderer.setPixelRatio(1);
let framePending=0, frameTimer=0, lastFrame=-Infinity, graphicsStopped=false;
const FRAME_INTERVAL=1000/30, MAX_FRAME_PIXELS=1500000;
function requestRender(){
  if(graphicsStopped||document.hidden||framePending||frameTimer)return;
  const delay=Math.max(0,FRAME_INTERVAL-(performance.now()-lastFrame));
  if(delay>1){frameTimer=setTimeout(()=>{frameTimer=0;requestRender();},delay);return;}
  framePending=requestAnimationFrame(renderFrame);
}
function stopFrames(){
  if(framePending)cancelAnimationFrame(framePending);
  if(frameTimer)clearTimeout(frameTimer);
  framePending=0;frameTimer=0;
}
function haltGraphics(reason){
  graphicsStopped=true;stopFrames();
  document.getElementById('graphicsWarning').textContent=reason+' Preview stopped. Save your project if possible; close this tab rather than repeatedly restarting the preview.';
  document.getElementById('graphicsWarning').hidden=false;
}
renderer.domElement.addEventListener('webglcontextlost',e=>{
  e.preventDefault();haltGraphics('The browser lost its graphics context.');
});
renderer.domElement.addEventListener('webglcontextrestored',()=>{ /* Deliberately do not restart automatically. */ });
els.viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b0f17');
const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 20000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = false;
controls.addEventListener('change',requestRender);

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
let wallZ=0;
function updateConstructionGrid(plane=state.workplane){
  const p=state.target==='laser'?{axis:'z',offset:0}:plane;
  grid.position.set(0,0,0);grid.rotation.set(0,0,0);
  if(p.axis==='z'){grid.rotation.x=Math.PI/2;grid.position.z=p.offset+(state.target!=='laser'&&!p.offset?wallZ:0);}
  else if(p.axis==='x'){grid.rotation.z=Math.PI/2;grid.position.x=p.offset;}
  else grid.position.y=p.offset;
  requestRender();
}
/* In the simple layout the grid stands for the wall the sign hangs on: it
   sits behind the deepest part (the halo spacers reach back to the wall)
   and is drawn faintly, so it reads as a backdrop, not a wall of lines. */
function softGrid(){
  const soft=document.body.classList.contains('simple-ui');
  const mats=Array.isArray(grid.material)?grid.material:[grid.material];
  for(const m of mats){m.transparent=soft;m.opacity=soft?.38:1;m.depthWrite=!soft;m.needsUpdate=true;}
}
function placeGridAtWall(design){
  const z=document.body.classList.contains('simple-ui')&&design?.bounds?Math.min(0,design.bounds.min.z)-0.3:0;
  if(z!==wallZ){wallZ=z;updateConstructionGrid();}
  softGrid();
}
function setGridTheme(name) {
  const vis = grid.visible;
  scene.remove(grid);
  grid.geometry.dispose(); grid.material.dispose();
  grid = makeGrid(GRID_THEMES[name] || GRID_THEMES.dark);
  grid.visible = vis;
  scene.add(grid);updateConstructionGrid();softGrid();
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
// Preview-only light effects (the halo on the wall, the neon strip in an
// open channel). Kept out of signGroup so exports, framing and picking
// never see them.
const glowGroup = new THREE.Group();
scene.add(glowGroup);
const glowsLit = () => LIGHTING[readLighting(state.lighting)].glow;
const partMeshes = {};
/* Flat sheet-layout view shown in the viewport for the Laser / CNC
   target: a sheet plate with the nested outlines lying on it. */
const sheetGroup = new THREE.Group();
sheetGroup.visible = false;
scene.add(sheetGroup);

/* Theme-appropriate default viewport backgrounds. Switching the UI
   theme also re-skins the 3D view (a light theme with a near-black
   viewport reads as "theme does not work"), and the grid colours
   follow the background luminance so lines stay visible. */
const THEME_BG = { dark: '#1d2128', light: '#dfe5ec', blueprint: '#0a2a5e' };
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
  if(graphicsStopped)return;
  const w=els.viewport.clientWidth,h=els.viewport.clientHeight;
  if(w<1||h<1)return;
  const ratio=Math.min(1,Math.sqrt(MAX_FRAME_PIXELS/(w*h)),2048/w,2048/h);
  const bw=Math.max(1,Math.floor(w*ratio)),bh=Math.max(1,Math.floor(h*ratio));
  if(renderer.domElement.width!==bw||renderer.domElement.height!==bh)renderer.setSize(bw,bh,false);
  camera.aspect=w/h;if(camera.view)applyViewShift();camera.updateProjectionMatrix();requestRender();
}
window.addEventListener('resize', resize);

function focusObject() {
  return (state.target === 'laser' && sheetGroup.children.length) ? sheetGroup : signGroup;
}

/* Parts of the 3D view can be covered by floating controls (the fit chip,
   the view buttons, the size labels). The simple shell reports how much of
   each edge is covered, so Fit frames the sign in the part you can see and
   shifts the picture to the middle of that part. */
function viewInsets(){
  const w=els.viewport.clientWidth,h=els.viewport.clientHeight;
  const i=(typeof window.__os3dSafeInsets==='function'&&window.__os3dSafeInsets())||null;
  if(!i||!w||!h)return{top:0,right:0,bottom:0,left:0,w,h};
  const c=(v,max)=>Math.max(0,Math.min(max,Number(v)||0));
  return{top:c(i.top,h*.4),bottom:c(i.bottom,h*.4),left:c(i.left,w*.4),right:c(i.right,w*.4),w,h};
}
function applyViewShift(){
  const v=viewInsets();
  if(!v.w||!v.h||(!v.top&&!v.bottom&&!v.left&&!v.right)){if(camera.view)camera.clearViewOffset();return;}
  camera.setViewOffset(v.w,v.h,(v.right-v.left)/2,(v.bottom-v.top)/2,v.w,v.h);
}
/* Distance at which every corner of the box fits in the clear part of the
   view, looking along dir. A wide, flat sign then fills the width instead
   of being sized as if it were a ball. */
function fitBoxDistance(box,dir,margin){
  const v=viewInsets();
  const fw=v.w?(v.w-v.left-v.right)/v.w:1,fh=v.h?(v.h-v.top-v.bottom)/v.h:1;
  const tanV=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*fh;
  const tanH=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect*fw;
  applyViewShift();
  const z=dir.clone().normalize();
  const up=Math.abs(z.y)>0.98?new THREE.Vector3(0,0,-1):camera.up.clone();
  const x=new THREE.Vector3().crossVectors(up,z).normalize(),y=new THREE.Vector3().crossVectors(z,x);
  const c=box.getCenter(new THREE.Vector3());let d=0;
  for(let i=0;i<8;i++){
    const p=new THREE.Vector3(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).sub(c);
    const px=Math.abs(p.dot(x))*margin,py=Math.abs(p.dot(y))*margin,pz=p.dot(z);
    d=Math.max(d,pz+px/tanH,pz+py/tanV);
  }
  return Math.max(d,25);
}
function frameCamera(keepAngle=false) {
  if (!state.design && !state.importedGeos && !state.objects.length) return;
  const box = new THREE.Box3().setFromObject(focusObject());
  if (box.isEmpty()) return;
  const center = new THREE.Vector3(); box.getCenter(center);
  const size = new THREE.Vector3(); box.getSize(size);
  const r = Math.max(size.x, size.y, size.z, 50);
  const kept = keepAngle===true ? camera.position.clone().sub(controls.target) : null;
  controls.target.copy(center);
  const radius = Math.max(size.length() / 2, 25);
  const direction = kept && kept.lengthSq() > 1e-6 ? kept.normalize() : new THREE.Vector3(0.3, 0.16, 1.2).normalize();
  const distance = fitBoxDistance(box, direction, 1.08);
  camera.position.copy(center).addScaledVector(direction, distance);
  camera.near = Math.max(0.5, r / 100); camera.far = Math.max(r * 40, distance + radius * 2);
  camera.updateProjectionMatrix();requestRender();
}

const POVS = {
  iso: (c, r) => [c.x + r * 0.38, c.y + r * 0.22, c.z + r * 1.2],
  front: (c, r) => [c.x, c.y, c.z + r * 1.6],
  back: (c, r) => [c.x, c.y, c.z - r * 1.6],
  top: (c, r) => [c.x, c.y + r * 1.6, c.z + 0.01],
  side: (c, r) => [c.x + r * 1.6, c.y, c.z]
};
function setPov(name) {
  const box = new THREE.Box3().setFromObject(focusObject());
  if (box.isEmpty()) return;
  const c = new THREE.Vector3(); box.getCenter(c);
  const s = new THREE.Vector3(); box.getSize(s);
  const r = Math.max(s.x, s.y, s.z, 50);
  const [x,y,z]=POVS[name](c,r);
  const dir=new THREE.Vector3(x-c.x,y-c.y,z-c.z).normalize();
  const distance=fitBoxDistance(box,dir,1.08);
  camera.position.copy(c).addScaledVector(dir,distance);controls.target.copy(c);
  camera.far=Math.max(camera.far,distance+r*4);camera.updateProjectionMatrix();controls.update();camera.updateMatrixWorld();requestRender();
}
document.querySelectorAll('[data-pov]').forEach(btn => btn.addEventListener('click', () => setPov(btn.dataset.pov)));

function renderFrame(now){
  framePending=0;
  if(graphicsStopped||document.hidden)return;
  lastFrame=now;
  try{controls.update();renderer.render(scene,camera);positionHandles();positionLetterMenu();emitDimensions();}
  catch(err){console.error(err);haltGraphics('The 3D renderer encountered an error.');}
}
// Optional size labels: when #viewport has data-dims, each frame reports the screen
// position of the model's bounding box so the UI can draw W x H x D labels on it.
const dimBox=new THREE.Box3(), dimPoint=new THREE.Vector3();
function emitDimensions(){
  if(!els.viewport.hasAttribute('data-dims'))return;
  dimBox.setFromObject(focusObject());
  let detail=null;
  if(!dimBox.isEmpty()){
    const w=renderer.domElement.clientWidth,h=renderer.domElement.clientHeight,{min,max}=dimBox,pts=[];
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
      dimPoint.set(x,y,z).project(camera);pts.push([(dimPoint.x+1)/2*w,(1-dimPoint.y)/2*h,dimPoint.z]);
    }
    detail={pts,size:[max.x-min.x,max.y-min.y,max.z-min.z]};
  }
  els.viewport.dispatchEvent(new CustomEvent('os3d:dims',{detail}));
}
// Rendering is driven by changes, not a permanent animation loop.
for(const type of ['input','change','click','pointerup','keydown','wheel'])
  document.addEventListener(type,requestRender,{capture:true,passive:true});
document.addEventListener('pointermove',e=>{if(e.buttons||drag)requestRender();},{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopFrames();else requestRender();});
document.getElementById('pausePreview').addEventListener('click',()=>{
  if(graphicsStopped)return;
  haltGraphics('Preview paused manually.');
});

/* ------------------------------------------------------------------ */
/* Fonts                                                               */
/* ------------------------------------------------------------------ */

const fontAdapters = new Map();
const parsedFonts=new Map();
let activeFont='default',fontCatalog=null,customFonts=[],fontPage=0,fontRequest=0;
const FONT_PAGE_SIZE=200; // select value -> adapter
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

function cacheFont(value,font){
  parsedFonts.set(value,font);fontAdapters.set(value,opentypeAdapter(font));fontReady=true;
  // Keep only a few parsed fonts resident; all others load again on demand.
  while(parsedFonts.size>4){const key=[...parsedFonts.keys()].find(k=>k!==value&&k!==activeFont);if(!key)break;parsedFonts.delete(key);fontAdapters.delete(key);}
}
function validateFontText(font,text){
  if(!font)return;
  let total=0;
  for(const ch of text){
    if(ch===' '||ch==='\n')continue;
    const glyph=font.charToGlyph(ch);if(!glyph||glyph.index===0)continue;
    const path=glyph.getPath(0,0,48);
    const points=path.commands.reduce((n,c)=>n+(c.type==='C'?10:c.type==='Q'?8:1),0);
    total+=points;
    if(points>3000||total>12000||path.commands.filter(c=>c.type==='M').length>128)throw Error('The current text is too detailed for this font. Shorten it or select a simpler font.');
  }
}
function safeParseFont(bytes){
  if(!bytes.byteLength||bytes.byteLength>MAX_FONT_BYTES)throw Error('Font exceeds the 5 MB limit.');
  const font=window.opentype.parse(bytes);
  if(!Number.isFinite(font.unitsPerEm)||font.unitsPerEm<=0||!font.glyphs?.length)throw Error('Font has no supported outlines.');
  return font;
}
async function addUploadedFont(name,arrayBuffer){
  const request=++fontRequest;
  const font=safeParseFont(arrayBuffer);validateFontText(font,state.text);
  const row=await storeCustom(name,arrayBuffer);
  if(request!==fontRequest)return;
  cacheFont(row.id,font);
  customFonts=await listCustom();
  if(request!==fontRequest)return;
  activeFont=row.id;state.targetWidth=null;clearLetterEdits();
  renderFontOptions();updateFontPreview();
  refitOnRebuild=true;rebuild();
  toast('Font saved locally: '+row.name);
}
function allFontEntries(){return [...BUNDLED,...customFonts,...(fontCatalog?.entries||[])];}
function fontEntry(id){return BUNDLED.find(f=>f.id===id)||customFonts.find(f=>f.id===id)||fontCatalog?.byID.get(id);}
function renderFontOptions(){
  const q=$('fontSearch').value,category=$('fontCategory').value,all=allFontEntries();
  const filtered=all.filter(f=>fontMatches(f,q)&&(category==='all'||(category==='recommended'?(q.trim()||f.category!=='All other families'):f.category===category)));
  const pages=Math.max(1,Math.ceil(filtered.length/FONT_PAGE_SIZE));fontPage=Math.max(0,Math.min(fontPage,pages-1));
  const page=filtered.slice(fontPage*FONT_PAGE_SIZE,(fontPage+1)*FONT_PAGE_SIZE);
  if(!page.some(f=>f.id===activeFont)){const current=fontEntry(activeFont);if(current)page.unshift({...current,category:'Current font'});}
  const groups=new Map();els.fontSelect.replaceChildren();
  for(const f of page){
    if(!groups.has(f.category)){const g=document.createElement('optgroup');g.label=f.category;groups.set(f.category,g);els.fontSelect.append(g);}
    const option=document.createElement('option');option.value=f.id;option.textContent=f.name;groups.get(f.category).append(option);
  }
  els.fontSelect.value=activeFont;
  $('fontCount').textContent=filtered.length+' matches · page '+(fontPage+1)+' of '+pages+(fontCatalog?' · '+fontCatalog.entries.length+' online catalog styles':'');
  $('fontPrev').disabled=fontPage===0;$('fontNext').disabled=fontPage>=pages-1;
}
function updateFontPreview(){
  const f=fontEntry(activeFont),font=parsedFonts.get(activeFont),svg=$('fontPreview'),path=$('fontPreviewPath');
  const sample=(state.text.trim().split('\n').find(line=>line.trim())||'OPEN').slice(0,24);
  path.setAttribute('d','');$('fontPreviewFallback').hidden=true;
  try{
   if(!font)throw Error('No parsed font');
   const p=font.getPath(sample,0,0,48);
   if(p.commands.length>12000)throw Error('Preview too complex');
   const b=p.getBoundingBox();
   if(![b.x1,b.y1,b.x2,b.y2].every(Number.isFinite)||b.x2<=b.x1||b.y2<=b.y1)throw Error('Empty preview');
   const pad=8;svg.setAttribute('viewBox',[b.x1-pad,b.y1-pad,b.x2-b.x1+2*pad,b.y2-b.y1+2*pad].join(' '));
   path.setAttribute('d',p.toPathData(2));svg.removeAttribute('hidden');
  }catch{svg.setAttribute('hidden','');$('fontPreviewFallback').hidden=false;$('fontPreviewFallback').textContent=activeFont==='default'?'Helvetiker Bold — see 3D preview':'See 3D preview for '+(f?.name||'this font');}
  const license=$('fontLicense');license.hidden=!(f?.licensePath||f?.localLicense);
  if(f?.localLicense){license.href=f.localLicense;license.textContent=f.license+' · license and copyright';}
  else if(f?.licensePath){license.href=upstreamURL(fontCatalog.revision,f.licensePath);license.textContent=f.license+' · license and copyright';}
  $('fontInfo').textContent=activeFont.startsWith('custom:')?'Private local font. For another device, re-import the same original file.':f?.variable?'Default variable-font instance only; axes are not editable. Thin or connected letters may need thicker walls.':'Select a font to preview its actual outlines. Thick strokes work best for channel letters.';
  $('removeFont').hidden=!activeFont.startsWith('custom:');
}
async function initFontLibrary(){
  try{customFonts=await listCustom();}catch{customFonts=[];}
  renderFontOptions();
  try{fontCatalog=await getCatalog();renderFontOptions();}catch(e){$('fontInfo').textContent='Online catalog unavailable; bundled and saved fonts still work.';}
}
for(const id of ['fontSearch','fontCategory'])$(id).addEventListener(id==='fontSearch'?'input':'change',()=>{fontPage=0;renderFontOptions();});
$('fontPrev').addEventListener('click',()=>{fontPage--;renderFontOptions();});
$('fontNext').addEventListener('click',()=>{fontPage++;renderFontOptions();});
$('bringFont').addEventListener('click',()=>$('customFontFile').click());
$('customFontFile').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>MAX_FONT_BYTES)throw Error('Choose a font up to 5 MB.');await addUploadedFont(f.name,await f.arrayBuffer());}catch(err){toast('Font import failed: '+err.message);}});
$('removeFont').addEventListener('click',async()=>{
 const value=activeFont;if(!value.startsWith('custom:'))return;
 if(!confirm('Remove this font from this browser? Projects using it will require re-importing the original file.'))return;
 try{await deleteCustom(value);parsedFonts.delete(value);fontAdapters.delete(value);customFonts=await listCustom();activeFont='default';clearLetterEdits();state.targetWidth=null;renderFontOptions();updateFontPreview();rebuild();}catch(e){toast(e.message);}
});

/* ------------------------------------------------------------------ */
/* Rebuild pipeline                                                    */
/* ------------------------------------------------------------------ */

function currentParams() {
  return {
    depth: state.depth, wall: state.wall, baseT: state.baseT,
    faceT: state.faceT, tolerance: state.tolerance, lighting: state.lighting,
    haloGap: state.haloGap, neonWidth: state.neonWidth
  };
}

// See-through copies of the sign materials, one per base material (view only).
const glassMats=new Map();
const GLASS_OPACITY={shell:.18,base:.35,face:.22};
function glassOf(base){
  if(!glassMats.has(base)){
    const m=base.clone();m.transparent=true;m.opacity=GLASS_OPACITY[base.userData.part]??.25;m.depthWrite=false;
    m.userData={...base.userData,glass:true};glassMats.set(base,m);
  }
  return glassMats.get(base);
}
function clearGroup() {
  for(const m of glassMats.values())m.dispose();
  glassMats.clear();
  const geometries=new Set(),materials=new Set();
  for(const mesh of Object.values(partMeshes)){
    geometries.add(mesh.geometry);if(!mesh.material.userData?.glass)materials.add(mesh.material);signGroup.remove(mesh);
  }
  for(const key of Object.keys(partMeshes))delete partMeshes[key];
  for(const m of [...glowGroup.children]){glowGroup.remove(m);m.geometry.dispose();m.material.dispose();}
  for(const g of Object.values(state.design?.geometries||{}))if(g)geometries.add(g);
  const keep=new Set(state.source.kind==='mesh'?state.importedGeos:[]);
  for(const g of geometries)if(g&&!keep.has(g))g.dispose();
  for(const m of new Set([...materials,...(state.signMats||[])]))if(m)m.dispose();
}

function addPartMesh(key, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = PART_LABEL[key] || key;
  partMeshes[key] = mesh;
  signGroup.add(mesh);
}

/* Overall-width control: the letterforms are laid out at their natural
   width, measured, and — when the user has set a target sign width —
   scaled horizontally (X only) so the outline bounding box hits the
   target. Height, depth and wall geometry are untouched; the scale
   factor is shown next to the width field. Like any non-uniform scale,
   extreme values distort letterforms: below ~50% strokes crowd and
   channels can become too thin to hollow, above ~200% letters look
   stretched. The useful range is roughly 60–180%. */
function shapesBBox(shapes) {
  let minX = Infinity, maxX = -Infinity;
  for (const s of shapes) {
    const pts = s.extractPoints(6);
    for (const p of [...pts.shape, ...pts.holes.flat()]) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
    }
  }
  return { minX, maxX, width: maxX - minX };
}
function scaleShapesX(shapes, k, originX) {
  return shapes.map(s => {
    const pts = s.extractPoints(6);
    const map = p => new THREE.Vector2(originX + (p.x - originX) * k, p.y);
    const out = new THREE.Shape(pts.shape.map(map));
    for (const h of pts.holes) out.holes.push(new THREE.Path(h.map(map)));
    return out;
  });
}
/* ------------------------------------------------------------------ */
/* Per-letter editing state                                            */
/* ------------------------------------------------------------------ */

const defaultLetterEdit = () => ({ scale: 100, dx: 0, dy: 0, dz: 0, rotation: 0, rotationX: 0, rotationY: 0, solid: false, colors:{}, dimensions:{} });
const defaultLetterVis = () => ({ shell: true, base: true, face: true });

function clearLetterEdits() {
  state.letterEdits = [];
  state.letterVis = [];
  state.selectedLetter = -1;
}
function ensureLetterState(n) {
  while (state.letterEdits.length < n) state.letterEdits.push(defaultLetterEdit());
  if (state.letterEdits.length > n) state.letterEdits.length = n;
  while (state.letterVis.length < n) state.letterVis.push(defaultLetterVis());
  if (state.letterVis.length > n) state.letterVis.length = n;
  if (state.selectedLetter >= n) state.selectedLetter = -1;
}

/** Apply one letter's scale (about its own centre) and nudge to its shapes. */
function applyLetterEdit(shapes, e) {
  if (!e || (e.scale === 100 && !e.dx && !e.dy && !e.rotation)) return shapes;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of shapes) {
    const pts = s.extractPoints(6);
    for (const p of [...pts.shape, ...pts.holes.flat()]) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    }
  }
  if (!isFinite(minX)) return shapes;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, k = e.scale / 100;
  return shapes.map(s => {
    const pts = s.extractPoints(6);
    const map = p => new THREE.Vector2(...transformPoint(p.x,p.y,cx,cy,k,e.rotation||0,e.dx,e.dy));
    const out = new THREE.Shape(pts.shape.map(map));
    for (const h of pts.holes) out.holes.push(new THREE.Path(h.map(map)));
    return out;
  });
}

function rebuildGeometry() {
  clearGroup();
  state.design = null;
  state.nesting = null;
  state.signMats = [];
  state.faceMat = null;
  if (selHelper) { signGroup.remove(selHelper); selHelper.geometry.dispose(); selHelper.material.dispose(); selHelper = null; }
  if (selFill) { signGroup.remove(selFill); selFill.geometry.dispose(); selFill.material.dispose(); selFill = null; }

  if (state.source.kind === 'mesh' && state.importedGeos) {
    state.naturalWidth = null;
    state.widthScale = 1;
    state.letterLabels = [];
    const mat = new THREE.MeshStandardMaterial({ color: state.colors.shell, roughness: 0.55, metalness: 0.05 });
    state.signMats = [mat];
    state.importedGeos.forEach((g, i) => {
      addPartMesh('imported' + i, g, mat);
      partMeshes['imported' + i].userData = { meshIndex: i };
    });
    applyVisibility();
    applyViewFx();
    frameCamera();
    updateBom(null);
    renderLayers();
    updateSlice();
    return;
  }

  // Letters: grouped shapes per character (text) or per imported shape.
  let letters = null;
  if (state.source.kind === 'shapes' && state.shapes) {
    letters = state.shapes.map((s, i) => ({ label: 'Shape ' + (i + 1), shapes: [s] }));
  } else {
    const adapter = fontAdapters.get(activeFont) || fontAdapters.get('default');
    if (!adapter || !state.text.trim()) {
      state.naturalWidth = null; state.letterLabels = [];
      updateBom(null); renderLayers(); updateSlice();
      return;
    }
    letters = layoutTextLetters(state.text, state.height, state.spacing, adapter.charShapes, adapter.advanceOf,state.textLayout)
      .letters.map(L => ({ label: L.char, shapes: L.shapes }));
  }
  if (!letters || !letters.length) { state.letterLabels = []; updateBom(null); renderLayers(); updateSlice(); return; }

  ensureLetterState(letters.length);
  state.letterLabels = letters.map(L => L.label);

  // Per-letter edits first (scale about the letter's own centre, then
  // nudge), then the global width override measured on the edited
  // layout — the same order a parametric CAD stack would apply them.
  let edited = letters.map((L, i) => ({ label: L.label, shapes: applyLetterEdit(L.shapes, state.letterEdits[i]) }));
  const flat = edited.flatMap(L => L.shapes);
  const nb = shapesBBox(flat);
  state.naturalWidth = nb.width > 0 ? nb.width : null;
  state.widthScale = 1;
  if (state.targetWidth && state.naturalWidth) {
    const k = state.targetWidth / state.naturalWidth;
    state.widthScale = k;
    if (Math.abs(k - 1) > 1e-4) {
      edited = edited.map(L => ({ label: L.label, shapes: scaleShapesX(L.shapes, k, nb.minX) }));
    }
  }

  // Build each letter separately so mixed states (one letter solid,
  // the rest hollow) stay exact, then aggregate for BOM / exports.
  const params = currentParams();
  const merged = { shell: [], base: [], face: [] };
  const allContours = [];
  let perimeter = 0;
  const bounds = new THREE.Box3(), planarBounds = new THREE.Box3();
  const letterDesigns = edited.map((L, i) => {
    const d = buildParts(L.shapes, letterParams(params,state.letterEdits[i],state.target));
    const box=new THREE.Box2();
    for(const shape of letters[i].shapes) for(const pt of shape.extractPoints(6).shape) box.expandByPoint(pt);
    const pivot=box.getCenter(new THREE.Vector2()),edit=state.letterEdits[i];
    d.editPivot=new THREE.Vector2(pivot.x+edit.dx,pivot.y+edit.dy);
    planarBounds.union(d.bounds);
    applyLetterPlacement(d,edit,{target:state.target});
    for (const p of PARTS) if (d.geometries[p]) merged[p].push(d.geometries[p]);
    allContours.push(...d.contours);
    perimeter += d.perimeter;
    bounds.union(d.bounds);
    return d;
  });
  // Loose pieces (the dot on an i, script letters that do not touch):
  // count them, and when asked, join them with thin bars on the back.
  let bars=null,plan={pieces:allContours.length?1:0,bars:[]};
  const nonplanar=letterDesigns.some(d=>d.placement.nonplanar);
  const tilted=letterDesigns.some(d=>d.placement.tilted);
  if(state.target!=='laser'&&allContours.length>1){
    plan=connectorPlan(allContours);
    if(state.joinPieces&&!nonplanar&&plan.bars.length){
      const sw=strokeWidth(allContours);
      bars=connectorBarGeometry(plan.bars,{width:Math.max(3,Math.min(8,(sw||8)*0.6)),baseT:Math.min(state.baseT,...letterDesigns.map(d=>d.dimensions.baseT))});
      if(bars){bars.computeBoundingBox();merged.base.push(bars);bounds.union(bars.boundingBox);}
    }
  }
  const design = {
    geometries: {
      shell: mergeGeometryList(merged.shell),
      base: mergeGeometryList(merged.base),
      face: mergeGeometryList(merged.face)
    },
    contours: allContours,
    perimeter,
    bounds, planarBounds, nonplanar, tilted,
    letters: letterDesigns,
    bars, pieces: plan.pieces, barCount: bars ? plan.bars.length : 0
  };
  // Per-letter outline polygons (final edited + width-scaled shapes, in
  // design space) — the slice preview fills solid slabs from these.
  design.letters.forEach((d, i) => {
    d.outline = edited[i].shapes.map(s => {
      const pts = s.extractPoints(6);
      return { outer: pts.shape, holes: pts.holes };
    });
  });
  state.design = design;

  const mats=new Map();
  function material(i,p){
    const color=letterColor(state.letterEdits[i],state.colors,p),key=p+':'+color;
    if(!mats.has(key)){
      const props={color,roughness:p==='base'?.7:p==='face'?.35:.5,metalness:p==='face'?0:.05};
      if(glowsLit().includes(p))Object.assign(props,{emissive:new THREE.Color(state.ledColor),emissiveIntensity:state.ledIntensity*.55,transparent:true,opacity:.96});
      const m=new THREE.MeshStandardMaterial(props);m.userData.part=p;mats.set(key,m);
    }
    return mats.get(key);
  }
  edited.forEach((L,i)=>{
    for(const p of PARTS){
      const g=letterDesigns[i].geometries[p];
      if(g){const m=material(i,p);addPartMesh(`L${i}:${p}`,g,m);partMeshes[`L${i}:${p}`].userData={letter:i,part:p,baseMat:m};}
    }
  });
  if(bars){addPartMesh('bars:base',bars,material(-1,'base'));partMeshes['bars:base'].userData={part:'base',bars:true};}
  state.signMats=[...mats.values()];
  for(const d of letterDesigns)if(d.glow){
    const halo=state.lighting==='halo';
    const m=new THREE.MeshBasicMaterial({color:new THREE.Color(state.ledColor),transparent:true,opacity:halo?.7:.9,depthWrite:!halo});
    m.userData.glow=true;glowGroup.add(new THREE.Mesh(d.glow,m));
  }
  applyVisibility();
  applyExplode();
  applyViewFx();
  applyLed();
  // LED light sits just in front of the sign centre.
  const c = new THREE.Vector3(); design.bounds.getCenter(c);
  ledLight.position.set(c.x, c.y, c.z + 60);
  ledLight.color.set(state.ledColor);
  ledLight.intensity = glowsLit().length ? state.ledIntensity * 1.6 : 0;
  emitLighting(design);
  window.dispatchEvent(new CustomEvent('os3d:built'));

  updateNesting();
  updateBom(estimateBom(design, currentParams()));
  renderLayers();
  updateSlice();
  placeGridAtWall(design);
  // Refit only when the layout itself changed (text / font / size /
  // import) — never yank the camera for a fabrication slider tweak,
  // and never for per-letter edits.
  if (refitOnRebuild) { refitOnRebuild = false; frameCamera(); }
}

/* Mesh keys: "L<letter>:<part>" for built letters, "imported<i>" for
   imported meshes. Visibility = global part toggle AND per-letter
   toggle AND target rule. */
function applyVisibility() {
  for (const [key, mesh] of Object.entries(partMeshes)) {
    if (key.startsWith('imported')) {
      mesh.visible = state.meshVis[+key.slice(8)] !== false;
      continue;
    }
    const sep = key.indexOf(':');
    if (sep > 0) {
      const i = +key.slice(1, sep), p = key.slice(sep + 1);
      const mode = faceMode(state.letterVis[i], p);
      mesh.visible = state.visible[p] && targetShowsPart(p) && mode !== 'hide';
      const base = mesh.userData.baseMat;
      if (base) mesh.material = mode === 'glass' && !state.xray ? glassOf(base) : base;
    }
  }
  updateSelHelper();
  syncLetterMenu();
}
function targetShowsPart(p) {
  if (state.target === 'laser') return p !== 'shell'; // sheet goods: base + face outlines
  return true;
}
function applyExplode() {
  const explode = parseFloat(els.explodeRange.value) * 0.9;
  for (const [key, mesh] of Object.entries(partMeshes)) {
    const sep = key.indexOf(':');
    const p = sep > 0 ? key.slice(sep + 1) : null;
    const depth=state.design?.letters?.[mesh.userData.letter]?.dimensions?.depth??state.depth;
    mesh.position.z = p ? (PART_EXPLODE[p] || 0) * explode * depth : 0;
  }
}
function applyLed() {
  ledLight.visible = state.ledVisible;
  const lit=glowsLit();
  for(const m of state.signMats||[])if(lit.includes(m.userData.part))m.emissiveIntensity=state.ledVisible?state.ledIntensity*.55:0;
  glowGroup.visible=state.ledVisible&&state.ledIntensity>0&&state.target!=='laser';
  for(const m of glowGroup.children)m.material.opacity=(state.lighting==='halo'?.7:.9)*Math.min(1,.3+state.ledIntensity);
}
/* Tell the Simple shell which LED choice is active and how much room the
   letters leave for a strip, so it can mark the choice and check the fit. */
function emitLighting(design){
  const contours=design?design.contours:[];
  const count=k=>(design?.letters||[]).reduce((n,d)=>n+(d[k]||0),0);
  window.dispatchEvent(new CustomEvent('os3d:pieces',{detail:{pieces:design?design.pieces||0:0,bars:design?design.barCount||0:0,join:!!state.joinPieces&&!design?.nonplanar,joinBlocked:!!design?.nonplanar,laser:state.target==='laser',colours:design?new Set(exportParts().map(p=>String(p.colorHex).toLowerCase())).size:0}}));
  // Use the most restrictive hollow letter for strip-width and depth advice.
  const hollow=(design?.letters||[]).filter(d=>!d.dimensions.solid).map(d=>({stroke:strokeWidth(d.contours),...d.dimensions}));
  const mode=readLighting(state.lighting);
  const room=d=>mode==='neon'?d.stroke:d.stroke-2*d.wall;
  const narrowest=hollow.reduce((min,d)=>!min||room(d)<room(min)?d:min,null);
  const overrides=state.target!=='laser'&&state.letterEdits.some(e=>Object.keys(e.dimensions||{}).length);
  window.dispatchEvent(new CustomEvent('os3d:lighting-info',{detail:{mode,stroke:narrowest?.stroke??(mode==='none'?strokeWidth(contours):0),wall:narrowest?.wall??state.wall,haloGap:state.haloGap,neonWidth:state.neonWidth,depth:hollow.length?Math.min(...hollow.map(d=>d.depth)):state.depth,overrides,wireHoles:count('wireHoles'),spacers:count('spacers')}}));
}
/* Pick where the LEDs go. With defaults, also set the depth, wall and
   filament colours that suit the choice (all still editable after). */
function setLighting(mode, defaults){
  state.lighting=readLighting(mode);
  if(defaults){
    const m=LIGHTING[state.lighting];
    state.depth=m.depth;els.depthRange.value=m.depth;els.depthNum.value=m.depth;els.depthOut.textContent=m.depth+' mm';
    state.wall=m.wall;els.wallRange.value=m.wall;els.wallOut.textContent=m.wall.toFixed(1)+' mm';
    state.colors=suggestColors(state.lighting,state.colors);
    for(const [part,id] of [['shell','colorShell'],['base','colorBase'],['face','colorFace']])els[id].value=state.colors[part];
    syncAllColorTriggers();
  }
  scheduleRebuild();
}
window.addEventListener('os3d:join',e=>{if(state.design?.nonplanar)return;state.joinPieces=!!(e.detail&&e.detail.on);scheduleRebuild();});
window.addEventListener('os3d:lighting',e=>setLighting(e.detail&&e.detail.mode,!!(e.detail&&e.detail.defaults)));
window.addEventListener('os3d:lighting-opts',e=>{
  const d=e.detail||{};
  if(Number.isFinite(d.haloGap))state.haloGap=Math.max(5,Math.min(40,d.haloGap));
  if([6,8,10].includes(d.neonWidth)){state.neonWidth=d.neonWidth;const want=d.neonWidth>=8?20:15;if(state.depth<want){state.depth=want;els.depthRange.value=want;els.depthNum.value=want;els.depthOut.textContent=want+' mm';}}
  scheduleRebuild();
});

/* ------------------------------------------------------------------ */
/* Cut view + ghost shell — VIEW ONLY. A local clipping plane slices   */
/* the front off the sign so the channels and LED cavity show. Neither */
/* touches the built geometries, so exports are never cut.             */
/* ------------------------------------------------------------------ */

const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
function applyViewFx() {
  const mats = state.signMats || [];
  let b = state.design ? state.design.bounds : null;
  if (!b && state.importedGeos) {
    const bb = new THREE.Box3().setFromObject(signGroup);
    if (!bb.isEmpty()) b = bb;
  }
  if (state.cut > 0 && b) {
    // Keep everything at z <= constant: the front of the sign is
    // sliced away progressively as the slider moves.
    clipPlane.constant = b.max.z - state.cut * Math.max(1, b.max.z - b.min.z);
    renderer.localClippingEnabled = true;
    for (const m of [...mats, ...glassMats.values()]) m.clippingPlanes = [clipPlane];
  } else {
    for (const m of [...mats, ...glassMats.values()]) m.clippingPlanes = null;
  }
  // See-through view: every part goes glassy so the inside of the letters,
  // the LED cavity and the joins show. Ghost shell only fades the walls.
  const XRAY_OPACITY = { shell: 0.2, base: 0.45, face: 0.25 };
  for (const m of mats) {
    const part = state.source.kind === 'mesh' ? 'shell' : m.userData.part;
    const glowing = glowsLit().includes(part);
    const restOpacity = glowing ? 0.96 : 1;
    if (state.xray) {
      m.transparent = true;
      m.opacity = XRAY_OPACITY[part] ?? 0.3;
      m.depthWrite = false;
    } else if (state.ghost && part === 'shell') {
      m.transparent = true; m.opacity = 0.25; m.depthWrite = true;
    } else {
      m.transparent = glowing; m.opacity = restOpacity; m.depthWrite = true;
    }
    m.needsUpdate = true;
  }
}
// The simple shell's See-through button sends this event (view only).
window.addEventListener('os3d:xray', e => { state.xray = !!(e.detail && e.detail.on); applyViewFx(); applyVisibility(); });
els.cutRange.addEventListener('input', () => {
  state.cut = parseFloat(els.cutRange.value);
  els.cutOut.textContent = state.cut <= 0 ? 'Off' : Math.round(state.cut * 100) + '%';
  applyViewFx();
});
els.ghostToggle.addEventListener('change', () => {
  state.ghost = els.ghostToggle.checked;
  applyViewFx();
});

/* ------------------------------------------------------------------ */
/* Letter selection — panel click or viewport click, Box3 outline      */
/* ------------------------------------------------------------------ */

let selHelper = null;
let selFill = null;
function updateSelHelper() {
  if (selHelper) {
    signGroup.remove(selHelper);
    selHelper.geometry.dispose();
    if (selHelper.material) selHelper.material.dispose();
    selHelper = null;
  }
  if (selFill) {
    signGroup.remove(selFill);
    selFill.geometry.dispose();
    selFill.material.dispose();
    selFill = null;
  }
  const i = state.selectedLetter;
  if (i >= 0 && state.design && state.design.letters && state.design.letters[i]) {
    const b = state.design.letters[i].bounds;
    selHelper = new THREE.Box3Helper(b, 0xffd23e);
    signGroup.add(selHelper);
    // A faint tint inside the outline box so the selected letter reads
    // as highlighted even on light viewport backgrounds.
    const size = new THREE.Vector3(); b.getSize(size);
    const ctr = new THREE.Vector3(); b.getCenter(ctr);
    selFill = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(size.x, 0.1), Math.max(size.y, 0.1), Math.max(size.z, 0.1)),
      new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.10, depthWrite: false }));
    selFill.position.copy(ctr);
    signGroup.add(selFill);
  }
}
function selectLetter(i) {
  if(i>=0)objectEditor.deselect();
  state.selectedLetter=i;
  renderLayers();
  syncQuickInspector();
}

const raycaster = new THREE.Raycaster();
const ndcPointer = new THREE.Vector2();
let downX=0,downY=0,drag=null,activeTool='move';
const canvas=renderer.domElement;
const objectEditor=createObjectEditor({state,scene,signGroup,camera,canvas,controls,toast,changed:()=>{recordProject();updateExportPreview();updatePrintCheck();requestRender();},clearLetterSelection:()=>{state.selectedLetter=-1;renderLayers();},frameCamera,planeChanged:updateConstructionGrid,signBounds:()=>state.design?[state.design.bounds]:state.importedGeos?state.importedGeos.map(g=>{g.computeBoundingBox();return g.boundingBox;}):[]});
const tips={
 move:'Tap a letter to select it. Drag a letter to move it, or empty space to orbit.',
 orbit:'Drag to orbit. Pinch to zoom and use two fingers to pan.',
 scale:'Drag a letter away from its centre to resize it. Use Size for exact values.',
 rotate:'Drag around a letter’s centre to rotate it. Use Angle for exact values.'
};
function rayAt(e){
  const r=canvas.getBoundingClientRect();
  if(!r.width||!r.height)return false;
  ndcPointer.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);
  camera.updateMatrixWorld();raycaster.setFromCamera(ndcPointer,camera);return true;
}
function pickedLetter(e){
  if(!rayAt(e)||!signGroup.visible)return -1;
  const hits=raycaster.intersectObjects(signGroup.children.filter(m=>m.visible&&m.userData.letter!==undefined),false);
  return hits.length?hits[0].object.userData.letter:-1;
}
function setTool(tool){
  activeTool=tool;
  document.querySelectorAll('[data-worktool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.worktool===tool)));
  syncLetterMenu();
  $('workplaneTip').textContent=tips[tool];
  canvas.classList.toggle('move-letters',tool==='move');
  if(objectEditor.hasSelection()){objectEditor.setMode(({move:'translate',scale:'scale',rotate:'rotate',orbit:'view'})[tool]);$('workplaneTip').textContent='Drag the colored XYZ gizmo for 3D editing. Use exact dimensions or rotation in Objects.';return;}
  if(tool==='scale'||tool==='rotate')setPov('front');
}
document.querySelectorAll('[data-worktool]').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.worktool)));
function editableLetter(){
  const i=state.selectedLetter;
  return state.target!=='laser'&&state.source.kind!=='mesh'&&state.design?.letters?.[i]&&state.letterEdits[i];
}
function syncQuickInspector(){
  const edit=editableLetter(),bar=$('selectionTools');
  const d=state.design?.letters?.[state.selectedLetter];
  const saved=state.letterEdits[state.selectedLetter];
  letterPlacementUI.render({selected:!!d&&!!saved,laser:state.target==='laser',placement:saved,lowestZ:d?.bounds.min.z});
  bar.hidden=!edit||letterPanelFolded||facesTakeCard();
  syncLetterMenu();
  if(!edit)return;
  $('selectedName').textContent=state.letterLabels[state.selectedLetter]||'Shape';
  for(const [id,key] of [['quickX','dx'],['quickY','dy'],['quickScale','scale'],['quickRotation','rotation']])
    if(document.activeElement!==$(id))$(id).value=edit[key]||0;
  $('quickSolid').textContent=edit.solid?'Solid':'Hollow';
  $('quickSolid').setAttribute('aria-pressed',String(edit.solid));
  $('widthConstraint').hidden=state.targetWidth===null;
  for(const part of PARTS){const input=$('letterColor-'+part);input.value=letterColor(edit,state.colors,part);$('letterInherit-'+part).checked=!edit.colors?.[part];input.disabled=!edit.colors?.[part];}
  $('letterStyleNote').textContent=Object.keys(edit.colors||{}).length?'Individual colours are included in 3MF exports.':'Using the sign’s global colours.';
  const params=letterParams(currentParams(),edit,state.target);
  const inactive={wall:d.dimensions.solid||d.lighting==='neon',faceT:!d.dimensions.hasFace};
  for(const key of DIMENSION_KEYS){
    const input=$('letterDim-'+key),inherit=$('letterDimInherit-'+key);
    inherit.checked=!Object.hasOwn(edit.dimensions||{},key);
    input.value=params[key];inherit.disabled=Boolean(inactive[key]);input.disabled=inherit.checked||Boolean(inactive[key]);
  }
  const notes=[
    'Built: '+d.dimensions.depth+' mm shell + '+d.dimensions.baseT+' mm back'+(d.dimensions.hasFace?' (front cover '+d.dimensions.faceT+' mm, inside shell)':'')+'.',
    ...(inactive.wall?[d.lighting==='neon'&&!d.dimensions.solid?'Neon groove sets the wall thickness.':'Wall thickness does not apply to solid letters.']:[]),
    ...(!d.dimensions.hasFace?['This lighting style has no front cover.']:[]),
    ...d.warnings
  ];
  $('letterDimensionNote').textContent=notes.join(' ');
}
function positionHandles(){
  const host=$('workplaneHandles');
  if(!editableLetter()||drag||activeTool==='orbit'||state.targetWidth!==null||Number(els.explodeRange.value)>0||state.cut>0){host.hidden=true;return;}
  const d=state.design.letters[state.selectedLetter],b=d.bounds;
  if(d.placement.tilted||b.isEmpty()){host.hidden=true;return;}
  const rect=canvas.getBoundingClientRect(),center=b.getCenter(new THREE.Vector3());
  if(rect.width<96||rect.height<96){host.hidden=true;return;}
  const pts=[new THREE.Vector3(b.max.x,b.min.y,b.max.z),new THREE.Vector3(center.x,b.max.y,b.max.z)].map(v=>v.project(camera));
  host.hidden=pts.some(v=>v.z<-1||v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1);
  if(host.hidden)return;
  for(const [i,id] of ['scaleHandle','rotateHandle'].entries()){
    const v=pts[i],el=$(id);
    el.style.left=clamp((v.x+1)*rect.width/2+(i===0?18:0),24,rect.width-24)+'px';
    el.style.top=clamp((1-v.y)*rect.height/2+(i===1?-30:18),24,rect.height-24)+'px';
  }
}
function dragPoint(e,plane){return rayAt(e)?raycaster.ray.intersectPlane(plane,new THREE.Vector3()):null;}
function previewTransform(d,next){
  const angle=((next.rotation||0)-(d.edit.rotation||0))*Math.PI/180,k=next.scale/d.edit.scale;
  const pivot=d.pivot,cos=Math.cos(angle),sin=Math.sin(angle);
  const px=pivot.x-(pivot.x*cos-pivot.y*sin)*k+next.dx-d.edit.dx;
  const py=pivot.y-(pivot.x*sin+pivot.y*cos)*k+next.dy-d.edit.dy;
  for(const mesh of Object.values(partMeshes))if(mesh.userData.letter===d.i){
    mesh.position.x=px;mesh.position.y=py;mesh.scale.set(k,k,1);mesh.rotation.z=angle;
  }
  if(selHelper)selHelper.visible=false;if(selFill)selFill.visible=false;
  $('dragReadout').hidden=false;
  $('dragReadout').textContent=d.tool==='move'?'X '+next.dx+' mm · Y '+next.dy+' mm':d.tool==='scale'?next.scale+'%':(next.rotation||0)+'°';
}
function finishDrag(e,commit){
  if(!drag||e.pointerId!==drag.id)return false;
  const d=drag;drag=null;controls.enabled=true;
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
  $('dragReadout').hidden=true;
  if(d.moved){
    if(commit&&state.letterEdits[d.i])Object.assign(state.letterEdits[d.i],d.next);
    clearTimeout(rebuildTimer);rebuildTimer=null;rebuild();
  }
  syncQuickInspector();return true;
}
els.viewport.addEventListener('pointerdown',e=>{
  if(drag&&!e.isPrimary){finishDrag({pointerId:drag.id},false);e.preventDefault();e.stopImmediatePropagation();return;}
  if(e.button!==0||!e.isPrimary)return;
  downX=e.clientX;downY=e.clientY;
  if(e.target===canvas&&objectEditor.isPlacing()){objectEditor.placeAt(e);e.preventDefault();e.stopImmediatePropagation();downX=Infinity;return;}
  const handle=e.target.closest?.('[data-handle]');
  if(!handle&&e.target!==canvas)return;
  if(activeTool==='orbit'||(!handle&&(objectEditor.hasSelection()||objectEditor.isGizmoActive()||objectEditor.pick(e))))return;
  if(rebuildTimer!==null){clearTimeout(rebuildTimer);rebuildTimer=null;rebuild();}
  const i=handle?state.selectedLetter:pickedLetter(e);if(i<0)return;
  const tool=handle?handle.dataset.handle:activeTool;
  selectLetter(i);
  if(!editableLetter())return;
  if(state.targetWidth!==null){toast('Choose Natural width before dragging; exact controls still work.');return;}
  if(Number(els.explodeRange.value)>0||state.cut>0){toast('Close exploded or cut view before dragging.');return;}
  const d=state.design.letters[i],edit=state.letterEdits[i];
  if(d.placement.tilted&&tool!=='move'){toast('Use the exact Size or Angle controls while the letter is tilted.');return;}
  const plane=new THREE.Plane(new THREE.Vector3(0,0,1),-d.bounds.max.z);
  const start=dragPoint(e,plane),pivot=d.editPivot;
  if(!start||!pivot||(tool!=='move'&&Math.hypot(start.x-pivot.x,start.y-pivot.y)<1))return;
  drag={id:e.pointerId,i,tool,plane,start,pivot,edit:{...edit},next:{...edit},moved:false};
  controls.enabled=false;canvas.setPointerCapture(e.pointerId);
  e.preventDefault();e.stopImmediatePropagation();
},true);
els.viewport.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(!drag.moved&&Math.hypot(e.clientX-downX,e.clientY-downY)<4)return;
  const p=dragPoint(e,drag.plane);if(!p)return;
  drag.moved=true;
  drag.next=dragEdit(drag.tool,drag.edit,drag.start,p,drag.pivot,Number($('snapStep').value));
  previewTransform(drag,drag.next);
  e.preventDefault();e.stopImmediatePropagation();
},true);
els.viewport.addEventListener('pointerup',e=>{
  if(finishDrag(e,true)){e.preventDefault();e.stopImmediatePropagation();return;}
  if(e.target!==canvas||e.button!==0||!e.isPrimary||Math.hypot(e.clientX-downX,e.clientY-downY)>6)return;
  if(activeTool==='orbit'||objectEditor.isGizmoActive())return;
  const objectHit=objectEditor.pick(e);
  if(objectHit){objectEditor.select(objectHit.object.userData.objectId);objectEditor.setMode(({move:'translate',scale:'scale',rotate:'rotate'})[activeTool]||'translate');$('workplaneTip').textContent='Drag the colored XYZ gizmo, or type exact values in the object inspector.';return;}
  objectEditor.deselect();selectLetter(pickedLetter(e));
},true);
els.viewport.addEventListener('pointercancel',e=>finishDrag(e,false),true);
canvas.addEventListener('lostpointercapture',e=>finishDrag(e,false));
function editSelected(patch){
  const edit=editableLetter();if(!edit)return;
  Object.assign(edit,patch);clearTimeout(rebuildTimer);rebuildTimer=null;rebuild();
}
const letterPlacementUI=mountLetterPlacementUI({
  onCommit:editSelected,
  onReset:()=>editSelected({dz:0,rotationX:0,rotationY:0}),
  onGround:()=>{
    const d=state.design?.letters?.[state.selectedLetter],edit=editableLetter();
    if(!d||!edit||d.bounds.isEmpty())return;
    const dz=(edit.dz||0)-d.bounds.min.z;
    if(Math.abs(dz)>10000){toast('This letter is too far from the build plane. Reduce its Z offset first.');return;}
    editSelected({dz:Math.ceil(dz*10000)/10000});
  }
});
/* Letter pop-up: quick actions beside the selected letter and per-face
   Show / See-through / Hide (view only). */
function setLetterVis(i,vis){state.letterVis[i]=vis;applyVisibility();renderLayers();}
const letterMenu=mountLetterMenu({
  host:els.viewport,
  onTool:tool=>{setTool(tool);if(tool==='move')$('workplaneTip').textContent=tips.move;},
  onFace:(part,mode)=>{const i=state.selectedLetter;if(i>=0)setLetterVis(i,withFaceMode(state.letterVis[i],part,mode));},
  onWhole:mode=>{
    const i=state.selectedLetter,d=state.design?.letters?.[i];if(!d)return;
    let vis=state.letterVis[i];for(const f of letterFaces(d))vis=withFaceMode(vis,f.part,mode);
    setLetterVis(i,vis);
  },
  onShowAll:()=>{state.letterVis=state.letterVis.map(()=>defaultLetterVis());applyVisibility();renderLayers();},
  onCopy:()=>$('letterToObjects').click(),
  onMore:()=>{letterPanelFolded=!letterPanelFolded;syncQuickInspector();if(!letterPanelFolded)$('selectionTools').querySelector('input,button,summary')?.focus();},
  onClose:()=>{selectLetter(-1);canvas.focus?.();},
  // On a narrow view the docked Faces strip takes the letter card's place until it closes.
  onFacesToggle:()=>{syncQuickInspector();requestRender();}
});
letterMenuReady=true;
function facesTakeCard(){
  return letterMenuReady&&letterMenu.isFacesOpen()&&isNarrow({left:0,right:els.viewport.clientWidth});
}
function syncLetterMenu(){
  if(!letterMenuReady)return;
  const i=state.selectedLetter,d=state.design?.letters?.[i];
  const open=!!d&&state.source.kind!=='mesh';
  if(!open){letterMenu.render({open:false});return;}
  const faces=letterFaces(d).filter(f=>targetShowsPart(f.part)).map(f=>({...f,mode:faceMode(state.letterVis[i],f.part)}));
  const edit=!!editableLetter();
  letterMenu.render({open:true,label:state.letterLabels[i]||String(i+1),tool:activeTool,editable:edit,
    canCopy:edit&&!$('letterToObjects').disabled,moreOpen:edit&&!letterPanelFolded&&!facesTakeCard(),
    faces,whole:letterMode(state.letterVis[i],faces.map(f=>f.part)),anyChanged:anyChanged(state.letterVis)});
  requestRender();
}
const menuCorners=[...Array(8)].map(()=>new THREE.Vector3());
const MENU_OBSTACLES='#selectionTools,.s-pill,.s-panel-btn,.s-status,#workplaneHandles .canvas-handle,#dragReadout';
function positionLetterMenu(){
  if(letterMenu.element.hidden)return;
  const d=state.design?.letters?.[state.selectedLetter];
  const r=els.viewport.getBoundingClientRect();
  if(!d||drag||d.bounds.isEmpty()||r.width<120||r.height<120){letterMenu.position(null);return;}
  const b=d.bounds;let l=Infinity,t=Infinity,rt=-Infinity,bt=-Infinity,behind=false;
  menuCorners.forEach((v,k)=>{
    v.set(k&1?b.max.x:b.min.x,k&2?b.max.y:b.min.y,k&4?b.max.z:b.min.z).project(camera);
    if(v.z>1)behind=true;
    const x=(v.x+1)*r.width/2,y=(1-v.y)*r.height/2;l=Math.min(l,x);rt=Math.max(rt,x);t=Math.min(t,y);bt=Math.max(bt,y);
  });
  if(behind||rt<0||bt<0||l>r.width||t>r.height){letterMenu.position(null);return;}
  const anchor={left:l,top:t,right:rt,bottom:bt};
  const obstacles=[...document.querySelectorAll(MENU_OBSTACLES)].filter(el=>el.offsetParent&&!el.closest('[hidden]')).map(el=>{
    const q=el.getBoundingClientRect();return{left:q.left-r.left,top:q.top-r.top,right:q.right-r.left,bottom:q.bottom-r.top};
  }).filter(o=>o.right>0&&o.bottom>0&&o.left<r.width&&o.top<r.height);
  // Bottom toolbar (Simple layout): the docked Faces strip sits just above it.
  const dock=[...document.querySelectorAll('.s-pill')].map(el=>el.getBoundingClientRect()).filter(q=>q.height&&q.top-r.top>r.height/2).map(q=>q.top-r.top);
  letterMenu.position(anchor,{left:0,top:0,right:r.width,bottom:r.height},obstacles,dock.length?Math.min(...dock):undefined);
}
for(const [id,key,min,max] of [['quickX','dx',-500,500],['quickY','dy',-500,500],['quickScale','scale',50,200],['quickRotation','rotation',-180,180]]){
  $(id).addEventListener('change',()=>{const v=Number($(id).value);if(Number.isFinite(v)){const n=clamp(v,min,max);$(id).value=n;editSelected({[key]:n});}});
}
for(const part of PARTS){
 const input=$('letterColor-'+part),inherit=$('letterInherit-'+part);
 inherit.addEventListener('change',()=>{const edit=editableLetter();if(!edit)return;const colors={...edit.colors};if(inherit.checked)delete colors[part];else colors[part]=input.value;editSelected({colors});});
 input.addEventListener('change',()=>{const edit=editableLetter();if(edit)editSelected({colors:{...edit.colors,[part]:input.value}});});
}
for(const key of DIMENSION_KEYS){
  const input=$('letterDim-'+key),inherit=$('letterDimInherit-'+key),[min,max]=DIMENSION_RANGES[key];
  inherit.addEventListener('change',()=>{
    const edit=editableLetter();if(!edit||inherit.disabled)return;
    const dimensions={...edit.dimensions};
    if(inherit.checked)delete dimensions[key];else dimensions[key]=state[key];
    editSelected({dimensions});
  });
  input.addEventListener('change',()=>{
    const edit=editableLetter();if(!edit||input.disabled)return;
    const v=input.valueAsNumber;
    if(!Number.isFinite(v)||v<min||v>max){input.value=edit.dimensions?.[key]??state[key];toast(`Enter a value from ${min} to ${max} mm.`);return;}
    editSelected({dimensions:{...edit.dimensions,[key]:v}});
  });
}
$('letterDimReset').addEventListener('click',()=>editSelected({dimensions:{}}));
$('quickSolid').addEventListener('click',()=>{const e=editableLetter();if(e)editSelected({solid:!e.solid});});
$('quickReset').addEventListener('click',()=>editSelected(defaultLetterEdit()));
$('quickNatural').addEventListener('click',()=>{state.targetWidth=null;rebuild();});
for(const btn of document.querySelectorAll('[data-nudge]'))btn.addEventListener('click',()=>{
  const e=editableLetter();if(!e)return;
  const [x,y]=btn.dataset.nudge.split(',').map(Number),step=Number($('snapStep').value)||1;
  editSelected({dx:clamp(e.dx+x*step,-500,500),dy:clamp(e.dy+y*step,-500,500)});
});
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,textarea,select,button,[contenteditable]'))return;
  const edit=editableLetter();if(!edit)return;
  const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
  if(dirs[e.key]){e.preventDefault();const [x,y]=dirs[e.key],step=(Number($('snapStep').value)||1)*(e.shiftKey?10:1);editSelected({dx:clamp(edit.dx+x*step,-500,500),dy:clamp(edit.dy+y*step,-500,500)});}
  if(e.key==='Escape')selectLetter(-1);
});
/* ------------------------------------------------------------------ */
/* Layers panel + per-letter editor                                    */
/* ------------------------------------------------------------------ */

function eyeBtn(on, title, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'eye-btn' + (on ? '' : ' off');
  b.textContent = '👁';
  b.title = title;
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', title);
  b.addEventListener('click', ev => { ev.stopPropagation(); onClick(); });
  return b;
}

function renderLayers() {
  const host = els.layersList;
  host.innerHTML = '';
  // Reset only makes sense once at least one letter actually differs.
  els.resetEditsBtn.disabled = !state.letterEdits.some(
    e => e && (e.scale !== 100 || e.dx !== 0 || e.dy !== 0 || e.rotation || letterPlacementFlags(e).nonplanar || e.solid || Object.keys(e.colors||{}).length || Object.keys(e.dimensions||{}).length));

  if (state.source.kind === 'mesh' && state.importedGeos) {
    state.importedGeos.forEach((g, i) => {
      const group = document.createElement('div');
      group.className = 'layer-group';
      const row = document.createElement('div');
      row.className = 'layer-row';
      const span = document.createElement('span');
      span.textContent = `Imported part ${i + 1}`;
      row.append(span, eyeBtn(state.meshVis[i] !== false, `Show or hide imported part ${i + 1}`, () => {
        state.meshVis[i] = state.meshVis[i] === false ? true : false;
        applyVisibility();
        renderLayers();
      }));
      group.appendChild(row);
      host.appendChild(group);
    });
    renderEditor();
    return;
  }

  if (!state.design || !state.design.letters) {
    host.innerHTML = '<p class="hint">Type some text above — every letter gets its own layers here.</p>';
    renderEditor();
    return;
  }

  state.design.letters.forEach((d, i) => {
    const e = state.letterEdits[i] || defaultLetterEdit();
    const group = document.createElement('div');
    group.className = 'layer-group' + (i === state.selectedLetter ? ' selected' : '');
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'layer-head';
    head.title = 'Select this letter to edit it';
    const label = state.letterLabels[i] || ('Letter ' + (i + 1));
    head.innerHTML = '';
    head.append(document.createTextNode(`Letter “${label}” `));
    if (e.solid) {
      const badge = document.createElement('span');
      badge.className = 'solid-badge';
      badge.textContent = '· Solid';
      head.appendChild(badge);
    }
    head.addEventListener('click', () => selectLetter(i === state.selectedLetter ? -1 : i));
    group.appendChild(head);
    for (const p of PARTS) {
      const row = document.createElement('div');
      row.className = 'layer-row';
      const span = document.createElement('span');
      span.textContent = EP_PART_NAME[p];
      const vis = !state.letterVis[i] || state.letterVis[i][p] !== false;
      row.append(span, eyeBtn(vis, `Show or hide the ${EP_PART_NAME[p].toLowerCase()} of letter ${label}`, () => {
        if (!state.letterVis[i]) state.letterVis[i] = defaultLetterVis();
        state.letterVis[i][p] = !vis;
        applyVisibility();
        renderLayers();
      }));
      group.appendChild(row);
    }
    host.appendChild(group);
  });

  // Global LED glow entry.
  const ledRow = document.createElement('div');
  ledRow.className = 'layer-row led-row';
  const ledSpan = document.createElement('span');
  ledSpan.textContent = 'LED glow';
  ledRow.append(ledSpan, eyeBtn(state.ledVisible, 'Show or hide the LED glow', () => {
    state.ledVisible = !state.ledVisible;
    applyLed();
    renderLayers();
  }));
  host.appendChild(ledRow);
  renderEditor();
}

function renderEditor() {
  const i = state.selectedLetter;
  const ok = i >= 0 && state.design && state.design.letters && !!state.design.letters[i] &&
    state.source.kind !== 'mesh';
  els.letterEditor.hidden = !ok;
  if (!ok) { updateSelHelper(); syncQuickInspector(); return; }
  const e = state.letterEdits[i];
  els.edTitle.textContent = `Letter “${state.letterLabels[i] || (i + 1)}”`;
  if (document.activeElement !== els.edScaleRange) els.edScaleRange.value = e.scale;
  if (document.activeElement !== els.edScaleNum) els.edScaleNum.value = e.scale;
  els.edScaleOut.textContent = `${e.scale}%`;
  if (document.activeElement !== els.edNudgeX) els.edNudgeX.value = e.dx;
  if (document.activeElement !== els.edNudgeY) els.edNudgeY.value = e.dy;
  els.edHollowBtn.classList.toggle('active', !e.solid);
  els.edSolidBtn.classList.toggle('active', !!e.solid);
  els.edModeHint.textContent = e.solid
    ? 'Solid letter — filled, with no channel and no LED cavity.'
    : 'Hollow channel — room inside for the LED strip.';
  updateSelHelper();
  syncQuickInspector();
}

function currentEdit() {
  return state.selectedLetter >= 0 ? state.letterEdits[state.selectedLetter] : null;
}
els.edScaleRange.addEventListener('input', () => {
  const e = currentEdit(); if (!e) return;
  e.scale = +els.edScaleRange.value;
  els.edScaleNum.value = e.scale;
  els.edScaleOut.textContent = `${e.scale}%`;
  scheduleRebuild();
});
els.edScaleNum.addEventListener('change', () => {
  const e = currentEdit(); if (!e) return;
  e.scale = Math.min(200, Math.max(50, parseFloat(els.edScaleNum.value) || 100));
  scheduleRebuild();
});
for (const [el, key] of [[els.edNudgeX, 'dx'], [els.edNudgeY, 'dy']]) {
  el.addEventListener('input', () => {
    const e = currentEdit(); if (!e) return;
    const v = parseFloat(el.value);
    e[key] = isFinite(v) ? Math.min(500, Math.max(-500, v)) : 0;
    scheduleRebuild();
  });
}
els.edHollowBtn.addEventListener('click', () => {
  const e = currentEdit(); if (!e) return;
  e.solid = false;
  scheduleRebuild();
});
els.edSolidBtn.addEventListener('click', () => {
  const e = currentEdit(); if (!e) return;
  e.solid = true;
  scheduleRebuild();
});
els.resetEditsBtn.addEventListener('click', () => {
  state.letterEdits = state.letterEdits.map(() => defaultLetterEdit());
  scheduleRebuild();
  toast('Letter edits reset — letters use natural size, position and sign defaults.');
});

/* ------------------------------------------------------------------ */
/* Slice preview — the real cross-section of the built geometries at   */
/* one layer's Z, from triangle/plane intersections. Simulation only.  */
/* ------------------------------------------------------------------ */

function sliceLayerCount() {
  if (!state.design) return 0;
  const s = new THREE.Vector3();
  state.design.bounds.getSize(s);
  return Math.max(1, Math.ceil(s.z / state.slice.layerH));
}
function crossSectionSegments(geo, z, out) {
  if (!geo) return;
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position;
  const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    for (let k = 0; k < 3; k++) tri[k].fromBufferAttribute(pos, i + k);
    const pts = [];
    for (let e = 0; e < 3; e++) {
      const p = tri[e], q = tri[(e + 1) % 3];
      const dp = p.z - z, dq = q.z - z;
      if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
        const t = dp / (dp - dq);
        pts.push([p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t]);
      }
    }
    if (pts.length === 2) out.push(pts);
  }
}
// Part colours are material colours — near-black shells and white
// faces both vanish on some canvas background. Blend extremes toward
// mid-range so every part stays visible in every theme.
function sliceColor(hex) {
  const c = new THREE.Color(hex);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (lum < 0.30) c.lerp(new THREE.Color('#ffffff'), 0.55);
  else if (lum > 0.78) c.lerp(new THREE.Color('#000000'), 0.35);
  return '#' + c.getHexString();
}
function drawSlice() {
  const cv = els.sliceCanvas;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  // Canvas follows the viewport background (theme-coupled), not a
  // hardcoded dark panel.
  ctx.fillStyle = '#' + scene.background.getHexString();
  ctx.fillRect(0, 0, cv.width, cv.height);
  if (!state.design) {
    els.sliceOut.textContent = '—';
    els.sliceInfo.textContent = 'Type some text to preview its print layers.';
    return;
  }
  const M = sliceLayerCount();
  const layer = Math.min(Math.max(1, state.slice.layer), M);
  const b = state.design.bounds;
  const z = b.min.z + (layer - 0.5) * state.slice.layerH;
  const pad = 12;
  const s = Math.min(
    (cv.width - 2 * pad) / Math.max(1, b.max.x - b.min.x),
    (cv.height - 2 * pad) / Math.max(1, b.max.y - b.min.y));
  const ox = pad + (cv.width - 2 * pad - (b.max.x - b.min.x) * s) / 2;
  const oy = pad + (cv.height - 2 * pad - (b.max.y - b.min.y) * s) / 2;
  const X = x => ox + (x - b.min.x) * s;
  const Y = y => cv.height - (oy + (y - b.min.y) * s);
  // Legend dots always show the true material colours.
  els.lgShell.style.background = state.colors.shell;
  els.lgBase.style.background = state.colors.base;
  els.lgFace.style.background = state.colors.face;
  // Solid slabs at this height are FILLED from the letters' real
  // outlines: the back base (bottom), the diffuser face (top), and any
  // solid letter in between. Hollow channel layers stay outlines only.
  // Measured from the back of the back plate (z = 0); halo spacer pegs sit
  // behind it, at negative z, and are drawn as outlines only.
  state.design.letters.forEach((L, i) => {
    // Tilted meshes use their actual triangle-plane outline below; a flat
    // polygon fill here would incorrectly paint material outside the layer.
    if(L.placement.tilted)return;
    const fillPart = sliceSlabPart(L.dimensions,z-(state.letterEdits[i]?.dz||0));
    if (!fillPart || !L.outline) return;
    ctx.beginPath();
    for (const sub of L.outline) {
      for (const ring of [sub.outer, ...sub.holes]) {
        ring.forEach((pt, k) => { if (k) ctx.lineTo(X(pt.x), Y(pt.y)); else ctx.moveTo(X(pt.x), Y(pt.y)); });
        ctx.closePath();
      }
    }
    ctx.fillStyle = sliceColor(letterColor(state.letterEdits[i],state.colors,fillPart));
    ctx.globalAlpha = 0.88;
    ctx.fill('evenodd');
    ctx.globalAlpha = 1;
  });
  for(const [i,L] of state.design.letters.entries())for (const p of PARTS) {
    const segs = [];
    crossSectionSegments(L.geometries[p], z, segs);
    if (!segs.length) continue;
    ctx.strokeStyle = sliceColor(letterColor(state.letterEdits[i],state.colors,p));
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const [[x1, y1], [x2, y2]] of segs) { ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); }
    ctx.stroke();
  }
  els.sliceOut.textContent = `Layer ${layer} of ${M}`;
  els.sliceInfo.textContent =
    `Layer ${layer} of ${M} · layer height ${state.slice.layerH.toFixed(2)} mm · cross-section at z = ${z.toFixed(2)} mm. ` +
    'Simulation only — not G-code. Export the 3MF or STL and open it in OrcaSlicer to slice for real.';
}
function updateSlice() {
  const M = sliceLayerCount();
  els.sliceRange.max = Math.max(1, M);
  if (state.slice.layer > M) state.slice.layer = Math.max(1, M);
  if (state.slice.layer < 1) state.slice.layer = 1;
  els.sliceRange.value = state.slice.layer;
  drawSlice();
}
els.sliceLayerH.addEventListener('change', () => {
  state.slice.layerH = parseFloat(els.sliceLayerH.value) || 0.2;
  state.slice.layer = 1;
  updateSlice();
});
els.sliceRange.addEventListener('input', () => {
  state.slice.layer = +els.sliceRange.value;
  drawSlice();
});

function updateBom(bom) {
  state.lastBom = bom;
  const laser = state.target === 'laser';
  els.bomLabelFilament.textContent = laser ? 'Sheets needed:' : 'Filament:';
  els.bomLabelLed.textContent = laser ? 'Sheet size:' : 'LED strip:';
  els.bomLabelPsu.textContent = laser ? 'Cut length:' : '12 V power supply:';
  if (!bom) {
    els.bomFilament.textContent = els.bomLed.textContent = els.bomPsu.textContent = els.bomSize.textContent = '–';
    refreshMeta();
    return;
  }
  els.bomSize.textContent = laser ? `${bom.widthMm.toFixed(0)} × ${bom.heightMm.toFixed(0)} mm` : `${bom.widthMm.toFixed(0)} × ${bom.heightMm.toFixed(0)} × ${bom.depthMm.toFixed(0)} mm`;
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
    refreshMeta();
    return;
  }
  els.bomFilament.textContent = `${bom.filamentG.toFixed(0)} g`;
  els.bomLed.textContent = bom.ledM > 0 ? `${bom.ledM.toFixed(2)} m` : 'Not needed';
  els.bomPsu.textContent = bom.ledM > 0 ? `${bom.psuW} W` : 'Not needed';
  refreshMeta();
}

/* Design-derived UI that must track every rebuild: the export preview
   panel and the width controls (natural width changes with the design). */
function updatePrintCheck(){
  const output=$('printCheck');
  if(state.target==='laser'){output.textContent='Print checks are for 3D fabrication.';return;}
  if(!state.design&&!state.objects.length){output.textContent='No editable design to inspect.';return;}
  if(state.design?.tilted){
    output.dataset.shrink='';
    output.textContent='Tilted letters need slicer review. Use a regular 3MF/STL export to keep the pose, or reset the tilt to use Print Pieces.';
    return;
  }
  const x=Number($('bedX').value),y=Number($('bedY').value),z=Number($('bedZ').value);
  if(![x,y,z].every(v=>Number.isFinite(v)&&v>0)){output.textContent='Enter positive printer dimensions.';return;}
  let oversize=0,need=0;
  for(const letter of state.design?.letters||[])for(const geo of Object.values(letter.geometries)){
    if(!geo?.boundingBox)continue;
    const s=new THREE.Vector3();geo.boundingBox.getSize(s);
    if(!((s.x<=x&&s.y<=y)||(s.x<=y&&s.y<=x))||s.z>z)oversize++;
    // How much smaller the letters must get for this part to lie flat on the bed.
    need=Math.max(need,Math.min(Math.max(s.x/x,s.y/y),Math.max(s.x/y,s.y/x)));
  }
  output.dataset.shrink=need>1?need.toFixed(4):'';
  for(const b of objectEditor.bounds()){const s=b.getSize(new THREE.Vector3());if(!((s.x<=x&&s.y<=y)||(s.x<=y&&s.y<=x))||s.z>z)oversize++;}
  const warnings=(state.design?.letters||[]).reduce((n,d)=>n+(d.warnings?.length||0),0);
  output.textContent=(oversize?oversize+' individual parts exceed the selected bed dimensions.':'Individual parts fit the rectangular bed bounds in XY or rotated 90°.')+' '+(warnings?warnings+' geometry warning(s): inspect hollowing, dimensions and fit.':'No geometry warning reported.')+' This is advisory, not a watertightness or slicer check.'+(state.design?.nonplanar?' Regular exports retain Z offsets. Check plate contact and supports.':'');
}
for(const id of ['bedX','bedY','bedZ'])$(id).addEventListener('input',()=>{updatePrintCheck();refreshGuide();});

function refreshMeta() {
  updateExportPreview();
  syncWidthUI();
  updatePrintCheck();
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

/* Build the in-viewport sheet view (Laser target): the sheet plate plus
   the nested outlines as flat shapes, using the same placements as the
   nesting card and the DXF/SVG exports, centred on the origin. */
function buildSheetGroup() {
  while (sheetGroup.children.length) {
    const c = sheetGroup.children.pop();
    sheetGroup.remove(c);
    if (c.geometry) c.geometry.dispose();
    if (c.material) c.material.dispose();
  }
  if (!state.design || !state.nesting) return;
  const { w, h } = state.sheet;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 0.9 })
  );
  plate.position.z = -0.6;
  sheetGroup.add(plate);
  const rect = [
    new THREE.Vector3(-w / 2, -h / 2, 0.2), new THREE.Vector3(w / 2, -h / 2, 0.2),
    new THREE.Vector3(w / 2, h / 2, 0.2), new THREE.Vector3(-w / 2, h / 2, 0.2)
  ];
  sheetGroup.add(new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(rect),
    new THREE.LineBasicMaterial({ color: 0x8899aa })
  ));
  const byIdx = new Map(state.nesting.items.map(it => [it.idx, it]));
  // Pieces are drawn as a solid blue fill with a dark cut line, so they stand
  // out on the pale sheet whatever colour the sign face is.
  const faceMat = new THREE.MeshBasicMaterial({ color: 0x7fa6ec, side: THREE.DoubleSide });
  const overMat = new THREE.MeshBasicMaterial({ color: 0xf08a95, side: THREE.DoubleSide });
  const cutLine = new THREE.LineBasicMaterial({ color: 0x14306b });
  const overLine = new THREE.LineBasicMaterial({ color: 0xa3111f });
  state.design.contours.forEach((c, idx) => {
    const it = byIdx.get(idx);
    if (!it) return;
    const map = p => new THREE.Vector2(p.x + it.dx - w / 2, p.y + it.dy - h / 2);
    const shape = new THREE.Shape(c.outer.map(map));
    for (const hole of c.holes) shape.holes.push(new THREE.Path(hole.map(map)));
    sheetGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(shape, 4), it.overflow ? overMat : faceMat));
    for (const loop of [c.outer, ...c.holes]) {
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(loop.map(p => { const v = map(p); return new THREE.Vector3(v.x, v.y, 0.3); })), it.overflow ? overLine : cutLine);
      sheetGroup.add(line);
    }
  });
}

function updateNesting() {
  const show = state.target !== 'printer';
  // The nesting preview is a core Laser/Hybrid feature, not an expert
  // extra: the sheet card follows the target, not the Expert toggle.
  els.sheetCard.hidden = !show;
  if (!show || !state.design) { els.nestingPreview.innerHTML = ''; els.nestingInfo.textContent = ''; return; }
  const { list, sheets, overflowCount, w, h } = nestedContourList();
  buildSheetGroup();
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
  if (!state.design) return [];
  if(state.design.nonplanar||state.letterEdits.some(e=>Object.keys(e.colors||{}).length||(state.target!=='laser'&&Object.keys(e.dimensions||{}).length)))return [...state.design.letters.flatMap((d,i)=>PARTS.filter(p=>d.geometries[p]).map(p=>({id:'L'+(i+1)+'-'+p,name:'Letter '+(i+1)+' '+PART_LABEL[p],geometry:d.geometries[p],colorHex:letterColor(state.letterEdits[i],state.colors,p)}))),...(state.design.bars?[{id:'bars',name:'Connector_Bars',geometry:state.design.bars,colorHex:state.colors.base}]:[])];
  return PARTS.filter(p => state.design.geometries[p]).map(p => ({
    id: p, name: PART_LABEL[p], geometry: state.design.geometries[p], colorHex: state.colors[p]
  }));
}

window.addEventListener('os3d:split-glyphs', ({ detail }) => {
  const design = state.source.kind === 'text' && state.target === 'printer' ? state.design : null;
  const measure = bounds => ({
    origin: [bounds.min.x, bounds.min.y],
    size: [bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y]
  });
  detail({ token: design, glyphs: (design?.letters ?? []).map((letter, index) => {
    const face = letter.geometries.face;
    return {
      index, label: state.letterLabels[index] || 'Letter', ...measure(letter.bounds),
      outline: letter.outline, hasFace: Boolean(face),
      face: face ? measure(face.boundingBox) : null
    };
  }) });
});

// Plan using the actual per-letter geometry even when all letters share a colour.
window.addEventListener('os3d:split-plan', async ({ detail }) => {
  const design = state.design;
  const groups = [];
  const owned = new Set();
  try {
    if (!design?.letters.length || state.source.kind !== 'text' || state.target !== 'printer')
      throw Error('Open a 3D-printed text sign to plan print pieces.');
    if (design.tilted)
      throw Error('Print Pieces needs flat letters. Reset X and Y tilt or use Download 3MF to keep the 3D pose.');
    if (state.objects.length)
      throw Error('Print pieces supports letters only. Save your project before removing separate 3D objects, or export them with Download 3MF.');
    const [width, depth, height] = ['bedX', 'bedY', 'bedZ'].map(id => Number($(id).value));
    const bed = { width, depth, height, margin: 3 };
    if (![width, depth, height].every(n => Number.isFinite(n) && n > 6))
      throw Error('Enter valid bed dimensions in Size.');
    const [{ planPrintParts }, { buildPrintKit }, { planStaggeredFront }] = await Promise.all([
      import('./print-plan.js'), import('./print-kit.js'), import('./front-plan.js')
    ]);
    const name = state.text.trim().replace(/\s+/g, ' ') || 'sign';
    for (const [i, letter] of design.letters.entries()) {
      if (state.design !== design) throw Error('The sign changed. Plan the pieces again.');
      const label = state.letterLabels[i] || `Letter ${i + 1}`;
      const hasBack = Boolean(letter.geometries.base);
      const parts = PARTS.filter(p => letter.geometries[p]).map(p => {
        const geometry = letter.geometries[p].clone();
        owned.add(geometry);
        return { id: p, name: `${label} ${PART_LABEL[p]}`, geometry,
          isBack: p === 'base' || (!hasBack && p === 'shell'),
          isDowel: p === 'shell' && Boolean(state.letterEdits[i]?.solid || LIGHTING[letter.lighting]?.solid), colorHex: letterColor(state.letterEdits[i], state.colors, p) };
      });
      if (!parts.length) throw Error(`Letter ${i + 1} (${label}) has no printable geometry.`);
      const cuts = detail.manualCuts?.[i] ?? [];
      const global = ([x, y]) => [x + letter.bounds.min.x, y + letter.bounds.min.y];
      const manualCuts = cuts.map(c => ({
        start: global(c.start), end: global(c.end),
        connector: letter.lighting === 'halo' ? 'none' : c.connector
      }));
      const front = parts.find(p => p.id === 'face');
      const separate = front && ['stagger', 'manual'].includes(detail.frontMode);
      const body = separate ? parts.filter(p => p !== front) : parts;
      let result;
      try { result = await planPrintParts(body, bed, { split: detail.split, bridge: detail.bridge && letter.lighting !== 'halo', manualCuts }); }
      catch (err) {
        const hint = err.message.includes('needs to be cut') ? ' Select “Separate letters and cut oversized ones” or try a larger bed.'
          : /closed|solid-volume|mesh budget/.test(err.message) ? ' To keep the print solid, try a larger bed, a smaller letter or a different lighting style.' : '';
        throw Error(`Letter ${i + 1} (${label}): ${err.message}${hint}`);
      }
      for (const piece of result.parts) owned.add(piece.geometry);
      result.warnings.push(...letter.warnings);
      if ((detail.bridge || cuts.some(c => c.connector !== 'none')) && letter.lighting === 'halo' && result.cuts.length)
        result.warnings.push('Back connectors skipped for halo lettering to avoid interfering with spacers.');
      let frontPlan = null, frontTip = '';
      if (separate) {
        try {
          if (detail.frontMode === 'stagger') {
            const suggestion = await planStaggeredFront([front], result.cuts, bed);
            frontPlan = suggestion.plan;
            if (suggestion.warning) {
              frontPlan = await planPrintParts([front], bed);
              result.warnings.push(`${suggestion.warning} Used checked automatic front cuts; they may line up with the shell cuts.`);
            }
            frontTip = !frontPlan.cuts.length ? 'Front cover fits whole. No front seam.'
              : suggestion.warning ? 'Front cover uses its own automatic fit check.' : 'Front cuts are offset from the shell cuts where possible. Check seam crossings in the map.';
          } else {
            const requested = detail.frontCuts?.[i] ?? [];
            const b = front.geometry.boundingBox;
            const toModel = ([x, y]) => [x + b.min.x, y + b.min.y];
            frontPlan = await planPrintParts([front], bed, { manualCuts: requested.map(c => ({
              start: toModel(c.start), end: toModel(c.end), connector: 'none'
            })) });
            frontTip = requested.length ? 'Front cover follows the entered cuts.' :
              !frontPlan.cuts.length ? 'Front cover fits whole. No front seam.' : 'Front cover had no manual cuts and uses automatic cuts.';
          }
        } catch (err) { throw Error(`Letter ${i + 1} (${label}), front cover: ${err.message}`); }
        for (const piece of frontPlan.parts) owned.add(piece.geometry);
      }
      if(letter.placement.raised) result.warnings.push('Raised letter parts are placed on the bed individually in this kit. A regular 3MF keeps the sign’s Z layout.');
      groups.push({ ...result, label, bounds: letter.bounds, outline: letter.outline, frontPlan, frontTip });
    }
    const kit = await buildPrintKit(groups, bed, name, { ...detail, joined: Boolean(design.bars) });
    const suggestions = groups.map(g => g.cuts.filter(c => !c.start).map(c => {
      const x = c.axis === 'X';
      const pad = 1;
      const local = ([a, b]) => [a - g.bounds.min.x, b - g.bounds.min.y];
      return {
        start: local(x ? [c.at, c.span[0] - pad] : [c.span[0] - pad, c.at]),
        end: local(x ? [c.at, c.span[1] + pad] : [c.span[1] + pad, c.at]),
        connector: c.bridge ? 'bridge' : 'none'
      };
    }));
    detail.complete({ ...kit, suggestions, download(valid) {
      if (state.design !== design || state.objects.length || state.target !== 'printer')
        throw Error('The design changed. Plan the pieces again.');
      if (valid()) download(kit.blob, `${slug(name)}-print-pieces.zip`);
    } });
  } catch (err) { detail.complete(null, err.message); }
  finally { for (const geometry of owned) geometry.dispose(); }
});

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
  '3mf-orca': 'Use the printer and filament profiles you already have in OrcaSlicer. Check or reassign each named part before slicing. Use Standard 3MF to keep raised or tilted parts together.',
  stl: '⚠ STL saves the shape only, with no colours or part names. Pick 3MF to keep your colours.',
  stlcolour: 'ℹ Use this when your slicer opens the 3MF as one grey shape. Load all the files together and give each one its filament.',
  dxf: 'ℹ DXF holds flat cut lines only, with no depth and no colours. Most CNC and laser programs open it.',
  svg: 'ℹ SVG holds flat cut lines only, with no depth and no colours. Most laser programs open it.',
  step: 'ℹ STEP is for CAD programs and is still experimental. For printing, 3MF or STL is the better choice.'
};

function updateFormatWarning() {
  const note = FORMAT_NOTES[els.exportFormat.value];
  els.formatWarning.hidden = !note;
  els.formatWarning.textContent = note || '';
}

/* ------------------------------------------------------------------ */
/* Export preview + action-named export button                         */
/* ------------------------------------------------------------------ */

const EXPORT_BTN_LABEL = {
  '3mf': 'Download 3MF — 3D print',
  '3mf-orca': 'Download 3MF — OrcaSlicer colours',
  stl: 'Export STL — 3D print',
  stlcolour: 'Export STL per colour — 3D print',
  dxf: 'Export DXF — Laser/CNC',
  svg: 'Export SVG — Laser/CNC',
  step: 'Export STEP — CAD solid',
  zip: 'Export ZIP — full package'
};
function updateExportButton() {
  els.exportBtn.textContent = EXPORT_BTN_LABEL[els.exportFormat.value] || 'Export sign';
}

const FORMAT_WHAT = {
  '3mf': 'You get: one 3MF file with the letter walls, back plate and front cover as separate pieces, with your colours saved in the file.',
  '3mf-orca': 'You get: separate named parts with colour groups. No printer, bed size, or filament type is embedded.',
  stl: 'You get: one STL file for each piece, shape only, with no colours.',
  stlcolour: 'You get: a ZIP with one STL file for each filament colour, lined up to load as one object, and a short how-to.',
  step: 'You get: one STEP file with the three pieces, for CAD programs (experimental).',
  zip: 'You get: a ZIP with the 3MF model, an STL for each piece, DXF and SVG cut files, and a shopping list.'
};
function formatWhat() {
  const f = els.exportFormat.value;
  if (f === 'dxf' || f === 'svg') {
    const kind = f.toUpperCase();
    return state.target === 'printer'
      ? `You get: one ${kind} file with the flat outline of the sign front, ready to cut. Z movement and tilt are not part of the flat outline.`
      : `You get: one ${kind} file with the letters laid out on your sheet, ready to cut.`;
  }
  return FORMAT_WHAT[f] || '';
}

const EP_PART_NAME = { shell: 'Letter walls', base: 'Back plate', face: 'Front cover' };
// Part names that say how each piece is printed for the chosen LED placement.
function partName(p){
  const lit=glowsLit(),mode=readLighting(state.lighting);
  if(p==='shell')return mode==='none'?'Letters (solid)':lit.includes('shell')?'Letter walls (light shines through)':'Letter walls';
  if(p==='face')return lit.includes('face')?'Front cover (light shines through)':'Front cover (solid colour)';
  return mode==='halo'?'Back plate (print clear, or leave off)':LIGHTING[mode].wireHole?'Back plate with wire hole':'Back plate';
}
function contourPathD(pts) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${(-p.y).toFixed(1)}`).join(' ') + ' Z';
}
function updateExportPreview() {
  $('assemblyOption').hidden=!(state.design?.nonplanar&&['3mf','zip'].includes(els.exportFormat.value));
  els.epNote.textContent = formatWhat()+(state.objects.length?(state.target==='laser'?' 3D objects are omitted in Laser mode.':' Includes '+state.objects.length+' 3D objects in 3MF/STL/STEP/ZIP; cut outlines and BOM exclude them. Hidden objects still export.'):'');
  if (state.source.kind === 'mesh') {
    els.epDims.textContent = '';
    els.epParts.innerHTML = '';
    els.epOutline.innerHTML = '<p class="hint">Imported mesh — what you see in the 3D view is what exports (STL or 3MF).</p>';
    return;
  }
  if (!state.design) {
    els.epDims.textContent = state.objects.length?state.objects.length+' 3D scene objects':'';
    els.epParts.innerHTML = '';
    els.epOutline.innerHTML = '<p class="hint">Type text to see sign outlines, or add 3D shapes for a model-only project.</p>';
    return;
  }
  const b = state.design.bounds;
  const flat = state.design.planarBounds;
  const w = Math.max(1, flat.max.x - flat.min.x), h = Math.max(1, flat.max.y - flat.min.y);
  const paths = state.design.letters.flatMap((d,i)=>d.contours.map(c=>({c,color:letterColor(state.letterEdits[i],state.colors,'face')}))).map(({c,color}) =>
    `<path d="${contourPathD(c.outer)}${c.holes.map(contourPathD).join('')}" fill="${color}" fill-rule="evenodd" stroke="#39424f" stroke-width="${Math.max(w, h) / 220}"/>`
  ).join('');
  els.epOutline.innerHTML =
    `<svg viewBox="${flat.min.x.toFixed(1)} ${(-flat.max.y).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" role="img" aria-label="Top view outline of the current design">${paths}</svg>`;
  const size = new THREE.Vector3(); new THREE.Box3().copy(b).union(new THREE.Box3().setFromObject(objectEditor.group)).getSize(size);
  els.epDims.textContent = state.target === 'laser' ? `${size.x.toFixed(0)} × ${size.y.toFixed(0)} mm overall` : `${size.x.toFixed(0)} × ${size.y.toFixed(0)} × ${size.z.toFixed(0)} mm overall`;
  if(state.design.nonplanar){
    els.epParts.innerHTML='<li>'+exportParts().length+' independently placed components. 3D exports keep the current pose. Check bed contact and supports in your slicer.</li>';return;
  }
  if(state.letterEdits.some(e=>Object.keys(e.colors||{}).length)){
    els.epParts.innerHTML='<li>'+exportParts().length+' independent letter components · individual colours in 3MF</li>';return;
  }
  els.epParts.innerHTML = PARTS.map(p => {
    const g = state.design.geometries[p];
    if (!g || !g.boundingBox) return '';
    const s = new THREE.Vector3(); g.boundingBox.getSize(s);
    if (state.target === 'laser') return p === 'shell' ? '' : `<li>${partName(p)}: ${s.x.toFixed(0)} × ${s.y.toFixed(0)} mm, cut from flat sheet</li>`;
    return `<li>${partName(p)}: ${s.x.toFixed(0)} × ${s.y.toFixed(0)} × ${s.z.toFixed(0)} mm</li>`;
  }).join('');
}

async function doExport() {
  clearTimeout(rebuildTimer);rebuildTimer=null;
  if(!rebuild())return;
  const check=assess(guideSnapshot())[5];if(check.level==='error'){toast(check.message,5000);guideController?.showExport();goToSection('exportCard');return;}
  const format = els.exportFormat.value;
  const orcaColors = format === '3mf-orca';
  const threeMf = format === '3mf' || orcaColors;
  const name = state.text.trim().replace(/\s+/g,' ') || 'sign';
  let objectParts=[];
  try {
    if(state.objects.length&&state.target!=='laser'){
      if(format==='dxf'||format==='svg'){toast('3D scene objects cannot be exported as cut outlines. Use 3MF or STL.');return;}
      if(format==='zip'&&!state.design){toast('Use STL or 3MF for object-only designs.');return;}
      objectParts=objectEditor.parts();
    }
    if (state.source.kind === 'mesh') {
      if (!state.importedGeos) { toast('Nothing to export yet.'); return; }
      if (format === 'stl' || format === 'stlcolour') {
        const triangles=[...state.importedGeos,...objectParts.map(p=>p.geometry)].map(g=>{
          const src=g.index?g.toNonIndexed():g;
          const out=new THREE.BufferGeometry();
          out.setAttribute('position',src.getAttribute('position').clone());
          if(src!==g)src.dispose();
          return out;
        });
        const merged=mergeGeometryList(triangles);
        download(buildStlBlob(merged), `${slug(name)}-imported.stl`);
        if(!triangles.includes(merged))merged.dispose();
        triangles.forEach(g=>g.dispose());
      } else if (threeMf) {
        const parts = state.importedGeos.map((g, i) => ({ id: 'm' + i, name: 'Imported_' + (i + 1), geometry: g, colorHex: state.colors.shell }));
        download(await build3mf([...parts,...objectParts], name, {orcaColors}), `${slug(name)}${orcaColors?'-orca-colours':''}.3mf`);
        toast('3MF downloaded. Open it in your slicer, check the parts and colours, then slice.', 7000);
      } else {
        toast('Imported meshes can be re-exported as .STL or .3MF only.');
      }
      return;
    }

    const parts = [...exportParts(),...objectParts];
    if (!parts.length) { toast('Design is empty — type some text or import artwork first.'); return; }

    const assembly=!orcaColors&&!!state.design?.nonplanar&&$('groupPosed3mf').checked;
    if (threeMf) {
      download(await build3mf(parts, name, {assembly,orcaColors}), `${slug(name)}${orcaColors?'-orca-colours':''}.3mf`);
    } else if (format === 'stl') {
      for (const p of parts) download(buildStlBlob(p.geometry), `${slug(name)}-${slug(p.name)}-${p.id}.stl`);
      toast('STL exported (geometry only — colours are not stored in STL).');
    } else if (format === 'stlcolour') {
      const { blob, count } = await buildColourStlZip(parts, name);
      download(blob, `${slug(name)}-stl-per-colour.zip`);
      toast(`Saved ${count} STL ${count === 1 ? 'file' : 'files'}, one per colour. Load them together as one object in your slicer.`, 5000);
      return;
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
        parts, name, assembly,
        contoursNested: list, svgW: w, svgH: h,
        bom: estimateBom(state.design, currentParams()),
        dxfText: buildDxf(list), svgText: buildSvg(list, w, h)
      });
      download(blob, `${slug(name)}-fabrication.zip`);
    }
    if (threeMf) toast('3MF downloaded. Open it in your slicer, check the parts and colours, then slice.', 7000);
    else toast(`Exported ${format.toUpperCase()} package for “${name}”.`);
  } catch (err) {
    console.error(err);
    toast('Export failed: ' + err.message);
  } finally { objectParts.forEach(p=>p.geometry.dispose()); }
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
  if (file.size > 50 * 1024 * 1024) { toast('File exceeds the 50 MB import limit.'); return; }
  try {
    if (['ttf', 'otf', 'woff'].includes(ext)) {
      if(file.size>MAX_FONT_BYTES)throw Error('Choose a font up to 5 MB.');
      await addUploadedFont(file.name, await file.arrayBuffer());
      return;
    }
    let shapes=null, geos=null;
    if(ext==='svg')shapes=normalizeShapesToHeight(importSvg(await file.text()),state.height);
    else if(ext==='dxf')shapes=normalizeShapesToHeight(importDxf(await file.text()),state.height);
    else if(['png','jpg','jpeg','webp'].includes(ext))shapes=normalizeShapesToHeight(await importRaster(file,$('rasterForeground').value,Number($('rasterThreshold').value)),state.height);
    else if(ext==='stl')geos=[importStl(await file.arrayBuffer())];
    else if(ext==='obj')geos=importObj(await file.text());
    else if(ext==='ply')geos=[importPly(await file.arrayBuffer())];
    else if(ext==='3mf')geos=await import3mf(await file.arrayBuffer());
    else if(ext==='step'||ext==='stp'){
      toast('Loading STEP kernel (first time needs network)…',5000);
      geos=(await importStep(await file.arrayBuffer())).map(validateMesh);
    }else{toast('Unsupported file type: .'+ext);return;}
    if(shapes&&!shapes.length)throw Error('No usable outlines.');
    if(geos&&!geos.length)throw Error('No usable meshes.');
    if(shapes){
      if(shapes.length>128)throw Error('Artwork has too many separate contours. Simplify it first.');
      let points=0;
      for(const shape of shapes){const p=shape.extractPoints(6);const n=p.shape.length+p.holes.reduce((sum,h)=>sum+h.length,0);points+=n;if(n>3000||points>12000)throw Error('Artwork is too detailed for the stability limit. Simplify its paths.');}
    }
    if(geos){
      const triangles=geos.reduce((n,g)=>n+(g.index?.count??g.getAttribute('position').count)/3,0);
      if(triangles>250000||geos.length>128){geos.forEach(g=>g.dispose());throw Error('Model exceeds the safe preview limit (250,000 triangles or 128 parts). Simplify it before importing.');}
    }
    clearTimeout(rebuildTimer);
    state.source={kind:shapes?'shapes':'mesh'};
    state.shapes=shapes;state.importedGeos=geos;
    if(geos&&state.target==='laser')setTarget('printer');
    els.sourceLabel.textContent='Source: '+file.name+' ('+ext.toUpperCase()+')';
    state.targetWidth = null;
    clearLetterEdits(); // imported artwork resets per-letter edits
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
  rebuildTimer = setTimeout(()=>{rebuildTimer=null;rebuild();}, 120);refreshGuide();
}

els.textInput.addEventListener('input', () => {
  if(!validText(els.textInput.value)){els.textInput.value=state.text;toast('Use up to 24 characters and four lines.');return;}
  state.text = els.textInput.value;
  if(state.text.includes('\n')&&state.textLayout.arc){delete state.textLayout.arc;toast('Curved lettering is available for one line; switched to straight text.');}
  syncArcUI();
  state.targetWidth = null; // new words get their natural width first
  clearLetterEdits(); // new text resets per-letter edits
  if (state.source.kind !== 'text') {
    state.source = { kind: 'text' };
    els.sourceLabel.textContent = 'Source: typed text';
  }
  scheduleRebuild(true);
});

for(const id of ['textAlign','lineHeight'])$(id).addEventListener('change',()=>{
  try{state.textLayout=readTextLayout({...state.textLayout,align:$('textAlign').value,lineHeight:Number($('lineHeight').value)});state.targetWidth=null;scheduleRebuild(true);}
  catch(e){toast(e.message);$('textAlign').value=state.textLayout.align;$('lineHeight').value=state.textLayout.lineHeight;}
});

function syncArcUI(){
  const disabled=state.text.includes('\n');
  const angle=state.textLayout.arc||0;
  $('textArc').disabled=disabled;$('textArc').value=angle;$('textArcValue').textContent=angle+'°';
  $('arcReset').disabled=disabled||!angle;
  $('arcHint').textContent=disabled?'Curve is available for a single line of text.':'Drag left for a bowl, right for an arch. Letters rotate along the curve without stretching.';
}
$('textArc').addEventListener('input',()=>{
  if(state.text.includes('\n'))return;
  const arc=Number($('textArc').value);
  state.textLayout=readTextLayout({...state.textLayout,arc});
  state.targetWidth=null;syncArcUI();scheduleRebuild(true);
});
$('arcReset').addEventListener('click',()=>{delete state.textLayout.arc;state.targetWidth=null;syncArcUI();scheduleRebuild(true);});
syncArcUI();

/* --- Step 2 · Size: height, overall width, depth (sliders + typing) --- */
function setHeight(v) {
  state.height = v;
  els.heightRange.value = v;
  els.heightNum.value = v;
  els.heightOut.textContent = `${v} mm`;
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', +b.dataset.height === v));
  state.targetWidth = null; // a height change resets the width override
  if (state.source.kind === 'shapes' && state.shapes) {
    state.shapes = normalizeShapesToHeight(state.shapes, state.height);
  }
  scheduleRebuild(true);
}
els.heightRange.addEventListener('input', () => setHeight(+els.heightRange.value));
els.heightNum.addEventListener('change', () => {
  const v = parseFloat(els.heightNum.value);
  if (v >= 20 && v <= 1000) setHeight(v); else els.heightNum.value = state.height;
});
document.querySelectorAll('.preset-btn').forEach(btn => btn.addEventListener('click', () => {
  els.heightRange.value = btn.dataset.height;
  els.heightRange.dispatchEvent(new Event('input'));
}));

function setDepth(v) {
  state.depth = v;
  els.depthRange.value = v;
  els.depthNum.value = v;
  els.depthOut.textContent = `${v} mm`;
  applyExplode();
  scheduleRebuild();
}
els.depthRange.addEventListener('input', () => setDepth(+els.depthRange.value));
els.depthNum.addEventListener('change', () => {
  const v = parseFloat(els.depthNum.value);
  if (v >= 5 && v <= 500) setDepth(v); else els.depthNum.value = state.depth;
});

function syncWidthUI() {
  const nat = state.naturalWidth;
  const dis = !nat || state.source.kind === 'mesh';
  els.widthRange.disabled = dis;
  els.widthNum.disabled = dis;
  els.widthReset.disabled = dis;
  if (dis) { els.widthOut.textContent = '—'; return; }
  const target = state.targetWidth || nat;
  els.widthRange.min = Math.max(10, Math.floor(nat * 0.4));
  els.widthRange.max = Math.ceil(nat * 2.5);
  if (document.activeElement !== els.widthRange) els.widthRange.value = Math.round(target);
  if (document.activeElement !== els.widthNum) els.widthNum.value = Math.round(target);
  els.widthOut.textContent = `${Math.round(target)} mm · ${Math.round(target / nat * 100)}%`;
}
function widthOutLive(v) {
  if (state.naturalWidth) {
    els.widthOut.textContent = `${Math.round(v)} mm · ${Math.round(v / state.naturalWidth * 100)}%`;
  }
}
els.widthRange.addEventListener('input', () => {
  state.targetWidth = +els.widthRange.value;
  els.widthNum.value = els.widthRange.value;
  widthOutLive(state.targetWidth);
  scheduleRebuild();
});
els.widthRange.addEventListener('change', () => { refitOnRebuild = true; rebuild(); });
els.widthNum.addEventListener('input', () => {
  const v = parseFloat(els.widthNum.value);
  if (v >= 10) { state.targetWidth = v; widthOutLive(v); scheduleRebuild(); }
});
els.widthNum.addEventListener('change', () => {
  const v = parseFloat(els.widthNum.value);
  if (v >= 10) { state.targetWidth = v; refitOnRebuild = true; rebuild(); }
  else syncWidthUI();
});
els.widthReset.addEventListener('click', () => {
  state.targetWidth = null;
  refitOnRebuild = true;
  rebuild();
});
const libFontLoading=new Map();
async function ensureLibFont(value){
 if(fontAdapters.has(value))return;
 if(libFontLoading.has(value))return libFontLoading.get(value);
 const work=(async()=>{
  let bytes;
  if(value.startsWith('lib:')&&BUNDLED.some(f=>f.id===value))bytes=await fetchFont('fonts/'+value.slice(4));
  else if(value.startsWith('gf:')){
   fontCatalog=fontCatalog||await getCatalog();
   const f=fontCatalog.byID.get(value);if(!f)throw Error('Font is not in the pinned catalog.');
   bytes=await fetchFont(OFFLINE_CATALOG.has(value)?'fonts/'+OFFLINE_CATALOG.get(value):upstreamURL(fontCatalog.revision,f.path),f.bytes);
  }else if(value.startsWith('custom:')){
   const row=await getCustom(value);if(!row)throw Error('Custom font missing. Import the original font file on this device.');
   bytes=row.buffer;
  }else throw Error('Font unavailable.');
  cacheFont(value,safeParseFont(bytes));
 })();
 libFontLoading.set(value,work);
 try{await work;}finally{libFontLoading.delete(value);}
}
els.fontSelect.addEventListener('change',async()=>{
 const value=els.fontSelect.value;if(!value||value===activeFont)return;
 const request=++fontRequest;els.fontSelect.value=activeFont;
 $('fontInfo').textContent='Loading selected font…';
 try{
  await ensureLibFont(value);if(request!==fontRequest)return;
  validateFontText(parsedFonts.get(value),state.text);
  activeFont=value;state.targetWidth=null;clearLetterEdits();renderFontOptions();updateFontPreview();scheduleRebuild(true);
 }catch(e){if(request!==fontRequest)return;renderFontOptions();updateFontPreview();toast('Could not load font: '+e.message);}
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
bindExpert('spacingRange', 'spacingOut', v => `${v} mm`, v => { state.spacing = v; state.targetWidth = null; clearLetterEdits(); });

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
/* --- Step 3 · Fabrication target: switching is deliberately loud ---
   the banner restates what the mode does, the viewport presentation
   changes (Laser = flat sheet view face-on, Hybrid = 3D letters plus
   the sheet-layout card, Printer = 3D view), the export button names
   the action, and the affected cards flash so the eye catches it. */
const TARGET_INFO = {
  printer: {
    banner: '3D printer: hollow letters you print, with a back plate and a front cover the light shines through. You get one 3MF file in your colours.',
    flash: 'exportCard'
  },
  laser: {
    banner: 'Laser or CNC: flat letters cut from a sheet. You get an SVG or DXF cut file.',
    flash: 'sheetCard'
  },
  hybrid: {
    banner: 'Hybrid: printed letter walls with laser-cut fronts. You get the 3MF model plus a cut layout for the fronts.',
    flash: 'sheetCard'
  }
};
function flashCard(el) {
  if (!el) return;
  el.classList.remove('flash');
  void el.offsetWidth; // restart the animation on repeat clicks
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 950);
}
function applyGroupVisibility() {
  signGroup.visible = state.target !== 'laser';
  sheetGroup.visible = state.target === 'laser';
  glowGroup.visible = signGroup.visible && state.ledVisible && state.ledIntensity > 0;
}
function setTarget(t) {
  const dimensionalChange=(state.target==='laser')!==(t==='laser') && state.letterEdits.some(e=>Object.keys(e.dimensions||{}).length||letterPlacementFlags(e).nonplanar);
  state.target = t;
  objectEditor.sync();
  document.querySelectorAll('.target-selector .target-btn').forEach(b => b.classList.toggle('active', b.dataset.target === t));
  els.targetBanner.textContent = TARGET_INFO[t].banner;
  // Slice preview simulates print layers — meaningless for sheet work.
  els.sliceCard.hidden = t === 'laser';
  renderEditor();
  // Laser work is 2D: default the export to SVG, which nearly every laser
  // program opens (DXF stays one click away). Hybrid keeps the printer
  // behaviour and format choice.
  if (t === 'laser') els.exportFormat.value = 'svg';
  updateFormatWarning();
  updateExportButton();
  updateNesting();
  applyGroupVisibility();
  applyVisibility();
  if (t === 'laser') setPov('front'); else frameCamera();
  updateBom(state.lastBom);
  flashCard(els[TARGET_INFO[t].flash]);
  flashCard(els.exportCard);
  flashCard(els.targetBanner);
  if(dimensionalChange&&!restoringProject&&state.source.kind!=='mesh')rebuild();else recordProject();
}
// Scoped to the Step 3 selector group: the letter editor's Hollow /
// Solid buttons reuse the .target-btn styling but are NOT targets.
document.querySelectorAll('.target-selector .target-btn').forEach(btn => btn.addEventListener('click', () => setTarget(btn.dataset.target)));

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
    recordProject();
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

els.exportFormat.addEventListener('change', () => {
  updateFormatWarning();
  updateExportButton();
  updateExportPreview();refreshGuide();
});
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

/* ------------------------------------------------------------------ */
/* Quick-start help overlay — auto-shown on the first visit only       */
/* ------------------------------------------------------------------ */

let helpReturnFocus=null;
function openHelp(){helpReturnFocus=document.activeElement;els.helpOverlay.hidden=false;els.helpStart.focus();}
function closeHelp(){if(els.helpOverlay.hidden)return;els.helpOverlay.hidden=true;helpReturnFocus?.focus?.();}
els.helpOverlay.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const f=[...els.helpOverlay.querySelectorAll('button:not([disabled]),a[href]')];if(!f.length)return;const a=f[0],b=f.at(-1);if(e.shiftKey&&document.activeElement===a){e.preventDefault();b.focus();}else if(!e.shiftKey&&document.activeElement===b){e.preventDefault();a.focus();}});
els.helpBtn.addEventListener('click', openHelp);
els.helpClose.addEventListener('click', closeHelp);
els.helpStart.addEventListener('click',()=>{closeHelp();guideController?.start();$('guideAction').focus({preventScroll:true});});
els.helpOverlay.addEventListener('pointerdown', e => { if (e.target === els.helpOverlay) closeHelp(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeHelp(); });
try {
  if (!window.localStorage.getItem('os3d-help-seen')) {
    window.localStorage.setItem('os3d-help-seen', '1');
    openHelp();
  }
} catch { /* storage unavailable (private mode): just skip the auto-show */ }

/* Service worker */
if ('serviceWorker' in navigator) {
  let existingController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(existingController)toast('App update installed. Save your work, then reload to use the new version.',8000);
    existingController=true;
  });
  // The lightweight launcher registers the service worker before WebGL starts.
}

/* Studio navigation */
function setPanel(open){
  document.body.classList.toggle('panel-closed',!open);
  $('panelToggle').setAttribute('aria-expanded',String(open));
  $('panelToggle').textContent=open?'Hide controls':'Design controls';
}
$('panelToggle').addEventListener('click',()=>setPanel(document.body.classList.contains('panel-closed')));
function goToSection(id) {
  setPanel(true);
  if(id==='review'){if(state.target==='laser')id='sheetCard';else{id='exportCard';const details=$('printCheck').closest('details');if(details)details.open=true;}}
  const section = $(id);
  if (!section || section.hidden) return;
  section.scrollIntoView({ block: 'start' });
  const heading = section.matches('h2') ? section : section.querySelector('h2');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}
document.querySelectorAll('[data-section]').forEach(button => {
  button.addEventListener('click', () => goToSection(button.dataset.section));
});
$('quickExport').addEventListener('click', () => goToSection('exportCard'));
$('fitView').addEventListener('click', () => frameCamera());
// The simple layout asks for a refit when the view changes size (panel
// hidden, phone panel folded); it keeps the angle you turned the sign to.
els.viewport.addEventListener('os3d:refit', () => frameCamera(true));
const viewportObserver = new ResizeObserver(resize);
viewportObserver.observe(els.viewport);

/* Editable text projects and local recovery. Imported assets are not embedded. */
const history = createHistory();
let projectReady = false, restoringProject = false;
function currentProject() {
  try { return captureProject(state, activeFont); } catch { return null; }
}
function syncProjectUI() {
  const p = currentProject();
  $('saveProject').disabled = !p || restoringProject;
  $('undoProject').disabled = !p || restoringProject || !history.canUndo;
  $('redoProject').disabled = !p || restoringProject || !history.canRedo;
  $('projectStatus').textContent = p ? 'Editable text project' : 'Imported artwork — project saving unavailable';
}
function recordProject() {
  refreshGuide();
  if (!projectReady || restoringProject) return;
  const p = currentProject();
  if (p) {
    history.push(p);
    try { localStorage.setItem(PROJECT_KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
  } else history.reset();
  syncProjectUI();
}
function rebuild() {
  try{rebuildGeometry();objectEditor.sync();guideBuildFailed=false;recordProject();updateFontPreview();requestRender();refreshGuide();return true;}
  catch(err){guideBuildFailed=true;console.error(err);toast('Design could not be rebuilt: '+err.message,6000);requestRender();refreshGuide();return false;}
}
async function restoreProject(raw, resetHistory = false) {
  const p = readProject(raw);
  restoringProject = true;
  let restored=false;
  syncProjectUI();
  try {
    ++fontRequest;
    await ensureLibFont(p.font);
    if (!fontAdapters.has(p.font)) throw Error('Project font unavailable.');
    validateFontText(parsedFonts.get(p.font),p.text);
    clearTimeout(rebuildTimer);rebuildTimer=null;
    const {format,version,font,target,...settings} = p;
    Object.assign(state,settings);
    state.lighting=readLighting(p.lighting);state.haloGap=p.haloGap??20;state.neonWidth=p.neonWidth??6;state.joinPieces=!!p.joinPieces;
    state.textLayout=p.textLayout||{...DEFAULT_TEXT_LAYOUT};$('textAlign').value=state.textLayout.align;$('lineHeight').value=state.textLayout.lineHeight;syncArcUI();
    state.objects=p.objects||[];state.workplane=p.workplane||{axis:'z',offset:0};objectEditor.deselect();objectEditor.rebuild();
    state.source={kind:'text'}; state.shapes=null; state.importedGeos=null;
    state.letterVis=[]; state.selectedLetter=-1;
    activeFont=font;els.textInput.value=p.text;renderFontOptions();updateFontPreview();
    els.sourceLabel.textContent='Source: typed text';
    for (const [key,range,num,out] of [['height','heightRange','heightNum','heightOut'],['depth','depthRange','depthNum','depthOut'],['wall','wallRange',null,'wallOut'],['baseT','baseRange',null,'baseOut'],['faceT','faceRange',null,'faceOut'],['tolerance','tolRange',null,'tolOut'],['spacing','spacingRange',null,'spacingOut']]) {
      els[range].value=p[key]; if(num) els[num].value=p[key]; els[out].textContent=p[key]+' mm';
    }
    document.querySelectorAll('.preset-btn').forEach(b=>b.classList.toggle('active',+b.dataset.height===p.height));
    for(const [part,id] of [['shell','colorShell'],['base','colorBase'],['face','colorFace']]) els[id].value=p.colors[part];
    els.ledColor.value=p.ledColor; els.ledRange.value=p.ledIntensity; els.ledOut.textContent=Math.round(p.ledIntensity*100)+'%';
    els.sheetW.value=p.sheet.w; els.sheetH.value=p.sheet.h; els.sheetGap.value=p.sheet.gap;
    syncAllColorTriggers(); setTarget(target); refitOnRebuild=true;if(!rebuild())throw Error('Project outline could not be rebuilt.');
    if(resetHistory) history.reset();restored=true;
  } finally { restoringProject=false;if(restored)recordProject();syncProjectUI(); }
}
// Templates replace the current editable design only after explicit selection.
const templateDialog=$('templateDialog');let templateSelection=null,templateFromWelcome=false,templateBusy=false,templateReturnFocus=null;
function renderTemplates(){
 const host=$('templateGallery'),filter=$('templateFilter').value;host.replaceChildren();
 for(const t of TEMPLATES.filter(t=>filter==='all'||t.category===filter)){
  const card=document.createElement('button');card.type='button';card.className='template-card';card.dataset.templateId=t.id;
  card.setAttribute('aria-pressed',String(templateSelection===t.id));
  const visual=document.createElement('span');visual.className='template-art template-'+t.visual;visual.style.setProperty('--sign-face',t.colors.face);visual.style.setProperty('--sign-shell',t.colors.shell);visual.textContent=t.text;visual.setAttribute('aria-hidden','true');
  const title=document.createElement('strong');title.textContent=t.title;
  const category=document.createElement('span');category.className='template-category';category.textContent=t.category;
  const desc=document.createElement('span');desc.className='template-description';desc.textContent=t.description;
  card.append(visual,title,category,desc);card.addEventListener('click',()=>{templateSelection=t.id;for(const c of host.children)c.setAttribute('aria-pressed',String(c.dataset.templateId===t.id));$('templateApply').disabled=false;$('templateStatus').textContent=t.title+' selected. Use template to load it into the editor.';});
  host.append(card);
 }
}
function openTemplates(fromWelcome=false){
 if(templateBusy||templateDialog.open)return;
 templateFromWelcome=fromWelcome;templateReturnFocus=document.activeElement;templateSelection=null;
 $('templateFilter').value='all';$('templateApply').disabled=true;$('templateStatus').textContent='Select a starter design. You can change its text, colours and dimensions.';
 renderTemplates();templateDialog.showModal();$('templateFilter').focus();
}
$('browseTemplates').addEventListener('click',()=>openTemplates());
$('welcomeTemplates').addEventListener('click',()=>{closeHelp();openTemplates(true);});
$('templateFilter').addEventListener('change',()=>{templateSelection=null;$('templateApply').disabled=true;$('templateStatus').textContent='Select a starter design.';renderTemplates();});
$('templateClose').addEventListener('click',()=>{if(!templateBusy)templateDialog.close();});
templateDialog.addEventListener('cancel',e=>{if(templateBusy)e.preventDefault();});
templateDialog.addEventListener('close',()=>{if(templateReturnFocus?.isConnected)templateReturnFocus.focus({preventScroll:true});});
$('templateApply').addEventListener('click',async()=>{
 if(templateBusy||!templateSelection)return;
 if(!projectReady||restoringProject){$('templateStatus').textContent='The editor is loading. Try again when ready.';return;}
 const previous=currentProject();
 if(!previous){$('templateStatus').textContent='This artwork cannot be saved as an editable project. Export it first and start a fresh text design before applying a template.';return;}
 templateBusy=true;$('templateApply').disabled=true;$('templateClose').disabled=true;$('templateFilter').disabled=true;
 for(const c of $('templateGallery').children)c.disabled=true;
 $('templateStatus').textContent='Loading template…';
 try{
  history.push(previous);
  await restoreProject(templateProject(templateSelection));
  if(state.target!=='laser'&&['dxf','svg'].includes(els.exportFormat.value)){els.exportFormat.value='3mf';updateFormatWarning();updateExportButton();updateExportPreview();}
  templateDialog.close();goToSection('design');if(templateFromWelcome)guideController?.start();else refreshGuide();
  toast('Template loaded. Personalize it, or use Undo to return to your previous design.');
 }catch(err){
  try{await restoreProject(previous);}catch(recovery){console.error(recovery);}
  $('templateStatus').textContent='Could not load template: '+err.message;
 }finally{templateBusy=false;$('templateApply').disabled=!templateSelection;$('templateClose').disabled=false;$('templateFilter').disabled=false;for(const c of $('templateGallery').children)c.disabled=false;}
});
$('saveProject').addEventListener('click',()=>{
  const p=currentProject(); if(!p)return;
  download(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}),slug(p.text)+'.os3d');
  toast('Editable project saved. Reopen it in OpenSign3D to make changes. Use Download 3MF for your slicer.', 7000);
});
$('openProject').addEventListener('click',()=>$('projectFile').click());
$('projectFile').addEventListener('change',async e=>{
  const file=e.target.files[0]; e.target.value=''; if(!file)return;
  if(file.size>1024*1024){toast('Project file is too large.');return;}
  try {await restoreProject(JSON.parse(await file.text()),true);toast('Project opened.');} catch(err){toast('Project not opened: '+err.message);}
});
async function stepHistory(direction) {
  if(restoringProject || !currentProject())return;
  recordProject(); const p=history[direction](); if(!p)return;
  try {await restoreProject(p);} catch(err){history[direction==='undo'?'redo':'undo']();syncProjectUI();toast('History restore failed: '+err.message);}
}
$('undoProject').addEventListener('click',()=>stepHistory('undo'));
$('redoProject').addEventListener('click',()=>stepHistory('redo'));
document.addEventListener('keydown',e=>{
  if(e.target.closest?.('input,textarea,select,[contenteditable]') || !(e.ctrlKey||e.metaKey) || e.altKey)return;
  if(e.key.toLowerCase()==='z'){e.preventDefault();stepHistory(e.shiftKey?'redo':'undo');}
  else if(e.key.toLowerCase()==='y'){e.preventDefault();stepHistory('redo');}
});
$('letterToObjects').addEventListener('click',()=>{
  const d=state.design?.letters?.[state.selectedLetter];if(!d)return;
  const keys=PARTS.filter(p=>d.geometries[p]);
  try{objectEditor.importGeometries(keys.map(p=>d.geometries[p]),'Letter',keys.map(p=>({name:(state.letterLabels[state.selectedLetter]||'Letter')+' '+PART_LABEL[p],color:letterColor(state.letterEdits[state.selectedLetter],state.colors,p)})));toast('3D copy created beside the original letter.');}catch(e){toast('Copy failed: '+e.message);}
});
$('quickObjects').addEventListener('click',()=>goToSection('objectsCard'));
$('objectImport').addEventListener('click',()=>$('objectFile').click());
$('objectFile').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;let geos=[];
  try{if(f.size>50*1024*1024)throw Error('File exceeds 50 MB.');const ext=f.name.split('.').pop().toLowerCase();
  if(ext==='stl')geos=[importStl(await f.arrayBuffer())];else if(ext==='obj')geos=importObj(await f.text());else if(ext==='ply')geos=[importPly(await f.arrayBuffer())];else if(ext==='3mf')geos=await import3mf(await f.arrayBuffer());else if(ext==='step'||ext==='stp')geos=(await importStep(await f.arrayBuffer())).map(validateMesh);else throw Error('Choose STL, OBJ, PLY, 3MF or STEP.');
  objectEditor.importGeometries(geos,f.name);toast('3D object imported.');}catch(err){toast('Object import failed: '+err.message);}finally{geos.forEach(g=>g.dispose());}
});
function guideSnapshot(){
  const outline=!!state.design?.contours?.length,mesh=state.source.kind==='mesh'&&!!state.importedGeos?.length;
  const objects=state.objects.length,box=new THREE.Box3(),bed=['bedX','bedY','bedZ'].map(id=>Number($(id).value));
  const invalidBed=bed.some(v=>!Number.isFinite(v)||v<=0);
  const invalidSheet=['sheetW','sheetH','sheetGap'].some((id,i)=>{const v=Number($(id).value);return !Number.isFinite(v)||$(id).value.trim()===''||v<(i===2?0:50);});
  const bounds=[];
  if(outline){box.union(state.design.bounds);for(const d of state.design.letters)for(const g of Object.values(d.geometries))if(g?.boundingBox)bounds.push(g.boundingBox);}
  if(mesh)for(const g of state.importedGeos){if(!g.boundingBox)g.computeBoundingBox();box.union(g.boundingBox);bounds.push(g.boundingBox);}
  if(state.target!=='laser')for(const b of objectEditor.bounds()){box.union(b);bounds.push(b);}
  let oversize=0,overflow=0;
  if(!invalidBed&&state.target!=='laser')for(const b of bounds){const v=b.getSize(new THREE.Vector3());if(!((v.x<=bed[0]&&v.y<=bed[1])||(v.x<=bed[1]&&v.y<=bed[0]))||v.z>bed[2])oversize++;}
  if(outline&&!invalidSheet&&state.target!=='printer')overflow=state.nesting?.overflowCount||0;
  const dimensions=box.isEmpty()?null:box.getSize(new THREE.Vector3()).toArray();
  if(dimensions&&state.target==='laser')dimensions[2]=0;
  const fallbacks=(state.design?.letters||[]).reduce((n,d)=>n+(d.warnings?.length||0),0);
  return {outline,mesh,objects,dimensions,invalidBed,invalidSheet,oversize,overflow,fallbacks,target:state.target,format:els.exportFormat.value,pending:!projectReady||restoringProject||rebuildTimer!==null,failed:guideBuildFailed,
   keys:[[state.source.kind,state.text,activeFont,els.sourceLabel.textContent,outline,mesh,state.objects.map(o=>[o.id,o.kind])],[state.height,state.depth,state.wall,state.baseT,state.faceT,state.tolerance,state.targetWidth,state.spacing,state.textLayout,state.letterEdits,state.objects.map(o=>[o.id,o.position,o.rotation,o.size])],state.target,[state.colors,state.ledColor,state.ledIntensity,state.lighting,state.haloGap,state.neonWidth,state.objects.map(o=>o.color)],[bed,state.sheet,oversize,overflow,fallbacks],els.exportFormat.value]};
}
function refreshGuide(){guideController?.refresh();}
guideController=createGuide({snapshot:guideSnapshot,navigate:goToSection});
/* Boot */
objectEditor.sync();
if(window.matchMedia('(max-width: 900px)').matches)setPanel(false);
els.themeSelect.dispatchEvent(new Event('change'));
setTool('move');
resize();
updateFormatWarning();
updateExportButton();
updateExportPreview();
syncAllColorTriggers();
// A link from the landing page (#text=… or #project=…) opens with those words or that sample.
// Clear it from the address bar so a reload or bookmark starts normally.
const startLink=window.__os3dResumeDraft?null:readDeepLink(location.hash);
if(startLink){try{window.history.replaceState(null,'',location.pathname+location.search);}catch{}}
(async ()=>{
  let draft=null;
  try { if(window.__os3dResumeDraft){const raw=localStorage.getItem(PROJECT_KEY);if(raw)draft=readProject(JSON.parse(raw));} } catch {}
  await initFontLibrary();
  await loadDefaultFont();
  projectReady=true;
  if(draft){try{await restoreProject(draft,true);toast('Previous text design restored.');}catch(err){try{localStorage.setItem(PROJECT_KEY+'-recovery',JSON.stringify(draft));}catch{}toast('Draft not restored; original draft retained: '+err.message);syncProjectUI();return;}}
  else if(startLink?.project){try{await restoreProject(startLink.project,true);toast('Sample opened. Change the words, size and colours to make it yours.',6000);}catch(err){console.error(err);toast('That sample could not be opened, so you have a blank sign instead.',6000);}}
  else if(startLink?.text){els.textInput.value=startLink.text;els.textInput.dispatchEvent(new Event('input'));}
  else if(startLink?.error)toast(startLink.error,6000);
  recordProject();refreshGuide();
})();
requestRender();
