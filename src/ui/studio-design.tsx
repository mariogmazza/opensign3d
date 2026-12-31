import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { PRINTERS, resolvePrinter, usableBed } from '../data/printers';
import { building, currentLayout, currentPlan } from '../state/derived';
import { clampDepth, clampLetterHeight, project, updateProject } from '../state/project';
import { FONTS, fontSample } from '../text-layout/fonts';
import { FontPicker } from './font-picker';
import './studio-design.css';

function DimensionField({ label, value, min, max, step, normalize, set }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  normalize: (value: number) => number;
  set: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label class="design-field">
      <span>{label}</span>
      <span class="design-measure">
        <input
          type="number"
          inputMode="decimal"
          value={draft ?? value}
          onInput={(event) => setDraft(event.currentTarget.value)}
          min={min}
          max={max}
          step={step}
          onBlur={({ currentTarget: input }) => {
            const next = Number.isFinite(input.valueAsNumber) ? normalize(input.valueAsNumber) : value;
            setDraft(null);
            input.value = String(next);
            if (next !== value) set(next);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
        <span aria-hidden="true">mm</span>
      </span>
    </label>
  );
}

export function StudioDesign() {
  const p = project.value;
  const layout = currentLayout.value;
  const plan = currentPlan.value;
  const printer = resolvePrinter(p);
  const usable = usableBed(printer);
  const tooDeep = p.depthMm > usable.z;
  const oversizedPiece = plan?.pieces.some((piece) => {
    const width = piece.rotated ? piece.heightMm : piece.widthMm;
    const height = piece.rotated ? piece.widthMm : piece.heightMm;
    return width > usable.x + 1e-9 || height > usable.y + 1e-9;
  });
  let fitLabel = '';
  if (tooDeep) fitLabel = 'Depth exceeds printer';
  else if (plan && !building.value) {
    fitLabel = oversizedPiece
      ? 'Piece exceeds bed size'
      : plan.cuts.length ? `${plan.pieces.length} pieces` : 'No splits';
  }
  const [expanded, expand] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const preview = fontSample(p.text);
  const starterFonts = FONTS.filter((f, i) => f.file && (i < 3 || expanded || f.id === p.fontId));

  useLayoutEffect(() => {
    const root = grid.current;
    if (!root) return;
    let active = true;
    const fit = () => {
      if (!active) return;
      for (const sample of root.querySelectorAll<HTMLElement>('.sample')) {
        const text = sample.firstElementChild as HTMLElement;
        text.style.fontSize = `${Math.min(29, preview.fontSizePx)}px`;
        const width = text.getBoundingClientRect().width;
        if (!width || !sample.clientWidth) continue;
        const ratio = Math.min(1, (sample.clientWidth - 4) / width);
        const size = Math.floor(parseFloat(text.style.fontSize) * ratio * 2) / 2;
        sample.style.fontSize = `${Math.max(1, size)}px`;
        text.style.fontSize = '';
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(root);
    fit();
    void document.fonts.ready.then(fit);
    document.fonts.addEventListener('loadingdone', fit);
    return () => {
      active = false;
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', fit);
    };
  }, [p.text, p.fontId, expanded, preview.fontSizePx]);

  return (
    <div class="studio-design">
      <section aria-labelledby="studio-design-text">
        <label class="design-heading" id="studio-design-text" for="studio-sign-text">Sign text</label>
        <input
          id="studio-sign-text"
          class="design-text"
          type="text"
          value={p.text}
          maxLength={24}
          spellcheck={false}
          onInput={(event) => updateProject({ text: event.currentTarget.value })}
        />

        <h3 class="design-heading design-dimension-heading">Dimensions</h3>
        <div class="design-dimensions">
          <div class="design-field">
            <span id="studio-width-label">Width</span>
            <output class="design-measure design-width" aria-labelledby="studio-width-label">
              <span>{layout ? Math.round(layout.widthMm) : '—'}</span>
              <span>mm</span>
            </output>
          </div>
          <DimensionField
            label="Letter height"
            value={p.letterHeightMm}
            min={50} max={400} step={5}
            normalize={clampLetterHeight}
            set={(letterHeightMm) => updateProject({ letterHeightMm })}
          />
          <DimensionField
            label="Depth"
            value={p.depthMm}
            min={24} max={120} step={2}
            normalize={clampDepth}
            set={(depthMm) => updateProject({ depthMm })}
          />
        </div>
      </section>

      <section aria-labelledby="studio-type-heading">
        <div class="design-section-bar">
          <h3 class="design-heading" id="studio-type-heading">Lettering</h3>
          <button
            class="design-link"
            type="button"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            {expanded ? 'Fewer styles' : 'More styles'}
          </button>
        </div>
        <div class="font-grid" ref={grid}>
          {starterFonts.map((f) => (
            <button
              key={f.id}
              type="button"
              class="font-card"
              aria-pressed={f.id === p.fontId}
              onClick={() => updateProject({ fontId: f.id })}
            >
              <span class={`sample${preview.isExample ? ' sample-example' : ''}`} style={{ fontFamily: `'${f.cssFamily}', sans-serif` }}>
                <span>{preview.sample}</span>
              </span>
              <span class="fname">{f.cardName}</span>
            </button>
          ))}
        </div>
        <FontPicker />
      </section>

      <section aria-labelledby="studio-printer-heading">
        <label class="design-heading" id="studio-printer-heading" for="studio-printer">Printer</label>
        <select
          id="studio-printer"
          class="design-printer"
          value={printer.id}
          onChange={(event) => updateProject({ printerId: event.currentTarget.value })}
        >
          {PRINTERS.map((preset) => <option key={preset.id} value={preset.id}>{preset.maker} {preset.name}</option>)}
          {p.customBed && <option value="custom">My printer (custom bed)</option>}
        </select>
        <div class="design-printer-status">
          <span>{printer.bed.x} × {printer.bed.y} × {printer.bed.z} mm</span>
          <span class={`design-fit${tooDeep || oversizedPiece ? ' design-fit-warning' : ''}`} role="status">
            {fitLabel}
          </span>
        </div>
      </section>
    </div>
  );
}
