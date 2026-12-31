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
  return Wizard ? <Wizard /> : <p class="studio-loading" role="status">Opening your sign…</p>;
}
export function App() {
  return view.value === 'wizard' ? <Editor /> : <Landing />;
}
