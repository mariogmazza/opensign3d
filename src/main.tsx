import { render } from 'preact';
import { App } from './app';
import { loadSavedProject, project } from './state/project';
import { startDerived } from './state/derived';
import './ui/app.css';

async function boot(): Promise<void> {
  // Restore the autosaved design (nothing is ever lost by going back),
  // then start the layout → geometry pipeline.
  const saved = await loadSavedProject();
  if (saved) project.value = saved;
  startDerived();
  render(<App />, document.getElementById('app')!);
}

void boot();
