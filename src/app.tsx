import { view } from './state/ui';
import { Landing } from './ui/landing';
import { Wizard } from './ui/wizard';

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
      {v === 'landing' ? <Landing /> : <Wizard />}
    </div>
  );
}
