import { useEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { currentDisplay } from '../state/derived';
import { project } from '../state/project';
import { reducedMotion, stageContext, stageFocus, stageView } from '../state/preview';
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
let builtFor: { id: number; key: string } | null = null;
let builtGroup: THREE.Group | null = null;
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
  controls = new OrbitControls(camera, renderer.domElement);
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
      controls.update();
      renderer.render(scene, camera);
    }
  };
  loop();
  return true;
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
      obj.geometry.dispose();
      const m = obj.material as THREE.Material | THREE.Material[];
      (Array.isArray(m) ? m : [m]).forEach((x) => {
        const std = x as THREE.MeshStandardMaterial;
        std.emissiveMap?.dispose();
        x.dispose();
      });
    }
  });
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
      return new THREE.Vector3(0.35, -1, 0.52);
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
    (spec.view === 'closeup' ? 1.45 : spec.view === 'wall' ? 2.6 : spec.view === 'bed' ? 1.9 : 2.1);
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

function buildGroup(spec: SceneSpec): THREE.Group | null {
  const display = currentDisplay.value;
  if (!scene) return null;
  if (!spec.parts && !display) return null;
  const colors = project.value.colors;
  const group = new THREE.Group();
  const wanted = display
    ? Array.isArray(spec.glyphs)
      ? display.filter((g) => (spec.glyphs as number[]).includes(g.glyphIndex))
      : display
    : [];
  const box = new THREE.Box3();
  const add = (obj: THREE.Object3D) => {
    group.add(obj);
    obj.updateMatrixWorld(true);
    box.union(new THREE.Box3().setFromObject(obj));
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
      face.position.set(glyph.minX, glyph.minY, spec.faceLifted ? 34 : 0);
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
    group.add(door);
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
    group.add(doorEdge);
    const handle = new THREE.Mesh(new THREE.CircleGeometry(22, 20), flatMat('#5B6670'));
    handle.position.set(doorX1 - 74, floorY + ws.doorH / 2, -5);
    group.add(handle);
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
    group.add(bodyMesh);
    const head = new THREE.Mesh(new THREE.CircleGeometry(headR, 24), flatMat('#8A939C'));
    head.position.set(personCx, floorY + ws.personH - headR, -6);
    group.add(head);
    // Floor strip + the wall itself, sized from the whole scene.
    const minX = Math.min(box.min.x, doorX1 - ws.doorW);
    const maxX = Math.max(box.max.x, personCx + ws.personW / 2);
    const topY = Math.max(box.max.y, floorY + ws.doorH, floorY + ws.personH);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(maxX - minX, 110),
      flatMat('#B8A888'),
    );
    floor.position.set((minX + maxX) / 2, floorY - 55, -7);
    group.add(floor);
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry((maxX - minX) * 1.08 + 80, topY - (floorY - 110) + 80),
      flatMat('#F3EDE2'),
    );
    wall.position.set((minX + maxX) / 2, (topY + floorY - 110) / 2, -8);
    wall.userData.noFrame = true;
    group.add(wall);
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
  return root;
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
  };
}

function arbitrate(): void {
  let winner: { id: number; reg: Registration } | null = null;
  for (const [id, reg] of registrations) {
    if (reg.ratio >= 0.2 && reg.spec && (!winner || reg.ratio > winner.reg.ratio)) {
      winner = { id, reg };
    }
  }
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
  snapshotStage();
}

/* ---------------- the component ---------------- */

export function Scene3D(props: {
  spec: SceneSpec | null;
  label: string;
  legend?: string[];
  night?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);
  if (idRef.current === 0) idRef.current = nextId++;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const id = idRef.current;
    const reg: Registration = { el, spec: props.spec, ratio: 0 };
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
