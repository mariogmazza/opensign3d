import { useEffect, useState } from 'preact/hooks';
import type { SceneSpec } from '../viewport/Scene3D';

/**
 * SceneLazy — the ONLY way step files may use the friendly 3D stage.
 * It dynamic-imports the Scene3D module (Three.js) on first render,
 * behind a same-size placeholder, exactly like wizard.tsx's
 * Viewport3DLazy — so Three stays out of the initial bundle.
 * (The `import type` above is erased at build time.)
 */
type SceneComponent = typeof import('../viewport/Scene3D').Scene3D;

export function SceneLazy(props: {
  spec: SceneSpec | null;
  label: string;
  legend?: string[];
  night?: boolean;
  priority?: boolean;
}) {
  const [Comp, setComp] = useState<SceneComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('../viewport/Scene3D').then((m) => {
      if (live) setComp(() => m.Scene3D);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!Comp) {
    return (
      <div class="scene-box scene-placeholder" role="status" aria-label={props.label}>
        <p class="scene-building">Building your letter…</p>
      </div>
    );
  }
  return <Comp {...props} />;
}
