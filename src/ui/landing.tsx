import { Scale } from './scale';
import { Showcase } from './showcase';
import { view, goToStep } from '../state/ui';
import { currentPermit, currentAssessment, buildError } from '../state/derived';
import { printerById } from '../data/printers';
import { useEffect, useState } from 'preact/hooks';
import { project, updateProject } from '../state/project';
import { currentLayout } from '../state/derived';
import { fontDef } from '../text-layout/fonts';
import { Card } from './components';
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
    return <p class="lede">Previews — tap one to make it yours; the glow is drawn properly in Step 3.</p>;
  return <Comp />;
}

export function Landing() {
  const p = project.value;

  const def = fontDef(p.fontId);
  const layout = currentLayout.value;

  // Deep-link hand-off (UX §5): words in the URL become the hero words.
  useEffect(() => {
    try {
      const fromQuery = new URLSearchParams(window.location.search).get('words');
      const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('words');
      const words = (fromQuery ?? fromHash)?.slice(0, 24);
      if (words && words !== project.value.text) updateProject({ text: words });
    } catch {
      /* a malformed link never blocks the front door */
    }
  }, []);

  // A design in progress (created earlier, edited since) earns a quiet
  // resume chip — autosave means it is exactly where they left it.

  const magic = view.value === 'magic',
    ready = currentPermit.value;
  const issue = currentAssessment.value?.verdicts.find((v) => v.level === 'error');
  const printer = printerById(p.printerId);
  const begin = () => {
    startWizard();
    window.scrollTo(0, 0);
  };
  return (
    <main class="welcome" key={String(magic)}>
      {magic && <h1>Meet your sign</h1>}
      <Showcase />
      {!magic ? (
        <>
          <h1>Your words, glowing — printed at home, lit with real LEDs</h1>
          <button
            class="big-button pulse"
            onClick={() => {
              view.value = 'magic';
              window.scrollTo(0, 0);
            }}
          >
            Make my sign in 60 seconds →
          </button>
          <button class="quiet" onClick={begin}>
            I want to customize everything
          </button>
          <div class="benefits">
            <span>Automatic fit</span>
            <span>Wiring plan</span>
            <span>Print-ready files</span>
          </div>
          <Card>
            <h2>How it works</h2>
            <p>
              Choose your words and glow.
              <br />
              We check the fit and plan the wiring.
              <br />
              Download your kit and print the first piece.
            </p>
            <os3d-install />
          </Card>
          <GalleryLazy />
          <small>{layout ? 'Check passed · Letter outlines measured' : 'Measuring letters…'}</small>
          <p>Free to design · No account · Works on your phone</p>
        </>
      ) : (
        <>
          <div class="summary">
            <b>
              {p.text} · {def.cardName}
            </b>
            <span>
              {p.letterHeightMm === 150 && <Scale kind="Wall" />}
              {p.letterHeightMm === 150 ? 'Wall · ' : ''}
              {p.letterHeightMm} mm letters
            </span>
            <span>{p.lightingMode === 'front' ? 'Glowing front' : p.lightingMode}</span>
            <span>
              {p.environment === 'indoor' ? 'Indoors' : p.environment} · {p.material.toUpperCase()}
              {p.environment === 'indoor' && p.material === 'petg' ? ' (recommended)' : ''}
            </span>
          </div>
          <p>
            {p.printerId === 'a1-mini'
              ? 'Any modern printer · assumes a 180 × 180 mm bed'
              : (printer?.name ?? 'Custom printer')}
            <br />
            We split oversized letters automatically.
          </p>
          {ready ? (
            <button
              class="big-button"
              onClick={() => {
                begin();
                goToStep(6);
              }}
            >
              Looks good — finish it
            </button>
          ) : (
            <p role="status">
              {buildError.value || issue?.message || 'Checking your print fit and lighting…'}
            </p>
          )}
          <button class="big-button blue" onClick={begin}>
            Change something
          </button>
          <button class="quiet" onClick={() => (view.value = 'landing')}>
            Back
          </button>
        </>
      )}
    </main>
  );
}
