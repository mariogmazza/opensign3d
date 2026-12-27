import { MATERIALS, material, type MaterialId } from '../data/materials';
import type { Printer } from '../data/printers';
import type { SplitPlan } from '../splitting/planner';

/**
 * Wave 8 Type B minis (§0.1): inline SVG only — NEVER WebGL, zero
 * animation frames, drawn from the same real data as the stages.
 */

/** §2.3 finish strip: a 56×36 tile with the letter A in the material's
 *  finish — PLA a soft even gradient, PETG a hard diagonal white
 *  highlight band, ASA flat with no highlight — plus the finish label. */
export function FinishStrip(props: { materialId: MaterialId; showLabel?: boolean }) {
  const m = MATERIALS[props.materialId];
  const gid = `fin-${props.materialId}`;
  return (
    <span class="finish-wrap">
      <svg
        class="finish-strip"
        width="56"
        height="36"
        viewBox="0 0 56 36"
        role="img"
        aria-label={`${m.name} finish: ${m.finish.label}`}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#FFFFFF" stop-opacity={props.materialId === 'pla' ? 0.35 : 0} />
            <stop offset="0.5" stop-color="#FFFFFF" stop-opacity={props.materialId === 'pla' ? 0.12 : 0} />
            <stop offset="1" stop-color="#FFFFFF" stop-opacity="0" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="54" height="34" rx="7" fill="#C7D0D9" />
        {props.materialId !== 'asa' && <rect x="1" y="1" width="54" height="34" rx="7" fill={`url(#${gid})`} />}
        {props.materialId === 'petg' && (
          // Hard diagonal highlight band at 30°.
          <polygon points="18,35 38,1 48,1 28,35" fill="#FFFFFF" opacity="0.85" />
        )}
        <text
          x="28"
          y="26"
          text-anchor="middle"
          font-size="21"
          font-weight="800"
          fill="#33475B"
          font-family="var(--font-display)"
        >
          A
        </text>
      </svg>
      {props.showLabel !== false && <span class="finish-label">{m.finish.label}</span>}
    </span>
  );
}

/** §2.2 bed mini: an SVG rectangle at the bed's TRUE aspect ratio;
 *  dots inside = the real piece count on that printer (drawn dots cap
 *  at 24, then a "+N" label). The selected printer's mini is
 *  accent-filled. */
export function BedMini(props: { printer: Printer; plan?: SplitPlan; selected: boolean }) {
  const { printer, plan, selected } = props;
  const scale = Math.min(84 / printer.bed.x, 52 / printer.bed.y);
  const w = Math.round(printer.bed.x * scale);
  const h = Math.round(printer.bed.y * scale);
  const n = plan?.pieces.length ?? 0;
  const drawn = Math.min(n, 24);
  const cols = Math.max(1, Math.ceil(Math.sqrt(drawn * Math.max(1, w / h))));
  const rows = Math.max(1, Math.ceil(drawn / cols));
  const dots: Array<{ cx: number; cy: number }> = [];
  for (let i = 0; i < drawn; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    dots.push({
      cx: ((c + 0.5) / cols) * w,
      cy: ((r + 0.5) / rows) * h,
    });
  }
  return (
    <svg
      class="bed-mini"
      width={w + 26}
      height={h}
      viewBox={`0 0 ${w + 26} ${h}`}
      role="img"
      aria-label={`${printer.name} bed with ${n} pieces`}
    >
      <rect
        x="1"
        y="1"
        width={w - 2}
        height={h - 2}
        rx="4"
        fill={selected ? 'rgba(46,124,246,0.30)' : 'rgba(46,124,246,0.08)'}
        stroke={selected ? '#2E7CF6' : '#B9C4CE'}
        stroke-width="1.5"
      />
      {dots.map((d, i) => (
        <circle key={i} cx={d.cx} cy={d.cy} r="2.4" fill={selected ? '#1B5FD9' : '#2E7CF6'} />
      ))}
      {n > 24 && (
        <text x={w + 3} y={h / 2 + 4} font-size="11" font-weight="800" fill="#1B5FD9">
          +{n - 24}
        </text>
      )}
    </svg>
  );
}

export function finishLabel(materialId: string): string {
  return material(materialId).finish.label;
}
