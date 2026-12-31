import { StudioMark } from './studio-icons';
import { Showcase } from './showcase';
import { goToStep } from '../state/ui';
import { currentPermit, currentAssessment, buildError } from '../state/derived';
import { printerById } from '../data/printers';
import { useEffect, useState } from 'preact/hooks';
import { project } from '../state/project';
import { currentLayout } from '../state/derived';
import { fontDef } from '../text-layout/fonts';

import { startWizard } from '../state/ui';

declare module 'preact' {
  namespace JSX {
    interface IntrinsicElements {
      'os3d-install': JSX.HTMLAttributes<HTMLElement>;
    }
  }
}

/** §7.2 gallery, lazy-loaded (its own chunk) so the landing's
 *  initial bundle stays lean — the gallery is below the fold. */
type GalleryComponent = typeof import('./minis8c').GalleryMinis;
function GalleryLazy() {
  const [Comp, setComp] = useState<GalleryComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('./minis8c').then((m) => {
      if (live) setComp(() => m.GalleryMinis);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!Comp)
    return <p class="lede">Loading templates…</p>;
  return <Comp />;
}

export function Landing() {
  const p = project.value;

  const def = fontDef(p.fontId);
  const layout = currentLayout.value;

  const ready = currentPermit.value;
  const issue = currentAssessment.value?.verdicts.find((v) => v.level === 'error');
  const printer = printerById(p.printerId);
  const begin = () => {
    startWizard();
    window.scrollTo(0, 0);
  };
  return (
    <main class="project-home">
      <header class="project-head">
        <strong><StudioMark /> OpenSign3D</strong>
        <button onClick={begin}>Back to studio</button>
      </header>
      <div class="project-layout">
        <Showcase />
        <section>
          <h1>{p.text || 'Untitled sign'}</h1>
          <div class="summary">
            <span>{def.cardName} · {p.letterHeightMm} mm letters</span>
            <span>{p.material.toUpperCase()} · {printer?.name ?? 'Custom printer'}</span>
          </div>
          {ready && layout ? (
            <button class="big-button" onClick={() => { begin(); goToStep(6); }}>
              Open print review
            </button>
          ) : (
            <p role="status">{buildError.value || issue?.message || 'Checking print fit and lighting…'}</p>
          )}
        </section>
      </div>
      <h2>Templates</h2>
      <GalleryLazy />
      <os3d-install />
    </main>
  );
}
