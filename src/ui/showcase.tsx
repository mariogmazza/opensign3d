import { useEffect, useRef, useState } from 'preact/hooks';
import { currentDisplay } from '../state/derived';
import { project } from '../state/project';
export function Showcase() {
  const root = useRef<HTMLDivElement>(null),
    models = currentDisplay.value,
    p = project.value;
  const [fallback, set] = useState(false);
  useEffect(() => {
    if (!models?.length) return;
    let live = true,
      dispose = () => {};
    import('three')
      .then((T) => {
        if (!live || !root.current) return;
        const host = root.current,
          renderer = new T.WebGLRenderer({ alpha: true, antialias: true }),
          scene = new T.Scene(),
          group = new T.Group(),
          cam = new T.PerspectiveCamera(31, 1, 1, 100000);
        host.append(renderer.domElement);
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        scene.add(group, new T.HemisphereLight(0xfff6eb, 0x9eb5ef, 1.38));
        const light = new T.DirectionalLight(0xfff3db, 1.9);
        light.position.set(-3, 6, 4);
        scene.add(light);
        const mode = p.lightingMode;
        for (const g of models)
          for (const role of ['base', 'shell', 'face'] as const) {
            const m = g[role];
            if (!m.triVerts.length) continue;
            const geo = new T.BufferGeometry(),
              attr = new T.InterleavedBuffer(m.vertProperties, m.numProp);
            geo.setAttribute('position', new T.InterleavedBufferAttribute(attr, 3, 0));
            geo.setIndex(new T.BufferAttribute(m.triVerts, 1));
            geo.computeVertexNormals();
            const lit =
              role === 'face'
                ? ['front', 'front-sides', 'neon'].includes(mode)
                : role === 'shell' && ['sides', 'front-sides'].includes(mode);
            const color = p.colors[role];
            const obj = new T.Mesh(
              geo,
              new T.MeshStandardMaterial({
                color,
                emissive: lit ? color : 0,
                emissiveIntensity: lit ? 0.43 : 0,
                roughness: 0.34,
                metalness: 0.09,
              }),
            );
            obj.position.set(g.minX, g.minY, 0);
            group.add(obj);
          }
        const box = new T.Box3().setFromObject(group),
          size = box.getSize(new T.Vector3()),
          center = box.getCenter(new T.Vector3());
        group.children.forEach((o) => o.position.sub(center));
        let frame = 0,
          last = 0,
          start = performance.now(),
          drag = false,
          x = 0,
          y = 0,
          spin = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        group.rotation.set(0.09, -0.31, 0);
        const paint = () => renderer.render(scene, cam);
        const resize = new ResizeObserver(() => {
          const w = host.clientWidth,
            h = host.clientHeight;
          if (!w || !h) return;
          cam.aspect = w / h;
          cam.position.z =
            Math.max((size.x + size.z * 0.5) / cam.aspect, size.y + size.z * 0.4) * 2.24 + size.z;
          cam.updateProjectionMatrix();
          renderer.setSize(w, h);
          paint();
        });
        resize.observe(host);
        function animate(t: number) {
          if (!spin) return;
          if (t - last > 33) {
            last = t;
            group.rotation.y = -0.31 + 0.16 * Math.sin((t - start) / 2600);
            paint();
          }
          frame = requestAnimationFrame(animate);
        }
        if (spin) frame = requestAnimationFrame(animate);
        host.onpointerdown = (e) => {
          spin = false;
          drag = true;
          x = e.clientX;
          y = e.clientY;
          host.setPointerCapture(e.pointerId);
        };
        host.onpointermove = (e) => {
          if (!drag) return;
          group.rotation.y += (e.clientX - x) * 0.01;
          group.rotation.x = Math.max(-1, Math.min(1, group.rotation.x + (e.clientY - y) * 0.01));
          x = e.clientX;
          y = e.clientY;
          paint();
        };
        host.onpointerup = host.onpointercancel = () => {
          drag = false;
        };
        host.onclick = () => {
          spin = false;
        };
        host.onkeydown = (e) => {
          if (['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
            e.preventDefault();
            spin = false;
            group.rotation.y += e.key === ' ' ? 0 : e.key === 'ArrowLeft' ? -0.12 : 0.12;
            paint();
          }
        };
        dispose = () => {
          cancelAnimationFrame(frame);
          resize.disconnect();
          host.onpointerdown =
            host.onpointermove =
            host.onpointerup =
            host.onpointercancel =
            host.onkeydown =
            host.onclick =
              null;
          group.children.forEach((o) => {
            if (o instanceof T.Mesh) {
              o.geometry.dispose();
              o.material.dispose();
            }
          });
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch(() => {
        if (live) set(true);
      });
    return () => {
      live = false;
      dispose();
    };
  }, [models, p.colors, p.lightingMode]);
  return (
    <div
      class={'showcase ' + p.lightingMode}
      tabIndex={0}
      ref={root}
      aria-label="3D sign. Drag to rotate, tap to stop, or use arrow keys."
    >
      {fallback || !models?.length ? <strong>{p.text}</strong> : null}
    </div>
  );
}
