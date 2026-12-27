import { view } from './state/ui';
import { Landing } from './ui/landing';
import { useEffect, useState } from 'preact/hooks';

function Editor() {
  const [Wizard, setWizard] = useState<typeof import('./ui/wizard').Wizard>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    void import('./ui/wizard').then(m => setWizard(() => m.Wizard)).catch(() => fail(true));
  }, []);
  if (failed) return <button class="chip" onClick={() => location.reload()}>Reload the editor</button>;
  return Wizard ? <Wizard /> : <p role="status">Opening your sign…</p>;
}

export function App() {
  const v = view.value;
  return (
    <div class={`app-frame ${v === 'landing' ? 'no-stepbar' : ''}`}>
      <header class="topbar">
        <div class="logo" aria-hidden="true">
          S
        </div>
        <div class="brand">
          OpenSign3D
          <small>Make a light-up sign</small>
        </div>
      </header>
      {v === 'landing' ? <Landing /> : <Editor />}
    </div>
  );
}
