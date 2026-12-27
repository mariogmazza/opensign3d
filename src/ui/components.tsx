import type { ComponentChildren } from 'preact';
import { ringsToSvgPath, type TextLayoutResult } from '../text-layout/layout';

/* Shared components for the B×C mix: Bright Studio cards/buttons, with
   Blueprint Atelier dimension plates set into them. All targets ≥48px,
   thumb-first (Mario's mobile-first rule, 2026-12-22). */

export function Card(props: { children: ComponentChildren; className?: string }) {
  return <section class={`card ${props.className ?? ''}`}>{props.children}</section>;
}

export function BigButton(props: {
  children: ComponentChildren;
  onClick?: () => void;
  blue?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      class={`big-button ${props.blue ? 'blue' : ''}`}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      {props.children}
    </button>
  );
}

export const STEP_NAMES = ['Words', 'Size', 'Light', 'Place', 'Look', 'Print'] as const;

export function StepBar(props: {
  step: number; // 1..6
  onBack: () => void;
  onNext: () => void;
  nextLabel?: string;
  isLast?: boolean;
}) {
  const name = STEP_NAMES[props.step - 1];
  return (
    <div class="stepbar">
      <div class="stepbar-inner" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 0 }}>
        <p class="step-caption">
          Step {props.step} of 6 · {name}
        </p>
        <div class="step-dots" aria-hidden="true">
          {STEP_NAMES.map((n, i) => (
            <span key={n} class={`dot ${i + 1 < props.step ? 'done' : i + 1 === props.step ? 'now' : ''}`} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="button" class="back-btn" onClick={props.onBack} aria-label="Back">
            ←
          </button>
          <button type="button" class="next-btn" onClick={props.onNext}>
            {props.nextLabel ?? (props.isLast ? 'Finish' : `Next: ${STEP_NAMES[props.step] ?? ''}`)}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- DimensionPlate ---------------- */

export interface DimensionPlateProps {
  /** Friendly plate label, e.g. "Your sign, to scale". */
  figLabel: string;
  layout: TextLayoutResult | null;
  /** Used until the layout lands, and for the height value. */
  letterHeightMm: number;
  fallbackText: string;
  fontFamily: string;
  /** Drafter's note under the drawing (plain words + the check). */
  note?: ComponentChildren;
  onTapDimension?: (which: 'height' | 'width') => void;
}

export function DimensionPlate(props: DimensionPlateProps) {
  const layout = props.layout;
  const h = layout ? layout.heightMm : props.letterHeightMm;
  const w = layout
    ? layout.widthMm
    : Math.max(40, props.fallbackText.trim().length * props.letterHeightMm * 0.62);
  const padL = Math.max(46, h * 0.32);
  const padT = 12;
  const padB = 44;
  const padR = 14;
  const totalW = padL + w + padR;
  const totalH = padT + h + padB;
  const dimX = padL - 20;
  const dimY = padT + h + 24;
  const fmt = (v: number) => `${Math.round(v)} mm`;
  const hLabel = `↕ ${fmt(h)} — tap to change`;
  const wLabel = `↔ ${fmt(w)}`;

  return (
    <div class="plate">
      <div class="plate-head">
        <span>{props.figLabel}</span>
        <span>to scale</span>
      </div>
      <div class="plate-svg-wrap">
      <svg
        viewBox={`0 0 ${totalW} ${totalH}`}
        role="img"
        aria-label={`Drawing of your sign, ${fmt(w)} wide and ${fmt(h)} tall`}
      >
        {/* the word itself */}
        {layout ? (
          <path
            d={ringsToSvgPath(layout.rings, layout.heightMm)}
            transform={`translate(${padL} ${padT})`}
            fill="#FFF3D6"
            fill-rule="evenodd"
            stroke="#2E7CF6"
            stroke-width={Math.max(1, h * 0.008)}
          />
        ) : (
          <text
            x={padL + w / 2}
            y={padT + h * 0.78}
            text-anchor="middle"
            font-family={props.fontFamily}
            font-size={h * 0.92}
            fill="#FFF3D6"
            stroke="#2E7CF6"
            stroke-width={Math.max(0.6, h * 0.006)}
          >
            {props.fallbackText || 'OPEN'}
          </text>
        )}

        {/* height dimension (left) — the tap target is the HTML
            overlay below, sized in px; this group is visual only */}
        <g class="dim-hit">
          <rect x={dimX - 22} y={padT - 6} width={40} height={h + 12} fill="transparent" />
          <line x1={padL - 6} y1={padT} x2={dimX - 4} y2={padT} stroke="#2E7CF6" stroke-width="1" />
          <line x1={padL - 6} y1={padT + h} x2={dimX - 4} y2={padT + h} stroke="#2E7CF6" stroke-width="1" />
          <line x1={dimX} y1={padT} x2={dimX} y2={padT + h} stroke="#2E7CF6" stroke-width="1.4" />
          <polygon points={`${dimX},${padT} ${dimX - 4},${padT + 9} ${dimX + 4},${padT + 9}`} fill="#2E7CF6" />
          <polygon
            points={`${dimX},${padT + h} ${dimX - 4},${padT + h - 9} ${dimX + 4},${padT + h - 9}`}
            fill="#2E7CF6"
          />
          <rect
            x={dimX - 8 - (hLabel.length * Math.max(11, h * 0.085) * 0.62) / 2}
            y={padT + h / 2 - Math.max(11, h * 0.085) * 0.85}
            width={hLabel.length * Math.max(11, h * 0.085) * 0.62}
            height={Math.max(11, h * 0.085) * 1.7}
            rx={Math.max(11, h * 0.085) * 0.85}
            fill="#E7F1FF"
            transform={`rotate(-90 ${dimX - 8} ${padT + h / 2})`}
          />
          <text
            x={dimX - 8}
            y={padT + h / 2}
            transform={`rotate(-90 ${dimX - 8} ${padT + h / 2})`}
            text-anchor="middle"
            dominant-baseline="middle"
            font-family="var(--font-ui)"
            font-weight="800"
            font-size={Math.max(11, h * 0.085)}
            fill="#1B5FD9"
          >
            {hLabel}
          </text>
        </g>

        {/* width dimension (below) — visual only, overlay taps */}
        <g class="dim-hit">
          <rect x={padL - 6} y={dimY - 20} width={w + 12} height={38} fill="transparent" />
          <line x1={padL} y1={padT + h + 6} x2={padL} y2={dimY + 4} stroke="#2E7CF6" stroke-width="1" />
          <line x1={padL + w} y1={padT + h + 6} x2={padL + w} y2={dimY + 4} stroke="#2E7CF6" stroke-width="1" />
          <line x1={padL} y1={dimY} x2={padL + w} y2={dimY} stroke="#2E7CF6" stroke-width="1.4" />
          <polygon points={`${padL},${dimY} ${padL + 9},${dimY - 4} ${padL + 9},${dimY + 4}`} fill="#2E7CF6" />
          <polygon
            points={`${padL + w},${dimY} ${padL + w - 9},${dimY - 4} ${padL + w - 9},${dimY + 4}`}
            fill="#2E7CF6"
          />
          <rect
            x={padL + w / 2 - (wLabel.length * Math.max(11, h * 0.085) * 0.62) / 2}
            y={dimY + Math.max(13, h * 0.1) - Math.max(11, h * 0.085) * 0.95}
            width={wLabel.length * Math.max(11, h * 0.085) * 0.62}
            height={Math.max(11, h * 0.085) * 1.7}
            rx={Math.max(11, h * 0.085) * 0.85}
            fill="#E7F1FF"
          />
          <text
            x={padL + w / 2}
            y={dimY + Math.max(13, h * 0.1)}
            text-anchor="middle"
            dominant-baseline="middle"
            font-family="var(--font-ui)"
            font-weight="800"
            font-size={Math.max(11, h * 0.085)}
            fill="#1B5FD9"
          >
            {wLabel}
          </text>
        </g>
      </svg>
      {props.onTapDimension && (
        <>
          {/* Dimension tap targets as HTML overlays (Phase 9 audit):
              an SVG hit rect shrinks below 48 px whenever a long word
              scales the drawing down, so the real targets are px-sized
              buttons laid over the dimension lines. */}
          <button
            type="button"
            class="dim-tap"
            aria-label={`Letter height ${fmt(h)}. Tap to change.`}
            onClick={() => props.onTapDimension?.('height')}
            style={{
              left: '0',
              top: `${(padT / totalH) * 100}%`,
              height: `${(h / totalH) * 100}%`,
              width: `max(48px, ${((dimX + 16) / totalW) * 100}%)`,
            }}
          />
          <button
            type="button"
            class="dim-tap"
            aria-label={`Sign width ${fmt(w)}. Tap to change letter height.`}
            onClick={() => props.onTapDimension?.('width')}
            style={{
              left: `${(padL / totalW) * 100}%`,
              width: `${(w / totalW) * 100}%`,
              top: `${(((dimY - 22) / totalH) * 100).toFixed(2)}%`,
              height: `max(48px, ${(((totalH - dimY + 22) / totalH) * 100).toFixed(2)}%)`,
            }}
          />
        </>
      )}
      </div>
      {props.note ? <p class="plate-note">{props.note}</p> : null}
    </div>
  );
}

/* ---------------- StepperSheet ---------------- */

export function StepperSheet(props: {
  open: boolean;
  title: string;
  sub?: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  onClose: () => void;
}) {
  if (!props.open) return null;
  const clamp = (v: number) => Math.min(props.max, Math.max(props.min, v));
  return (
    <div class="sheet-scrim" onClick={props.onClose}>
      <div class="sheet" role="dialog" aria-label={props.title} onClick={(e) => e.stopPropagation()}>
        <h3>{props.title}</h3>
        {props.sub ? <p class="sheet-sub">{props.sub}</p> : null}
        <div class="sheet-value">
          {props.value}
          <span style={{ fontSize: 20, color: 'var(--muted)' }}> {props.unit}</span>
        </div>
        <div class="sheet-steppers">
          <button
            type="button"
            aria-label="Smaller"
            onClick={() => props.onChange(clamp(props.value - props.step))}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Bigger"
            onClick={() => props.onChange(clamp(props.value + props.step))}
          >
            +
          </button>
        </div>
        <BigButton blue onClick={props.onClose}>
          Done
        </BigButton>
      </div>
    </div>
  );
}
