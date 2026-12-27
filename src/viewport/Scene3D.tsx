import { useEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { currentDisplay } from '../state/derived';
import { project } from '../state/project';
import { reducedMotion, stageContext, stageFocus, stageView } from '../state/preview';
import type { PresentPreset, PresentSceneId } from '../state/ui';
import { getPresentBuilder, type PresentBuildResult } from './present-registry';
import { meshObject } from './Viewport3D';
import type {
  LedScene,
  Vec3,
  WeatherScene,
  WiringScene,
  CutPlaneItem,
  StripSample,
  PartsSceneData,
  WallScene,
  BedSceneData,
  ConnectorSceneItem,
  ContextScene,
  ExitMarker,
} from './scene-data';

/**
 * Scene3D — the friendly 3D stage (Wave 7). ONE WebGL canvas exists for
 * the whole app: stages register a plain-data SceneSpec, an
 * IntersectionObserver picks the stage most on screen, and the shared
 * canvas moves into it. Card minis are SVG/CSS — never WebGL — so a
 * step never holds more than one live context. Three.js stays in this
 * lazy chunk (loaded via SceneLazy, exactly like Viewport3D).
 *
 * SceneSpec API (for Wave 8 reuse):
 * - key: cache key — MUST change whenever anything visual changes.
 * - glyphs: glyph indices to draw, or 'all'.
 * - view: camera preset ('front' | 'back' | 'lowback' | 'closeup').
 * - night: dim lights (the container also gets the .night CSS look).
 * - wall: draw a wall plane behind the sign (+ optional halo glow).
 * - shellOpacity / faceLifted / faceOpacity / faceEmissive /
 *   shellEmissive: per-part material behaviour.
 * - ledSets: real LED path points (scene-data.ledScenePoints).
 * - faceDots: points drawn ON the face (night diffusion dots, step C).
 * - wireOut / wiring / weather / cuts / sample: real-data overlays
 *   built by scene-data.ts helpers. Nothing decorative is drawn.
 */
export interface SceneSpec {
  key: string;
  glyphs: number[] | 'all';
  /** Camera preset. Wave 7 values keep their framing; Wave 8 stage
   *  views (§0.2) move the camera only: front = −Y, side = +X,
   *  back = +Y, top = above looking down −Z, bed = top framed on the
   *  sign-as-bed-load, wall = three-quarter pulled back. */
  view:
    | 'front'
    | 'back'
    | 'lowback'
    | 'closeup'
    | 'three-quarter'
    | 'side'
    | 'top'
    | 'bed'
    | 'wall';
  /** Wave 8A parts stage (Steps 5–6): individual KitParts in assembled
   *  positions. When present, glyphs are ignored. Focus / timeline /
   *  night-emissive changes share one buildKey and are applied as
   *  material + visibility writes ONLY (§0.2 focus contract). */
  parts?: PartsSceneData | null;
  /** Key-light intensity scale from the material finish (§5.1). */
  keyLightScale?: number;
  /** Wave 8B §2.3: finish roughness for the whole-glyph stage
   *  (face parts get +0.05, they are diffusers). */
  finishRoughness?: number;
  /** Wave 8C §4.1: environment context scene (wall, optional porch
   *  roof, storytelling light) around the unchanged sign meshes. */
  contextScene?: ContextScene | null;
  /** Wave 8C §4.2/§4.3: per-glyph opacity for the whole-glyph stage
   *  (focus dimming — material writes only, never a rebuild). */
  glyphOpacity?: Record<number, number> | null;
  faceOpacityMap?: Record<number, number> | null;
  /** Wave 8C §4.3: accent ring + drop cable at the real wire hole. */
  exitMarker?: (ExitMarker & { char: string }) | null;
  /** Wave 8C §4.2 remote PSU: an "Indoors" platform slab under the brick. */
  psuPlatform?: boolean;
  /** Wave 8C §6.2: wire cylinders at this opacity (PSU focus: 0.25). */
  wiringOpacity?: number;
  /** Wave 8C §6.2: PSU box dimmed (fuses & wire focus). */
  psuDimmed?: boolean;
  /** Increment to pulse the PSU box (§6.2) / weather markers (§4.1). */
  psuPulseSeq?: number;
  weatherPulseSeq?: number;
  /** Wave 8C §4.2: PSU brick drawn as a coral outline (the
   *  doesn't-fit case — never drawn inside the letter). */
  psuOutline?: boolean;
  /** Wave 8C §6.2: LED strip point layer — ONE InstancedMesh of small
   *  spheres at the real path points (capped in scene-data). */
  stripPoints?: Vec3[] | null;
  /** Wave 8B §2.1: true-scale wall context (door + person silhouettes,
   *  sign centre mounted at wallScene.mountCentreMm). Disables cuts. */
  wallScene?: WallScene | null;
  /** Wave 8B §2.2: bed plate + shelf-packed piece footprint slabs. */
  bedScene?: BedSceneData | null;
  /** Wave 8B §2.4: connector KitParts at assembled positions, drawn
   *  over the whole-glyph sign in the back view. */
  connectors?: { items: ConnectorSceneItem[] } | null;
  /** Increment to pulse the connector parts (§2.4 flush flip). */
  connectorPulseSeq?: number;
  /** Wave 9 — Present my sign: a full presentation scene (room /
   *  storefront) built by the lazy present-scenes module around the
   *  real sign. `buildKey` changes rebuild the room; dark / preset /
   *  spin are in-place writes (mode cross-fade, camera tween, spin
   *  flag) applied by applyPresentUpdate — never a rebuild. */
  present?: {
    buildKey: string;
    scene: PresentSceneId;
    dark: boolean;
    preset: PresentPreset;
    presetSeq: number;
    spin: boolean;
    spinSeq: number;
  } | null;
  /** Parts-stage camera framing override (piece focus bbox). */
  frameBox?: { cx: number; cy: number; radius: number } | null;
  /** Flip the sign over (rotate 180° around the height axis) so the
   *  BACK faces the camera — letters read mirrored, as a real back
   *  view should. For the wiring + weather stages. */
  flipBack?: boolean;
  night?: boolean;
  wall?: { color: string; haloColor?: string } | null;
  shellOpacity?: number;
  faceColor?: string;
  shellColor?: string;
  faceLifted?: boolean;
  /** Lift height override (mm) — the Step 3 inside-letter stage uses
   *  a half lift so the face reads as the letter's own lid, lifted
   *  straight off its footprint (design review 2026-12-22). */
  faceLiftMm?: number;
  faceOpacity?: number;
  faceEmissive?: number;
  shellEmissive?: number;
  ledSets?: Array<{ scene: LedScene; pointSize: number; color: string }>;
  faceDots?: { points: Vec3[]; size: number; color: string } | null;
  wireOut?: { from: Vec3; to: Vec3; diameterMm: number } | null;
  wiring?: WiringScene | null;
  weather?: WeatherScene | null;
  cuts?: CutPlaneItem[] | null;
  depthMm?: number;
  sample?: { sample: StripSample; origin: Vec3; color: string } | null;
}

/* ---------------- single-canvas stage manager ---------------- */

interface Registration {
  el: HTMLDivElement;
  spec: SceneSpec | null;
  ratio: number;
  /** Wave 9: the full-screen Present overlay wins arbitration over
   *  the step stages behind it (they stay "visible" to the IO). */
  priority?: boolean;
}

const registrations = new Map<number, Registration>();
let nextId = 1;

function stageOnScreen(): boolean {
  for (const reg of registrations.values()) if (reg.ratio > 0) return true;
  return false;
}
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let controls: OrbitControls | null = null;
let hemi: THREE.HemisphereLight | null = null;
let sunLight: THREE.DirectionalLight | null = null;
let rimLight: THREE.DirectionalLight | null = null;
/* Wave 9 present-stage state: the built room + the in-place write
 * bookkeeping (mode / preset / spin applied without a rebuild). */
let builtPresent: PresentBuildResult | null = null;
let builtPresentKey: string | null = null;
let builtPresentScene: PresentSceneId | null = null;
let builtPresentDark = false;
let builtPresentPresetSeq = -1;
let builtPresentPreset: PresentPreset = 'three-quarter';
let builtPresentAspect = 0;
let builtPresentSpinSeq = -1;
let presentSpinWanted = false;
let presentUserTouched = false;
let presentTween: {
  t0: number;
  dur: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTg: THREE.Vector3;
  toTg: THREE.Vector3;
} | null = null;
let builtFor: { id: number; key: string } | null = null;
let builtGroup: THREE.Group | null = null;
/* Wave 10 fix round (design review Round 6, root cause H — "glow
 * drawn as shapes, not light"): PRESENT ONLY renders through an
 * EffectComposer with UnrealBloomPass, so a genuinely bright source
 * (the neon tube's HDR core, lit faces, bulbs) blooms the way a
 * camera sees it, instead of sprite discs and spotlight pools
 * faking it. The step stages never touch the composer — their
 * passed frames render exactly as before. Mario authorised the
 * heavier pipeline 2026-12-22 21:24 ET; it lives in this lazy chunk,
 * so the initial bundle is untouched. Threshold 1.1 (linear HDR):
 * only true light sources cross it — faces at ≤1.05 emissive and
 * lit plaster stay under, the tube core (2.3×) blooms hard. */
let composer: EffectComposer | null = null;
let bloomPass: UnrealBloomPass | null = null;
let composerW = 0;
let composerH = 0;
let composerPR = 0;
/* Realism (Mario, 2026-12-22 23:55 — "make the rendering more
 * real life like"): IMAGE-BASED LIGHTING for Present only. A
 * PMREM RoomEnvironment gives every material a real reflection
 * environment — metals (the studio's gold pendants, the greenery
 * brass) stop rendering as flat dark blobs, and ambient light
 * gains the directionality a hemisphere light can't fake. Step
 * stages never get an environment: their passed frames render
 * exactly as before. Intensity is mode-disciplined (0.32 day /
 * 0.12 night) so the IBL lifts materials without washing the
 * night mood the luminance gate measures. */
let envTex: THREE.Texture | null = null;
function ensureEnv(): THREE.Texture | null {
  if (envTex) return envTex;
  if (!renderer) return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return envTex;
  } catch {
    return null;
  }
}

/* Motion (Canva pass 2, §2.3): NEON IGNITION + BREATHE, run on the
 * bloom pass. Ignition fires once per Present ENTRY (a build that
 * follows a non-Present stage): the Canva Neon/Flicker pattern —
 * on 60 ms, off 90, on 120, off 60, then steady, ~530 ms total,
 * never looping. Breathe is the idle state after it: bloom ±3% on
 * a 4 s loop, the sign alive while everything else is still.
 * Reduced motion: ignition becomes a plain 200 ms fade-up and
 * Breathe is off (the doc's designed reduced state). */
let ignitionStart = 0;
const BLOOM_BASE = 0.5;
function ignitionFactor(t: number): number {
  if (reducedMotion) return Math.min(1, t / 200);
  if (t < 60) return 1;
  if (t < 150) return 0.08;
  if (t < 270) return 1;
  if (t < 330) return 0.3;
  return 1;
}

function ensureComposer(): boolean {
  if (composer) return true;
  if (!renderer || !scene || !camera) return false;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(512, 512), BLOOM_BASE, 0.55, 1.1);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    renderer.info.autoReset = false;
    composerW = 0; // force a size sync on first use
    return true;
  } catch {
    composer = null;
    return false;
  }
}

function syncComposerSize(): void {
  if (!composer || !renderer) return;
  const size = new THREE.Vector2();
  renderer.getSize(size);
  const pr = renderer.getPixelRatio();
  if (size.x !== composerW || size.y !== composerH || pr !== composerPR) {
    composer.setPixelRatio(pr);
    composer.setSize(size.x, size.y);
    composerW = size.x;
    composerH = size.y;
    composerPR = pr;
  }
}

/** Render the stage once — through the bloom composer while a
 *  Present scene is on stage, directly otherwise. */
function renderStage(): void {
  if (!renderer || !scene || !camera) return;
  if (builtPresent && ensureComposer() && composer) {
    syncComposerSize();
    if (bloomPass) {
      const now = performance.now();
      const t = now - ignitionStart;
      if (ignitionStart > 0 && t < 600) {
        bloomPass.strength = BLOOM_BASE * ignitionFactor(t);
      } else if (!reducedMotion) {
        bloomPass.strength = BLOOM_BASE * (1 + 0.03 * Math.sin((now / 4000) * Math.PI * 2));
      } else {
        bloomPass.strength = BLOOM_BASE;
      }
    }
    renderer.info.reset();
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}
/* Parts-stage in-place state (§0.2): when the incoming spec's parts
 * buildKey matches what is on stage, focus/timeline/night changes are
 * material + visibility writes on these meshes — no geometry rebuild. */
let builtPartsKey: string | null = null;
let builtPartMeshes = new Map<string, THREE.Mesh>();
let builtVisibleCount = 0;
/* Wave 8B: connector meshes on stage (for the §2.4 pulse), the shell
 * roughness actually applied (debug hook), and the §2.4 pulse state. */
let builtConnectorMeshes: THREE.Mesh[] = [];
let builtShellRoughness: number | null = null;
let builtSpecView: string | null = null;
let connectorPulseSeqSeen = -1;
let connectorPulseStart = 0;
let builtPsuMesh: THREE.Mesh | null = null;
let builtWeatherMeshes: THREE.Mesh[] = [];
let psuPulseSeqSeen = -1;
let psuPulseStart = 0;
let weatherPulseSeqSeen = -1;
let weatherPulseStart = 0;
let lastFrameKey = '';
let raf = 0;
let resizeObs: ResizeObserver | null = null;

function ensureStage(): boolean {
  if (renderer) return true;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return false;
  }
  // Wave 9: shadows on for the presentation scenes. Other stages set
  // no castShadow flags and their lights don't cast, so this costs
  // them nothing.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 4 / 3, 1, 40000);
  camera.up.set(0, 0, 1);
  hemi = new THREE.HemisphereLight(0xffffff, 0xbfd4ea, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.0);
  sun.position.set(220, -260, 420);
  scene.add(sun);
  sunLight = sun;
  const rim = new THREE.DirectionalLight(0x9cc2ff, 0.7);
  rim.position.set(-260, 200, 160);
  scene.add(rim);
  rimLight = rim;
  controls = new OrbitControls(camera, renderer.domElement);
  // Wave 9: any hands-on interaction cancels a camera-preset tween
  // and stops the presentation auto-spin (until re-enabled by chip).
  controls.addEventListener('start', () => {
    presentTween = null;
    presentUserTouched = true;
  });
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.rotateSpeed = 0.85;
  controls.minDistance = 40;
  controls.maxDistance = 6000;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  const loop = () => {
    raf = requestAnimationFrame(loop);
    // §0.5.7: pause rendering while the stage is offscreen or the tab
    // is hidden (the IntersectionObserver ratios drive `stageOnScreen`).
    if (document.hidden || !stageOnScreen()) return;
    if (controls && renderer && scene && camera && builtGroup) {
      // §2.4 connector pulse: opacity 1 → 0.4 → 1 over 600ms after a
      // flush-toggle flip in back view (never started under reduced
      // motion — the seq handler below skips it there).
      if (connectorPulseStart > 0) {
        const t = (performance.now() - connectorPulseStart) / 600;
        const opacity = t >= 1 ? 1 : 1 - 0.6 * Math.sin(Math.PI * t);
        for (const m of builtConnectorMeshes) {
          (m.material as THREE.MeshStandardMaterial).opacity = opacity;
        }
        if (t >= 1) connectorPulseStart = 0;
      }
      if (psuPulseStart > 0 && builtPsuMesh) {
        const t = (performance.now() - psuPulseStart) / 600;
        const opacity = t >= 1 ? 1 : 1 - 0.6 * Math.sin(Math.PI * t);
        (builtPsuMesh.material as THREE.MeshStandardMaterial).opacity = opacity;
        if (t >= 1) psuPulseStart = 0;
      }
      if (weatherPulseStart > 0) {
        const t = (performance.now() - weatherPulseStart) / 1000;
        const opacity = t >= 1 ? 1 : 1 - 0.6 * Math.sin(Math.PI * t);
        for (const m of builtWeatherMeshes) {
          (m.material as THREE.MeshStandardMaterial).opacity = opacity;
        }
        if (t >= 1) weatherPulseStart = 0;
      }
      // Wave 9: camera-preset tween (ease in-out, ~0.8s) + the
      // presentation auto-spin gate (stops on first touch / tween).
      if (presentTween) {
        const t = Math.min(1, (performance.now() - presentTween.t0) / presentTween.dur);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        camera.position.lerpVectors(presentTween.fromPos, presentTween.toPos, e);
        controls.target.lerpVectors(presentTween.fromTg, presentTween.toTg, e);
        if (t >= 1) presentTween = null;
      }
      controls.autoRotate =
        !!builtPresent && presentSpinWanted && !presentUserTouched && !presentTween;
      controls.autoRotateSpeed = 0.7;
      controls.update();
      renderStage();
    }
  };
  loop();
  return true;
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.DirectionalLight) obj.shadow.dispose();
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
      const like = obj as THREE.Mesh;
      like.geometry?.dispose();
      const m = like.material as THREE.Material | THREE.Material[];
      (Array.isArray(m) ? m : [m]).forEach((x) => {
        const std = x as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.emissiveMap?.dispose();
        x.dispose();
      });
    }
  });
  builtPresent = null;
  builtPresentKey = null;
  builtPresentScene = null;
  presentTween = null;
  builtPartMeshes = new Map();
  builtPartsKey = null;
  builtConnectorMeshes = [];
  connectorPulseStart = 0;
  builtPsuMesh = null;
  builtWeatherMeshes = [];
  psuPulseStart = 0;
  weatherPulseStart = 0;
}

function cylinderBetween(a: Vec3, b: Vec3, radius: number, color: string, opacity = 1): THREE.Mesh {
  const va = new THREE.Vector3(a.x, a.y, a.z);
  const vb = new THREE.Vector3(b.x, b.y, b.z);
  const dir = vb.clone().sub(va);
  const len = Math.max(dir.length(), 0.001);
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.55,
    transparent: opacity < 1,
    opacity,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(va).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/** Camera direction per view preset (§0.2 — presets move the camera
 *  only). Kernel space: x = width, y = height, z = depth, viewer at −Y. */
function viewDir(view: SceneSpec['view']): THREE.Vector3 {
  switch (view) {
    case 'front':
      return new THREE.Vector3(0, -1, 0.3);
    case 'side':
      return new THREE.Vector3(1, 0, 0.28);
    case 'top':
    case 'bed':
      return new THREE.Vector3(0, -0.1, 1);
    case 'wall':
      // Wave 9 design-review fix (wave8b REDO): the wall context is
      // an ELEVATION — near-frontal at standing eye height (a whisper
      // of angle + height so the shapes keep a hint of depth), never
      // the ~50° look-down that read as a floor with decals on it.
      return new THREE.Vector3(0.1, -1, 0.13);
    case 'three-quarter':
      return new THREE.Vector3(0.35, -1, 0.52);
    case 'back':
      return new THREE.Vector3(-0.35, 1, 0.52);
    case 'lowback':
      return new THREE.Vector3(0.55, 0.9, 0.38);
    case 'closeup':
      return new THREE.Vector3(0.3, -1, 0.38);
  }
}

function frameKeyFor(spec: SceneSpec): string {
  const fb = spec.frameBox ?? spec.parts?.frameBox ?? null;
  return `${spec.view}|${fb ? `${Math.round(fb.cx)},${Math.round(fb.cy)},${Math.round(fb.radius)}` : ''}`;
}

/** Frame a built root group (shared by the build path and the parts
 *  in-place update path): target = framed centre (or the spec's
 *  frameBox override), camera on the view preset's direction. */
function frameOn(root: THREE.Object3D, spec: SceneSpec): void {
  if (!camera || !controls) return;
  const frameBox = new THREE.Box3();
  root.updateMatrixWorld(true);
  for (const child of root.children) {
    if (child.userData.noFrame) continue;
    frameBox.union(new THREE.Box3().setFromObject(child));
  }
  if (frameBox.isEmpty()) return;
  const centre = new THREE.Vector3();
  frameBox.getCenter(centre);
  const size = new THREE.Vector3();
  frameBox.getSize(size);
  let radius = Math.max(size.x, size.y, size.z) * 0.72 + 40;
  const fb = spec.frameBox ?? spec.parts?.frameBox ?? null;
  if (fb) {
    centre.set(fb.cx, fb.cy, centre.z);
    radius = Math.max(fb.radius, 24) * 1.15 + 30;
  }
  controls.target.copy(centre);
  const dist =
    radius *
    (spec.view === 'closeup' ? 1.45 : spec.view === 'wall' ? 1.85 : spec.view === 'bed' ? 1.9 : 2.1);
  camera.position.copy(centre).addScaledVector(viewDir(spec.view).normalize(), dist);
  camera.near = Math.max(1, radius / 60);
  camera.far = radius * 40;
  camera.updateProjectionMatrix();
  controls.update();
}

/** Parts-stage in-place update (§0.2 focus contract): material,
 *  visibility, position and light writes ONLY on the meshes already
 *  on stage — no geometry rebuild, no kernel, no signal writes. */
function applyPartsUpdate(spec: SceneSpec): boolean {
  const pd = spec.parts;
  if (!pd || !builtGroup || builtPartMeshes.size === 0) return false;
  let visible = 0;
  for (const item of pd.items) {
    const mesh = builtPartMeshes.get(item.id);
    const st = pd.states[item.id];
    if (!mesh || !st) continue;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mesh.visible = st.visible;
    if (st.visible) visible++;
    mat.opacity = st.opacity;
    const transparent = st.opacity < 1;
    if (mat.transparent !== transparent) {
      // Toggling `transparent` after first render only takes effect
      // with a program update (three.js) — without this the focus
      // dimming silently never appears.
      mat.transparent = transparent;
      mat.needsUpdate = true;
    }
    mat.emissiveIntensity = st.emissiveIntensity;
    mesh.position.z = st.dropZ + st.liftZ;
  }
  builtVisibleCount = visible;
  if (hemi) hemi.intensity = spec.night ? 0.3 : 1.15;
  if (sunLight) sunLight.intensity = 2.0 * (spec.keyLightScale ?? 1);
  const fk = frameKeyFor(spec);
  if (fk !== lastFrameKey) {
    frameOn(builtGroup, spec);
    lastFrameKey = fk;
  }
  return true;
}

/** Prototype space (metres, Y-up, camera +z) → stage space (Z-up,
 *  viewer at −Y): (x, y, z) → (x, −z, y). Matches the rotation the
 *  present builders put on their root group. */
function presentToStage(v: [number, number, number]): THREE.Vector3 {
  return new THREE.Vector3(v[0], -v[2], v[1]);
}

/** Move the shared camera to a present preset — instantly on build /
 *  under reduced motion, otherwise an ~0.8s eased tween. Portrait
 *  framing rule (spec §4): FOV 68 + 1.3× pull-back under aspect 1. */
function applyPresentCamera(preset: PresentPreset, snap: boolean): void {
  if (!builtPresent || !camera || !controls) return;
  builtPresentPreset = preset;
  builtPresentAspect = camera.aspect || 1;
  /* Per-mode framing (design review Round 3): bright states may
   * carry their own preset set (presetsBright) — the dark set is
   * the default and stays byte-for-byte the framing earlier rounds
   * passed. */
  const activePresets =
    builtPresentDark === false && builtPresent.presetsBright
      ? builtPresent.presetsBright
      : builtPresent.presets;
  const pr = activePresets[preset];
  const target = presentToStage(pr.target);
  const pos = presentToStage(pr.pos);
  const aspect = camera.aspect || 1;
  /* Spec camera rule: portrait FOV 68, landscape 42. (An earlier
   * 50/38 experiment fought the stale-FOV sync and lost — every
   * scene preset in present-scenes.ts was tuned by screenshot at
   * 68/42, so the FOV is part of the framing contract.) */
  camera.fov = aspect < 1 ? 68 : 42;
  camera.near = 0.05;
  camera.far = 300;
  camera.updateProjectionMatrix();
  /* One scale for every stage shape: the presets are authored
   * against the overlay's phone stage (aspect ≈ 0.87, half-HFOV
   * tan ≈ 0.587, where the scale is 1). A taller canvas pulls the
   * camera back, a wider one pushes it out — the subject keeps its
   * designed frame share everywhere (design review §A). */
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect;
  const scale = THREE.MathUtils.clamp(0.587 / tanH, 0.55, 2.4);
  const finalPos = target.clone().add(pos.sub(target).multiplyScalar(scale));
  if (snap || reducedMotion) {
    presentTween = null;
    camera.position.copy(finalPos);
    controls.target.copy(target);
    controls.update();
  } else {
    presentTween = {
      t0: performance.now(),
      dur: 800,
      fromPos: camera.position.clone(),
      toPos: finalPos,
      fromTg: controls.target.clone(),
      toTg: target,
    };
  }
}

/** Present in-place update: mode cross-fade, preset tween, spin
 *  flag — material/light/camera writes only, never a rebuild. */
function applyPresentUpdate(spec: SceneSpec): void {
  const P = spec.present;
  if (!P || !builtPresent || builtPresentKey !== P.buildKey) return;
  if (P.dark !== builtPresentDark) {
    builtPresentDark = P.dark;
    builtPresent.applyMode(P.dark);
    if (scene) {
      scene.background = new THREE.Color(P.dark ? builtPresent.bg.dark : builtPresent.bg.bright);
      scene.environmentIntensity = P.dark ? 0.12 : 0.32;
    }
    if (builtPresent.presetsBright) {
      // The mode change is also a framing change in this scene —
      // tween the current preset to the new mode's framing.
      applyPresentCamera(P.preset, false);
    }
  }
  if (P.spinSeq !== builtPresentSpinSeq) {
    builtPresentSpinSeq = P.spinSeq;
    presentUserTouched = false;
  }
  presentSpinWanted = P.spin;
  if (P.presetSeq !== builtPresentPresetSeq) {
    builtPresentPresetSeq = P.presetSeq;
    applyPresentCamera(P.preset, false);
  }
  /* The canvas reaches its overlay box asynchronously (move +
   * resize land after the build snap), so the aspect the snap was
   * computed with can be stale — when it drifts, re-apply the
   * current preset with the true aspect. applyPresentCamera owns
   * the FOV (50 portrait / 38 landscape); nothing else sets it. */
  if (camera && Math.abs((camera.aspect || 1) - builtPresentAspect) > 0.02) {
    applyPresentCamera(builtPresentPreset, true);
  }
}

/** Build the presentation scene via the lazy builders module. The
 *  stage's own lights step aside (the scene carries its own), tone
 *  mapping switches to the prototype's ACES look, and the camera
 *  snaps to the current preset. */
function buildPresentRoot(spec: SceneSpec): THREE.Group | null {
  const P = spec.present!;
  const builder = getPresentBuilder();
  const wasPresent = builtPresent !== null;
  const built = builder ? builder(P.scene) : null;
  if (!built) return null;
  /* Ignition only on ENTRY (from a step stage), not on scene
   * switches inside Present — one hero motion per view (P2);
   * the switch already has its dissolve. */
  if (!wasPresent) ignitionStart = performance.now();
  builtPresent = built;
  builtPresentKey = P.buildKey;
  builtPresentScene = P.scene;
  builtPresentDark = P.dark;
  builtPresentPresetSeq = P.presetSeq;
  builtPresentSpinSeq = P.spinSeq;
  presentSpinWanted = P.spin;
  presentUserTouched = false;
  presentTween = null;
  if (renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Wave 10 warm grade: a touch more exposure inside Present
    // only — buildGroup restores NoToneMapping/1.0 for the steps.
    renderer.toneMappingExposure = 1.1;
  }
  if (scene) {
    scene.background = new THREE.Color(P.dark ? built.bg.dark : built.bg.bright);
    scene.environment = ensureEnv();
    scene.environmentIntensity = P.dark ? 0.12 : 0.32;
  }
  built.applyMode(P.dark);
  if (hemi) hemi.intensity = 0;
  if (sunLight) sunLight.intensity = 0;
  if (rimLight) rimLight.intensity = 0;
  if (controls) {
    controls.minDistance = 0.3;
    controls.maxDistance = 45;
    controls.autoRotate = false;
  }
  applyPresentCamera(P.preset, true);
  builtVisibleCount = currentDisplay.value?.length ?? 0;
  builtSpecView = spec.view;
  return built.group;
}

function buildGroup(spec: SceneSpec): THREE.Group | null {
  const display = currentDisplay.value;
  if (!scene) return null;
  if (!spec.parts && !display) return null;
  // Leaving (or entering) Present restores the shared stage defaults;
  // the present path re-applies its own below.
  if (renderer) {
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.info.autoReset = true; // the composer path re-disables it
  }
  if (scene) {
    scene.background = null;
    scene.environment = null; // IBL is Present-only (see ensureEnv)
  }
  if (controls) {
    controls.autoRotate = false;
    controls.minDistance = 40;
    controls.maxDistance = 6000;
  }
  if (spec.present) return buildPresentRoot(spec);
  if (camera && camera.fov !== 42) {
    camera.fov = 42;
    camera.updateProjectionMatrix();
  }
  const colors = project.value.colors;
  const group = new THREE.Group();
  const wanted = display
    ? Array.isArray(spec.glyphs)
      ? display.filter((g) => (spec.glyphs as number[]).includes(g.glyphIndex))
      : display
    : [];
  const box = new THREE.Box3();
  /* Wave 9 design-review fix (wave8b REDO): the wall context stands
   * UP. Sign + door + person + wall rotate 90° about X into a true
   * elevation — in the glyph plane the same shapes rendered as a
   * floor with decals lying on it. The glyph-space bbox below is
   * computed from local geometry so the §2.1 layout math (door /
   * person placement) still works in glyph coordinates. */
  const wallStand = spec.wallScene ? new THREE.Group() : null;
  if (wallStand) {
    wallStand.rotation.x = Math.PI / 2;
    group.add(wallStand);
    group.updateMatrixWorld(true);
  }
  const signParent: THREE.Object3D = wallStand ?? group;
  const add = (obj: THREE.Object3D) => {
    signParent.add(obj);
    obj.updateMatrixWorld(true);
    if (wallStand && obj instanceof THREE.Mesh) {
      obj.geometry.computeBoundingBox();
      const lb = obj.geometry.boundingBox!.clone();
      lb.translate(obj.position);
      box.union(lb);
    } else {
      box.union(new THREE.Box3().setFromObject(obj));
    }
  };

  if (spec.parts) {
    // ---- Wave 8A parts stage: KitParts in assembled positions ----
    const pd = spec.parts;
    builtPartMeshes = new Map();
    // Sign-space bounds, for the night glow texture's UV mapping.
    const bounds = new THREE.Box3();
    for (const item of pd.items) {
      const obj = meshObject(item.mesh, item.color, 1);
      if (!obj) continue;
      obj.position.set(item.glyphMin[0], item.glyphMin[1], 0);
      obj.updateMatrixWorld(true);
      bounds.union(new THREE.Box3().setFromObject(obj));
    }
    const glowTex = pd.glowCanvas ? new THREE.CanvasTexture(pd.glowCanvas) : null;
    const bSize = new THREE.Vector3();
    bounds.getSize(bSize);
    for (const item of pd.items) {
      const st = pd.states[item.id];
      if (!st) continue;
      const obj = meshObject(item.mesh, item.color, st.opacity, {
        emissive: item.emissiveColor,
        emissiveIntensity: st.emissiveIntensity,
      });
      if (!obj) continue;
      const mat = obj.material as THREE.MeshStandardMaterial;
      mat.roughness = item.roughness;
      obj.position.set(item.glyphMin[0], item.glyphMin[1], st.dropZ + st.liftZ);
      obj.visible = st.visible;
      obj.userData.partId = item.id;
      if (glowTex && item.role === 'face' && bSize.x > 0 && bSize.y > 0) {
        // Sign-space planar UVs so one canvas texture (drawn at the
        // real LED pitch) lands consistently across every face part.
        const pos = obj.geometry.getAttribute('position');
        const uv = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          uv[i * 2] = (pos.getX(i) + item.glyphMin[0] - bounds.min.x) / bSize.x;
          uv[i * 2 + 1] = (pos.getY(i) + item.glyphMin[1] - bounds.min.y) / bSize.y;
        }
        obj.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        mat.emissiveMap = glowTex;
        mat.needsUpdate = true;
      }
      builtPartMeshes.set(item.id, obj);
      add(obj);
    }
    builtPartsKey = pd.buildKey;
    builtVisibleCount = pd.items.filter((i) => pd.states[i.id]?.visible).length;
    if (group.children.length === 0) return null;
    if (pd.haloLight) {
      // §5.1 halo: wall plane behind the sign + a warm point light
      // behind the sign centre, so the wall catches a light pool.
      const centre = new THREE.Vector3();
      box.getCenter(centre);
      const size = new THREE.Vector3();
      box.getSize(size);
      const wall = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x * 1.7 + 80, size.y * 1.9 + 80),
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#8A97A5'), roughness: 0.95 }),
      );
      wall.position.set(centre.x, centre.y, -8);
      wall.userData.noFrame = true;
      group.add(wall);
      const halo = new THREE.PointLight(0xffd9a0, 2.2, 0, 0);
      halo.position.set(centre.x, centre.y, -40);
      group.add(halo);
    }
  } else
  for (const glyph of wanted) {
    const gOp = spec.glyphOpacity?.[glyph.glyphIndex] ?? 1;
    const base = meshObject(glyph.base, colors.base, gOp);
    if (base) {
      if (spec.finishRoughness != null) {
        (base.material as THREE.MeshStandardMaterial).roughness = spec.finishRoughness;
      }
      base.position.set(glyph.minX, glyph.minY, 0);
      add(base);
    }
    const shell = meshObject(glyph.shell, spec.shellColor ?? colors.shell, (spec.shellOpacity ?? 1) * gOp, {
      emissive: spec.shellColor ?? colors.shell,
      emissiveIntensity: spec.shellEmissive ?? 0,
    });
    if (shell) {
      if (spec.finishRoughness != null) {
        (shell.material as THREE.MeshStandardMaterial).roughness = spec.finishRoughness;
        builtShellRoughness = spec.finishRoughness;
      }
      shell.position.set(glyph.minX, glyph.minY, 0);
      add(shell);
    }
    const faceO = (spec.faceOpacityMap?.[glyph.glyphIndex] ?? spec.faceOpacity ?? 1) * gOp;
    const face = meshObject(glyph.face, spec.faceColor ?? colors.face, faceO, {
      emissive: spec.faceColor ?? colors.face,
      emissiveIntensity: spec.faceEmissive ?? 0,
    });
    if (face) {
      if (spec.finishRoughness != null) {
        // §2.3: the face is a diffuser — roughness + 0.05.
        (face.material as THREE.MeshStandardMaterial).roughness = spec.finishRoughness + 0.05;
      }
      face.position.set(glyph.minX, glyph.minY, spec.faceLifted ? (spec.faceLiftMm ?? 34) : 0);
      add(face);
    }
  }

  /* ---- Wave 8B §2.1: wall context (door + person at true heights) ---- */
  if (spec.wallScene && !box.isEmpty()) {
    const ws = spec.wallScene;
    const signCy = (box.min.y + box.max.y) / 2;
    const floorY = signCy - ws.mountCentreMm;
    const flatMat = (color: string) =>
      new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.95 });
    // Door slab: plain rectangle + handle dot, left of the sign.
    const doorX1 = box.min.x - 140;
    const doorShape = new THREE.Shape();
    doorShape.moveTo(doorX1 - ws.doorW, floorY);
    doorShape.lineTo(doorX1, floorY);
    doorShape.lineTo(doorX1, floorY + ws.doorH);
    doorShape.lineTo(doorX1 - ws.doorW, floorY + ws.doorH);
    doorShape.closePath();
    const door = new THREE.Mesh(new THREE.ShapeGeometry(doorShape), flatMat('#D3C9B2'));
    door.position.z = -6;
    signParent.add(door);
    const doorEdge = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(doorX1 - ws.doorW, floorY, 0),
        new THREE.Vector3(doorX1, floorY, 0),
        new THREE.Vector3(doorX1, floorY + ws.doorH, 0),
        new THREE.Vector3(doorX1 - ws.doorW, floorY + ws.doorH, 0),
      ]),
      new THREE.LineBasicMaterial({ color: new THREE.Color('#8A939C') }),
    );
    doorEdge.position.z = -5;
    signParent.add(doorEdge);
    const handle = new THREE.Mesh(new THREE.CircleGeometry(22, 20), flatMat('#5B6670'));
    handle.position.set(doorX1 - 74, floorY + ws.doorH / 2, -5);
    signParent.add(handle);
    /* Contact shadow (design review Round 2): the sign's own
     * silhouette, offset down-right onto the wall — in this flat
     * elevation a pale-faced sign on a cream wall otherwise reads
     * as a semi-transparent watermark instead of a solid object.
     * The glyphs themselves keep the exact opacity and colours of
     * the "Just the sign" view; the shadow is what grounds them. */
    const shadowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#2E3844'),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    signParent.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry && obj !== door && obj !== handle) {
        const sh = new THREE.Mesh(obj.geometry, shadowMat);
        sh.position.set(obj.position.x + 18, obj.position.y - 18, -4);
        sh.userData.noFrame = true;
        signParent.add(sh);
      }
    });
    // Person silhouette: capsule body + circle head, right of the sign.
    const personCx = box.max.x + 140 + ws.personW / 2;
    const headR = 125;
    const bodyTop = ws.personH - headR * 2;
    const body = new THREE.Shape();
    body.moveTo(-ws.personW / 2, 0);
    body.lineTo(-ws.personW / 2, bodyTop - ws.personW / 2);
    body.absarc(0, bodyTop - ws.personW / 2, ws.personW / 2, Math.PI, 0, true);
    body.lineTo(ws.personW / 2, 0);
    body.closePath();
    const bodyMesh = new THREE.Mesh(new THREE.ShapeGeometry(body), flatMat('#8A939C'));
    bodyMesh.position.set(personCx, floorY, -6);
    signParent.add(bodyMesh);
    const head = new THREE.Mesh(new THREE.CircleGeometry(headR, 24), flatMat('#8A939C'));
    head.position.set(personCx, floorY + ws.personH - headR, -6);
    signParent.add(head);
    // Floor strip + the wall itself, sized from the whole scene.
    const minX = Math.min(box.min.x, doorX1 - ws.doorW);
    const maxX = Math.max(box.max.x, personCx + ws.personW / 2);
    const topY = Math.max(box.max.y, floorY + ws.doorH, floorY + ws.personH);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(maxX - minX, 110),
      flatMat('#B8A888'),
    );
    floor.position.set((minX + maxX) / 2, floorY - 55, -7);
    signParent.add(floor);
    /* Wall value (design review Round 4, third round on this
     * defect): the wall drops a FULL step — cream #EDE3D0 → warm
     * sand #D9C49E — so the sign's real face colour (#FFF6E0)
     * separates from it by value, the way the same sign separates
     * from the bakery brick in Present. The glyphs keep the exact
     * materials of the "Just the sign" view; it is the WALL that
     * was the same colour as the product. */
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry((maxX - minX) * 1.08 + 80, topY - (floorY - 110) + 80),
      flatMat('#D9C49E'),
    );
    wall.position.set((minX + maxX) / 2, (topY + floorY - 110) / 2, -8);
    wall.userData.noFrame = true;
    signParent.add(wall);
    /* Frontal fill (design review Round 3): in this rotated
     * elevation the glyph solids' camera-facing surfaces catch
     * only the stage hemisphere's ground bounce, so the sign
     * rendered at half strength — pale, desaturated grey — while
     * the door/person flats lit normally. One fill light on the
     * camera's side of the scene lights exactly the surfaces the
     * camera sees; the glyphs keep the exact opacity and colours
     * of the "Just the sign" view (the Round 2 contact shadow
     * above stays — it grounds them). Round 5: the fill drops
     * from 2.2 to 1.5 — at 2.2 it blew the cream face past its
     * real colour toward white (the critic: "a fill that washed
     * it further"); the deepened wall now carries the separation,
     * so the fill only has to restore saturation, not contrast. */
    signParent.updateWorldMatrix(true, false);
    const fillCentre = signParent.localToWorld(
      new THREE.Vector3((minX + maxX) / 2, (topY + floorY - 110) / 2, 0),
    );
    const fill = new THREE.DirectionalLight(0xfff4e0, 1.5);
    fill.position.copy(fillCentre).add(new THREE.Vector3(0, -2600, 1100));
    fill.target.position.copy(fillCentre);
    group.add(fill);
    group.add(fill.target);
  }

  /* ---- Wave 8C §4.1: environment context (wall + porch roof) ---- */
  if (spec.contextScene && !box.isEmpty()) {
    const cs = spec.contextScene;
    const signCy = (box.min.y + box.max.y) / 2;
    const floorY = signCy - 1500;
    const centre = new THREE.Vector3();
    box.getCenter(centre);
    const size = new THREE.Vector3();
    box.getSize(size);
    const wallColor = new THREE.Color(0xefe9dd).multiplyScalar(cs.wallMul);
    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.95 });
    const wallW = size.x + 700;
    const wallTop = floorY + 2750;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(wallW, wallTop - (floorY - 110)), wallMat);
    wall.position.set(centre.x, (wallTop + floorY - 110) / 2, -8);
    wall.userData.noFrame = true;
    group.add(wall);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(wallW, 110),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(0xb8a888).multiplyScalar(cs.wallMul), roughness: 1 }),
    );
    floor.position.set(centre.x, floorY - 55, -7);
    // The floor sits 1,500mm below the sign centre — scenery, not
    // framing (the porch roof IS framed: it is the sheltered story).
    floor.userData.noFrame = true;
    group.add(floor);
    if (cs.roof) {
      // Porch roof slab: 600mm out from the wall, at 2,600mm height.
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(size.x + 260, 26, 600),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(0x8a6f4d), roughness: 0.9 }),
      );
      roof.position.set(centre.x, floorY + 2600, 284);
      // Scenery, not framing: at its true 2,600mm height the roof
      // would shrink the sign to a speck in frame (the §4.1 sheltered
      // story is the dry sign + edge rain; the roof shows on orbit).
      roof.userData.noFrame = true;
      group.add(roof);
    }
  }

  /* ---- Wave 8B §2.2: bed plate + piece footprint slabs ---- */
  if (spec.bedScene) {
    const bs = spec.bedScene;
    const bedGroup = new THREE.Group();
    const band = new THREE.Mesh(
      new THREE.PlaneGeometry(bs.bedX, bs.bedY),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#DFE5EB'), roughness: 1 }),
    );
    band.position.set(bs.bedX / 2, bs.bedY / 2, -1);
    bedGroup.add(band);
    const usablePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(bs.usableX, bs.usableY),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#F7F9FB'), roughness: 1 }),
    );
    usablePlane.position.set(bs.margin + bs.usableX / 2, bs.margin + bs.usableY / 2, 0);
    bedGroup.add(usablePlane);
    const rectPoints = (x0: number, y0: number, x1: number, y1: number, z: number) =>
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x0, y0, z),
        new THREE.Vector3(x1, y0, z),
        new THREE.Vector3(x1, y1, z),
        new THREE.Vector3(x0, y1, z),
      ]);
    const fullOutline = new THREE.LineLoop(
      rectPoints(0, 0, bs.bedX, bs.bedY, 0.6),
      new THREE.LineDashedMaterial({ color: new THREE.Color('#71808E'), dashSize: 14, gapSize: 9 }),
    );
    fullOutline.computeLineDistances();
    bedGroup.add(fullOutline);
    bedGroup.add(
      new THREE.LineLoop(
        rectPoints(bs.margin, bs.margin, bs.margin + bs.usableX, bs.margin + bs.usableY, 0.6),
        new THREE.LineBasicMaterial({ color: new THREE.Color('#2E7CF6') }),
      ),
    );
    for (const slab of bs.slabs) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(slab.w, slab.h, 6),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(slab.color), roughness: 0.6 }),
      );
      m.position.set(bs.margin + slab.x + slab.w / 2, bs.margin + slab.y + slab.h / 2, 3);
      bedGroup.add(m);
    }
    add(bedGroup);
  }

  /* ---- Wave 8B §2.4: connector parts over the whole-glyph sign ---- */
  if (spec.connectors) {
    builtConnectorMeshes = [];
    for (const item of spec.connectors.items) {
      const obj = meshObject(item.mesh, item.color, 1);
      if (!obj) continue;
      (obj.material as THREE.MeshStandardMaterial).transparent = true;
      // Assembled position (glyphMin offset, never preRotZ) with one
      // presentation nudge: −4mm in z puts the part ON the back face
      // instead of buried inside the whole (unsplit) glyph solid —
      // the same kind of offset as the faces-lift pose.
      obj.position.set(item.glyphMin[0], item.glyphMin[1], -4);
      builtConnectorMeshes.push(obj);
      add(obj);
    }
  }
  if (group.children.length === 0) return null;

  // Wall behind the sign (z = −8) + optional halo glow wash on it.
  if (spec.wall) {
    const size = new THREE.Vector3();
    box.getSize(size);
    const centre = new THREE.Vector3();
    box.getCenter(centre);
    const wallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.wall.color),
      roughness: 0.95,
    });
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(size.x * 1.7 + 80, size.y * 1.9 + 80),
      wallMat,
    );
    wall.position.set(centre.x, centre.y, -8);
    wall.userData.noFrame = true;
    group.add(wall);
    if (spec.wall.haloColor) {
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x * 1.45 + 50, size.y * 1.6 + 50),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(spec.wall.haloColor),
          transparent: true,
          opacity: spec.night ? 0.55 : 0.3,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.position.set(centre.x, centre.y, -5);
      glow.userData.noFrame = true;
      group.add(glow);
    }
  }

  for (const set of spec.ledSets ?? []) {
    if (set.scene.points.length === 0) continue;
    const arr = new Float32Array(set.scene.points.length * 3);
    set.scene.points.forEach((p, i) => {
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(set.color),
      size: set.pointSize,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.95,
    });
    group.add(new THREE.Points(geo, mat));
  }

  if (spec.faceDots && spec.faceDots.points.length > 0) {
    const arr = new Float32Array(spec.faceDots.points.length * 3);
    spec.faceDots.points.forEach((p, i) => {
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    group.add(
      new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          color: new THREE.Color(spec.faceDots.color),
          size: spec.faceDots.size,
          sizeAttenuation: true,
          transparent: true,
          opacity: 0.85,
        }),
      ),
    );
  }

  if (spec.wireOut) {
    group.add(
      cylinderBetween(spec.wireOut.from, spec.wireOut.to, Math.max(1.4, spec.wireOut.diameterMm / 2.5), '#1FA97A'),
    );
  }

  if (spec.wiring) {
    const { psu, runs } = spec.wiring;
    const psuMesh = new THREE.Mesh(
      new THREE.BoxGeometry(psu.dims[0], psu.dims[1], psu.dims[2]),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#33475B'), roughness: 0.6 }),
    );
    psuMesh.position.set(psu.centre.x, psu.centre.y, psu.centre.z);
    if (spec.psuOutline) {
      const m = psuMesh.material as THREE.MeshStandardMaterial;
      m.color.set('#FF6B57');
      m.wireframe = true;
    }
    if (spec.psuDimmed) {
      const m = psuMesh.material as THREE.MeshStandardMaterial;
      m.transparent = true;
      m.opacity = 0.3;
    }
    builtPsuMesh = psuMesh;
    group.add(psuMesh);
    if (spec.psuPlatform) {
      // §4.2 remote: a rounded "Indoors" platform slab under the brick.
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(psu.dims[0] + 64, 12, psu.dims[2] + 64),
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#D8C9A8'), roughness: 0.9 }),
      );
      slab.position.set(psu.centre.x, psu.centre.y - psu.dims[1] / 2 - 16, psu.centre.z);
      group.add(slab);
    }
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(psu.dims[0] * 0.7, psu.dims[1] * 0.7, 2),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#FFC53D'), roughness: 0.5 }),
    );
    cap.position.set(psu.centre.x, psu.centre.y, psu.centre.z + psu.dims[2] / 2 + 1);
    group.add(cap);
    for (const run of runs) {
      group.add(
        cylinderBetween(run.from, run.to, 2.2, run.isGland ? '#FF6B57' : '#E8A100', spec.wiringOpacity ?? 1),
      );
    }
  }

  if (spec.weather) {
    builtWeatherMeshes = [];
    for (const d of spec.weather.drains) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(3, d.diameterMm / 2), Math.max(3, d.diameterMm / 2), 2.4, 14),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#35E0C8'),
          emissive: new THREE.Color('#35E0C8'),
          emissiveIntensity: 0.35,
          roughness: 0.4,
        }),
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.set(d.x, d.y, 1);
      (disc.material as THREE.MeshStandardMaterial).transparent = true;
      builtWeatherMeshes.push(disc);
      group.add(disc);
    }
    if (spec.weather.gland) {
      const g = new THREE.Mesh(
        new THREE.CylinderGeometry(6, 6, 14, 14),
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#FF6B57'), roughness: 0.45 }),
      );
      g.rotation.x = Math.PI / 2;
      g.position.set(spec.weather.gland.pos.x, spec.weather.gland.pos.y, spec.weather.gland.pos.z);
      (g.material as THREE.MeshStandardMaterial).transparent = true;
      builtWeatherMeshes.push(g);
      group.add(g);
    }
  }

  if (spec.exitMarker) {
    const em = spec.exitMarker;
    const ringColor = em.hasHole ? '#2E7CF6' : '#FF6B57';
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(12, 2.6, 8, 28),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(ringColor) }),
    );
    ring.position.set(em.pos.x, em.pos.y, -6);
    group.add(ring);
    group.add(
      cylinderBetween(
        { x: em.pos.x, y: em.pos.y, z: -4 },
        { x: em.cableTo.x, y: em.cableTo.y, z: -4 },
        2.4,
        em.hasHole ? '#1FA97A' : '#FF6B57',
      ),
    );
  }

  if (spec.stripPoints && spec.stripPoints.length > 0) {
    const pts = spec.stripPoints;
    const inst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(2.3, 6, 5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFC53D') }),
      pts.length,
    );
    const m4 = new THREE.Matrix4();
    pts.forEach((pt, i) => {
      m4.makeTranslation(pt.x, pt.y, pt.z);
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  if (spec.cuts && spec.depthMm) {
    for (const cut of spec.cuts) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FFB020'),
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      // The sheet extends well past the letter on every side — a plane
      // that stops at the outline would hide inside the solid letter,
      // and at whole-sign zoom a small lip is only a couple of pixels.
      let plane: THREE.Mesh;
      if (cut.axis === 'x') {
        plane = new THREE.Mesh(new THREE.PlaneGeometry(cut.heightMm + 60, spec.depthMm + 48), mat);
        plane.rotation.y = Math.PI / 2;
        plane.position.set(cut.atMm, cut.minY + cut.heightMm / 2, spec.depthMm / 2);
      } else {
        plane = new THREE.Mesh(new THREE.PlaneGeometry(cut.widthMm + 60, spec.depthMm + 48), mat);
        plane.rotation.x = Math.PI / 2;
        plane.position.set(cut.minX + cut.widthMm / 2, cut.atMm, spec.depthMm / 2);
      }
      group.add(plane);
    }
  }

  if (spec.sample) {
    const { sample, origin, color } = spec.sample;
    const sg = new THREE.Group();
    if (sample.isNeon) {
      const tube = cylinderBetween(
        { x: 0, y: 0, z: sample.heightMm / 2 },
        { x: sample.lengthMm, y: 0, z: sample.heightMm / 2 },
        sample.heightMm / 2,
        color,
      );
      (tube.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(color);
      (tube.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.9;
      sg.add(tube);
    } else {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(sample.lengthMm, sample.widthMm, Math.max(1, sample.heightMm * 0.4)),
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#33475B'), roughness: 0.6 }),
      );
      pcb.position.set(sample.lengthMm / 2, 0, Math.max(1, sample.heightMm * 0.4) / 2);
      sg.add(pcb);
      for (const x of sample.emitterXs) {
        const dot = sample.isModule
          ? new THREE.Mesh(
              new THREE.BoxGeometry(Math.min(22, sample.widthMm + 6), sample.widthMm + 4, sample.heightMm),
              new THREE.MeshStandardMaterial({
                color: new THREE.Color('#FFC53D'),
                emissive: new THREE.Color('#FFC53D'),
                emissiveIntensity: 0.55,
                roughness: 0.4,
              }),
            )
          : new THREE.Mesh(
              new THREE.SphereGeometry(Math.max(1.6, sample.widthMm * 0.22), 10, 8),
              new THREE.MeshStandardMaterial({
                color: new THREE.Color('#FFE9A8'),
                emissive: new THREE.Color('#FFC53D'),
                emissiveIntensity: 0.8,
                roughness: 0.35,
              }),
            );
        dot.position.set(x, 0, sample.heightMm * 0.4 + sample.heightMm * 0.4);
        sg.add(dot);
      }
      sample.cutXs.forEach((x, i) => {
        const mark = new THREE.Mesh(
          new THREE.BoxGeometry(1, sample.widthMm + 3, sample.heightMm + 2.5),
          new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF6B57') }),
        );
        mark.position.set(x, 0, sample.heightMm * 0.55);
        sg.add(mark);
        if (i === 0) {
          const flag = new THREE.Mesh(
            new THREE.OctahedronGeometry(3.2),
            new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF6B57') }),
          );
          flag.position.set(x, 0, sample.heightMm + 8);
          sg.add(flag);
        }
      });
    }
    sg.position.set(origin.x, origin.y, origin.z);
    group.add(sg);
    box.union(new THREE.Box3().setFromObject(sg));
  }

  // Optional flip: rotate the whole sign 180° around the height axis
  // (through the letters' centre) so the back faces the camera.
  let root: THREE.Group = group;
  if (spec.flipBack) {
    const c = new THREE.Vector3();
    box.getCenter(c);
    const outer = new THREE.Group();
    group.rotation.y = Math.PI;
    group.position.set(2 * c.x, 0, 2 * c.z);
    outer.add(group);
    root = outer;
  }

  // Wave 8B orbit clamps: wall context stays in front of the wall
  // (§2.1); bed context is a locked-azimuth top view (§2.2). These are
  // applied BEFORE framing: frameOn ends in controls.update(), which
  // would otherwise clamp the NEW camera with the PREVIOUS spec's
  // limits (a wall azimuth clamp silently rotated the back camera).
  if (controls) {
    if (spec.view === 'wall') {
      controls.enableRotate = true;
      // §2.1 clamps (the framed wall camera's polar is ≈63° in this
      // stage's Z-up convention, inside the spec's 60–110° range).
      controls.minPolarAngle = (60 * Math.PI) / 180;
      controls.maxPolarAngle = (110 * Math.PI) / 180;
      controls.minAzimuthAngle = (-50 * Math.PI) / 180;
      controls.maxAzimuthAngle = (50 * Math.PI) / 180;
    } else if (spec.view === 'bed') {
      controls.enableRotate = false;
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;
      controls.minAzimuthAngle = -Infinity;
      controls.maxAzimuthAngle = Infinity;
    } else {
      controls.enableRotate = true;
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;
      controls.minAzimuthAngle = -Infinity;
      controls.maxAzimuthAngle = Infinity;
    }
  }
  // Frame the whole group — including the PSU, wires and sample, which
  // can sit outside the letters' own bounds (but not the wall planes,
  // which are scenery sized FROM the letters).
  frameOn(root, spec);
  lastFrameKey = frameKeyFor(spec);
  builtSpecView = spec.view;
  if (spec.parts) {
    const shellItem = spec.parts.items.find((i) => i.role === 'shell');
    builtShellRoughness = shellItem ? shellItem.roughness : spec.parts.items[0]?.roughness ?? null;
  }
  if (!spec.parts) builtVisibleCount = wanted.length;
  if (hemi) {
    hemi.intensity = spec.night ? 0.3 : (spec.contextScene?.hemiIntensity ?? 1.15);
    hemi.groundColor.set(spec.contextScene ? spec.contextScene.hemiGround : 0xbfd4ea);
  }
  if (sunLight) {
    sunLight.intensity = 2.0 * (spec.keyLightScale ?? 1) * (spec.contextScene?.sunScale ?? 1);
  }
  if (rimLight) rimLight.intensity = 0.7;
  return root;
}

/** Project the presented sign's world bbox into the camera: its
 *  width share of the frame and its NDC rect. Round 6 root cause G
 *  made fit-to-sign a measured quantity — the wave checks assert on
 *  these numbers instead of trusting the authored spans. */
function presentSignFrame(): {
  signShare: number | null;
  signRect: { x0: number; y0: number; x1: number; y1: number } | null;
} {
  if (!builtPresent || !camera) return { signShare: null, signRect: null };
  const bb = new THREE.Box3().setFromObject(builtPresent.signBody);
  if (bb.isEmpty()) return { signShare: null, signRect: null };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const v = new THREE.Vector3();
  for (const cx of [bb.min.x, bb.max.x]) {
    for (const cy of [bb.min.y, bb.max.y]) {
      for (const cz of [bb.min.z, bb.max.z]) {
        v.set(cx, cy, cz).project(camera);
        if (v.z > 1) continue;
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
    }
  }
  if (!isFinite(x0)) return { signShare: null, signRect: null };
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  return {
    signShare: r3((x1 - x0) / 2),
    signRect: { x0: r3(x0), y0: r3(y0), x1: r3(x1), y1: r3(y1) },
  };
}

/** Round 8 (root cause I, second pass): project each named set
 *  piece's world bbox into the camera. `inFrame` = the piece's
 *  centre projects inside the frame; `wholeInFrame` = its whole
 *  bbox does — the difference between "the lamp is in the shot"
 *  and "the pendant is not severed by the top edge" (Round 7,
 *  cause K). The caption audit asserts on these, not on words. */
function presentAnchors(): Record<
  string,
  { inFrame: boolean; wholeInFrame: boolean; sidesInFrame: boolean; x: number; y: number }
> {
  const out: Record<
    string,
    { inFrame: boolean; wholeInFrame: boolean; sidesInFrame: boolean; x: number; y: number }
  > = {};
  if (!builtPresent?.anchors || !camera) return out;
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  const v = new THREE.Vector3();
  for (const [name, obj] of Object.entries(builtPresent.anchors)) {
    const bb = new THREE.Box3().setFromObject(obj);
    if (bb.isEmpty()) continue;
    const c = bb.getCenter(new THREE.Vector3()).project(camera);
    let whole = c.z < 1;
    let sides = c.z < 1;
    for (const cx of [bb.min.x, bb.max.x]) {
      for (const cy of [bb.min.y, bb.max.y]) {
        for (const cz of [bb.min.z, bb.max.z]) {
          v.set(cx, cy, cz).project(camera);
          if (v.z > 1 || Math.abs(v.x) > 1.03 || Math.abs(v.y) > 1.03) whole = false;
          /* sidesInFrame: the piece's full WIDTH is inside the
           * frame (no side-edge crop) — the honest form of
           * "not half-cropped" for a floor-standing piece like
           * the studio's bottle column, whose base is cropped by
           * the frame's bottom edge exactly like the desk's. */
          if (v.z > 1 || Math.abs(v.x) > 1.03) sides = false;
        }
      }
    }
    out[name] = {
      inFrame: c.z < 1 && Math.abs(c.x) <= 1.02 && Math.abs(c.y) <= 1.02,
      wholeInFrame: whole,
      sidesInFrame: sides,
      x: r3(c.x),
      y: r3(c.y),
    };
  }
  return out;
}

function snapshotStage(): void {
  // Dev/diagnostic hook (same precedent as __os3dViewport).
  (window as unknown as { __os3dStage?: unknown }).__os3dStage = {
    regs: [...registrations.entries()].map(([id, r]) => ({
      id,
      ratio: Math.round(r.ratio * 100) / 100,
      hasSpec: !!r.spec,
      key: r.spec?.key,
    })),
    builtFor,
    // Wave 8 §0.2 debug-hook extension.
    view: stageView.value,
    focusKind: stageFocus.value.kind,
    focus: stageFocus.value,
    context: stageContext.value,
    visiblePartCount: builtVisibleCount,
    // Wave 8B: material info (the shell roughness actually on stage).
    specView: builtSpecView,
    shellRoughness: builtShellRoughness,
    finishRoughness: builtShellRoughness,
    connectorCount: builtConnectorMeshes.length,
    cameraTarget: controls ? controls.target.toArray().map((v) => Math.round(v)) : null,
    camPos: camera ? camera.position.toArray().map((v) => Math.round(v)) : null,
    camTarget: controls ? controls.target.toArray().map((v) => Math.round(v)) : null,
    canvasParent: renderer?.domElement.parentElement?.className ?? null,
    groupChildren: builtGroup
      ? builtGroup.children.map((c) => `${c.type}:${(c as THREE.Mesh).geometry?.type ?? ''}`)
      : [],
    // Wave 9: presentation state for the Present-mode checks.
    present: builtPresent
      ? {
          scene: builtPresentScene,
          dark: builtPresentDark,
          fitsRoom: builtPresent.fitsRoom,
          signSizeM: builtPresent.signSizeM,
          drawCalls: renderer?.info.render.calls ?? 0,
          spinWanted: presentSpinWanted,
          userTouched: presentUserTouched,
          camPos: camera ? camera.position.toArray().map((v) => Math.round(v * 100) / 100) : null,
          camTg: controls ? controls.target.toArray().map((v) => Math.round(v * 100) / 100) : null,
          fov: camera ? Math.round(camera.fov * 10) / 10 : null,
          aspect: camera ? Math.round(camera.aspect * 1000) / 1000 : null,
          ...presentSignFrame(),
          anchors: presentAnchors(),
        }
      : null,
  };
}

function arbitrate(): void {
  let winner: { id: number; reg: Registration } | null = null;
  let winnerP: { id: number; reg: Registration } | null = null;
  for (const [id, reg] of registrations) {
    if (reg.ratio < 0.2 || !reg.spec) continue;
    if (reg.priority) {
      if (!winnerP || reg.ratio > winnerP.reg.ratio) winnerP = { id, reg };
    } else if (!winner || reg.ratio > winner.reg.ratio) {
      winner = { id, reg };
    }
  }
  winner = winnerP ?? winner;
  if (!winner) return;
  if (!ensureStage() || !renderer || !scene || !camera) return;
  const { id, reg } = winner;
  if (renderer.domElement.parentElement !== reg.el) {
    reg.el.appendChild(renderer.domElement);
    resizeObs?.disconnect();
    resizeObs = new ResizeObserver(() => {
      if (!renderer || !camera) return;
      const w = reg.el.clientWidth || 320;
      const h = reg.el.clientHeight || 240;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (reg.spec?.present && builtPresent && builtPresentKey === reg.spec.present.buildKey) {
        applyPresentUpdate(reg.spec);
      }
    });
    resizeObs.observe(reg.el);
    builtFor = null; // force rebuild + reframe in the new home
  }
  const w2 = reg.el.clientWidth || 320;
  const h2 = reg.el.clientHeight || 240;
  renderer.setSize(w2, h2);
  camera.aspect = w2 / h2;
  camera.updateProjectionMatrix();
  if (!builtFor || builtFor.id !== id || builtFor.key !== reg.spec!.key) {
    const spec = reg.spec!;
    // §0.2 focus contract: a parts spec whose buildKey is already on
    // stage updates in place (material/visibility writes only).
    const inPlace =
      builtFor?.id === id &&
      !!spec.parts &&
      builtPartsKey === spec.parts.buildKey &&
      applyPartsUpdate(spec);
    if (!inPlace) {
      if (builtGroup) {
        scene.remove(builtGroup);
        disposeGroup(builtGroup);
        builtGroup = null;
      }
      builtGroup = buildGroup(spec);
      if (builtGroup) scene.add(builtGroup);
    }
    builtFor = { id, key: spec.key };
  }
  // §2.4: a fresh pulse seq (flush flip while in back view) starts
  // the connector pulse — instant (skipped) under reduced motion.
  const specNow = reg.spec!;
  if (specNow.psuPulseSeq != null && specNow.psuPulseSeq !== psuPulseSeqSeen) {
    psuPulseSeqSeen = specNow.psuPulseSeq;
    if (!reducedMotion && builtPsuMesh) psuPulseStart = performance.now();
  }
  if (specNow.weatherPulseSeq != null && specNow.weatherPulseSeq !== weatherPulseSeqSeen) {
    weatherPulseSeqSeen = specNow.weatherPulseSeq;
    if (!reducedMotion && builtWeatherMeshes.length > 0) weatherPulseStart = performance.now();
  }
  if (
    specNow.connectorPulseSeq != null &&
    specNow.connectorPulseSeq !== connectorPulseSeqSeen
  ) {
    connectorPulseSeqSeen = specNow.connectorPulseSeq;
    if (!reducedMotion && builtConnectorMeshes.length > 0) {
      connectorPulseStart = performance.now();
    }
  }
  // Wave 9: present mode/preset/spin changes are in-place writes on
  // the room already on stage (spec §5 — never a rebuild).
  if (specNow.present && builtPresent && builtPresentKey === specNow.present.buildKey) {
    applyPresentUpdate(specNow);
  }
  snapshotStage();
}

/**
 * Wave 9 §6 — "Save a photo": one frame at pixel ratio 2, rendered
 * and handed to toBlob in the same task (no preserveDrawingBuffer),
 * downloaded as a clean PNG with no app UI in it. Restores the
 * stage's pixel ratio immediately after.
 */
export function captureStagePhoto(filename: string): boolean {
  if (!renderer || !scene || !camera || !builtGroup) return false;
  const size = new THREE.Vector2();
  renderer.getSize(size);
  const prevRatio = renderer.getPixelRatio();
  try {
    renderer.setPixelRatio(2);
    renderer.setSize(size.x, size.y, false);
    composerW = 0; // the composer must re-sync to the capture ratio
    renderStage();
    /* Wave 10: when a Present scene is on the stage, the saved
     * photo carries the grade the screen shows — warm tint +
     * vignette composited onto a copy (the on-screen vignette is a
     * CSS overlay, which a raw canvas download would lose). */
    let source: HTMLCanvasElement = renderer.domElement;
    if (builtPresent) {
      const graded = document.createElement('canvas');
      graded.width = source.width;
      graded.height = source.height;
      const g = graded.getContext('2d');
      if (g) {
        g.drawImage(source, 0, 0);
        g.globalCompositeOperation = 'soft-light';
        g.fillStyle = 'rgba(255,166,92,0.6)';
        g.fillRect(0, 0, graded.width, graded.height);
        g.globalCompositeOperation = 'source-over';
        const cx = graded.width / 2;
        const cy = graded.height * 0.42;
        const grad = g.createRadialGradient(
          cx, cy, Math.min(graded.width, graded.height) * 0.55,
          cx, cy, Math.max(graded.width, graded.height) * 0.78,
        );
        grad.addColorStop(0, 'rgba(31,17,9,0)');
        grad.addColorStop(1, 'rgba(31,17,9,0.32)');
        g.fillStyle = grad;
        g.fillRect(0, 0, graded.width, graded.height);
        source = graded;
      }
    }
    source.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
    return true;
  } finally {
    renderer.setPixelRatio(prevRatio);
    renderer.setSize(size.x, size.y, false);
    composerW = 0;
    renderStage();
  }
}

/* ---------------- the component ---------------- */

export function Scene3D(props: {
  spec: SceneSpec | null;
  label: string;
  legend?: string[];
  night?: boolean;
  /** Wave 9: this stage wins arbitration while it is on screen
   *  (the full-screen Present overlay). */
  priority?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);
  if (idRef.current === 0) idRef.current = nextId++;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const id = idRef.current;
    const reg: Registration = { el, spec: props.spec, ratio: 0, priority: props.priority };
    registrations.set(id, reg);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) reg.ratio = e.intersectionRatio;
        arbitrate();
      },
      { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
    );
    io.observe(el);
    arbitrate();
    return () => {
      io.disconnect();
      registrations.delete(id);
      if (builtFor?.id === id) builtFor = null;
      // Hand the canvas back to whatever stage is on screen now
      // (e.g. closing the Present overlay restores the step stage).
      arbitrate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const reg = registrations.get(idRef.current);
    if (reg) {
      reg.spec = props.spec;
      arbitrate();
    }
  });

  // ONE stable box element for the component's whole life (the stage
  // manager registers this exact node) — the building placeholder is
  // content inside it, never a different element.
  return (
    <div class="scene-wrap">
      <div
        class={`scene-box ${props.night ? 'night' : ''} ${!props.spec ? 'scene-placeholder' : ''}`}
        ref={boxRef}
        role={props.spec ? 'img' : 'status'}
        aria-label={props.label}
      >
        {props.spec ? (
          <span class="viewport-status">Drag to spin · pinch to zoom</span>
        ) : (
          <p class="scene-building">Building your letter…</p>
        )}
      </div>
      {props.legend && props.legend.length > 0 && (
        <div class="chip-row scene-legend" aria-hidden="true">
          {props.legend.map((l) => (
            <span key={l} class="legend-chip">
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** NOTE: the lazy wrapper lives in src/ui/scene-lazy.tsx — it must NOT
 *  live here, or statically importing it would pull Three.js into the
 *  initial bundle. Step files import SceneLazy from there. */
