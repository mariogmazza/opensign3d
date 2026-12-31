import { render } from 'preact';
import { App } from './app';
import { loadSavedProject, project, updateProject } from './state/project';
import { building, currentLayout, currentLed, currentPlan, currentPower, currentWeather, startDerived } from './state/derived';
import { assemblyT, stageFocus, stageNight, stageView } from './state/preview';
import './ui/app.css';
import './ui/studio.css';

// Test/screenshot hook: lets the Playwright pass set up exact states
// (e.g. an oversize word on a small printer) without 40 stepper taps.
(window as unknown as { __os3d: unknown }).__os3d = {
  project,
  updateProject,
  // Wave 8: read-only stage state for the focus-contract check
  // (building must never flip while a focus tap is applied).
  stage: () => ({
    building: building.value,
    focus: stageFocus.value,
    view: stageView.value,
    night: stageNight.value,
    assemblyT: assemblyT.value,
  }),
  // Wave 8B: the real layout, so the wall/bed checks assert captions
  // against the pipeline's own numbers, never by eye.
  layout: () => currentLayout.value,
  plan: () => currentPlan.value,
  // Wave 8C: real power/led/weather plans for the Step 4 + Step 6
  // focus checks (camera target vs psuPos, gland indoors vs out).
  power: () => currentPower.value,
  led: () => currentLed.value,
  weather: () => currentWeather.value,
};

async function boot(): Promise<void> {
  // Restore the autosaved design (nothing is ever lost by going back),
  // then start the layout → geometry pipeline.
  const saved = await loadSavedProject();
  if (saved) project.value = saved;
  const words = (new URLSearchParams(location.search).get('words') ??
    new URLSearchParams(location.hash.slice(1)).get('words'))?.slice(0, 24);
  if (words) updateProject({ text: words });
  startDerived();
  render(<App />, document.getElementById('app')!);
}

void boot();
