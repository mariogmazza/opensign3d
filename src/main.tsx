import { render } from 'preact';
import { App } from './app';
import { loadSavedProject, project, updateProject } from './state/project';
import { startDerived } from './state/derived';
import './ui/app.css';

// Test/screenshot hook: lets the Playwright pass set up exact states
// (e.g. an oversize word on a small printer) without 40 stepper taps.
(window as unknown as { __os3d: unknown }).__os3d = { project, updateProject };

async function boot(): Promise<void> {
  // Restore the autosaved design (nothing is ever lost by going back),
  // then start the layout → geometry pipeline.
  const saved = await loadSavedProject();
  if (saved) project.value = saved;
  startDerived();
  render(<App />, document.getElementById('app')!);
}

void boot();
