import { useEffect, useRef } from 'preact/hooks';
import { useSignalEffect } from '@preact/signals';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { currentMesh, building } from '../state/derived';
import { project } from '../state/project';
import type { BuiltMesh } from '../kernel/build-solid';

/**
 * ui-viewport (TECH-PLAN §2, module 12): Three.js is strictly a renderer.
 * It draws meshes the Manifold kernel produced; it never creates geometry.
 * Touch orbit is the primary input: one finger rotates, pinch zooms,
 * two-finger drag pans (OrbitControls touch defaults), tuned for thumbs.
 */
export function Viewport3D() {
  const boxRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    signMesh: THREE.Mesh | null;
    frame: number;
  } | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 4 / 3, 1, 20000);
    camera.up.set(0, 0, 1);
    camera.position.set(0, -420, 260);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = 0.85;
    controls.minDistance = 60;
    controls.maxDistance = 4000;
    // Touch: one finger rotate, two finger dolly + pan — finger-first.
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    scene.add(new THREE.HemisphereLight(0xffffff, 0xbfd4ea, 1.15));
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
    sun.position.set(220, -260, 420);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9cc2ff, 0.8);
    rim.position.set(-260, 200, 160);
    scene.add(rim);

    const resize = () => {
      const w = box.clientWidth || 320;
      const h = box.clientHeight || 240;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(box);

    const state = { renderer, scene, camera, controls, signMesh: null as THREE.Mesh | null, frame: 0 };
    stateRef.current = state;
    // Dev/diagnostic hook (used by the screenshot checks to verify framing).
    (window as unknown as { __os3dViewport?: unknown }).__os3dViewport = state;
    const loop = () => {
      state.frame = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(state.frame);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      box.removeChild(renderer.domElement);
      stateRef.current = null;
    };
  }, []);

  useSignalEffect(() => {
    const mesh = currentMesh.value;
    const face = project.value.colors.face;
    const state = stateRef.current;
    if (!state || !mesh) return;
    applyMesh(state, mesh, face);
  });

  const status = building.value
    ? 'BUILDING…'
    : currentMesh.value
      ? `${Math.round(currentMesh.value.volumeMm3).toLocaleString()} MM³ · DRAG TO SPIN · PINCH TO ZOOM`
      : 'TYPE YOUR WORDS TO BUILD';

  return (
    <div class="viewport-box" ref={boxRef}>
      <span class="viewport-status">{status}</span>
    </div>
  );
}

function applyMesh(
  state: {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    signMesh: THREE.Mesh | null;
  },
  mesh: BuiltMesh,
  faceColor: string,
): void {
  if (state.signMesh) {
    state.scene.remove(state.signMesh);
    state.signMesh.geometry.dispose();
    (state.signMesh.material as THREE.Material).dispose();
    state.signMesh = null;
  }
  if (mesh.triVerts.length === 0) return;

  const stride = mesh.numProp;
  const count = mesh.vertProperties.length / stride;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = mesh.vertProperties[i * stride]!;
    positions[i * 3 + 1] = mesh.vertProperties[i * stride + 1]!;
    positions[i * 3 + 2] = mesh.vertProperties[i * stride + 2]!;
  }
  let geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1));
  geometry = geometry.toNonIndexed();
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(faceColor),
    roughness: 0.5,
    metalness: 0.04,
  });
  const obj = new THREE.Mesh(geometry, material);
  state.scene.add(obj);
  state.signMesh = obj;

  // Frame the sign: centre the controls target and pull the camera back.
  const bb = geometry.boundingBox!;
  const centre = new THREE.Vector3();
  bb.getCenter(centre);
  const size = new THREE.Vector3();
  bb.getSize(size);
  const radius = Math.max(size.x, size.y, size.z) * 0.72 + 40;
  state.controls.target.copy(centre);
  const dir = new THREE.Vector3(0.35, -1, 0.52).normalize();
  state.camera.position.copy(centre).addScaledVector(dir, radius * 2.1);
  state.camera.near = Math.max(1, radius / 50);
  state.camera.far = radius * 30;
  state.camera.updateProjectionMatrix();
  state.controls.update();
}
