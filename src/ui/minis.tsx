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

/** §4.1 environment card mini (Type B): a 100%×54px static scene
 *  strip — three fixed drawings of PLACES (not the user's sign), so
 *  no data and no honesty chip. */
export function EnvMini(props: { env: 'indoor' | 'sheltered' | 'exposed' }) {
  const rain = (xs: number[]) => (
    <>
      {xs.map((x, i) => (
        <line key={i} x1={x} y1={6 + (i % 3) * 5} x2={x - 3} y2={16 + (i % 3) * 5} stroke="#2E7CF6" stroke-width="1.8" stroke-linecap="round" opacity="0.75" />
      ))}
    </>
  );
  return (
    <svg
      class="env-mini"
      width="100%"
      height="54"
      viewBox="0 0 200 54"
      preserveAspectRatio="none"
      role="img"
      aria-label={
        props.env === 'indoor'
          ? 'Indoors: a warm room'
          : props.env === 'sheltered'
            ? 'Sheltered: a sign under a porch roof, rain at the edges'
            : 'Open weather: sun and rain everywhere'
      }
    >
      {props.env === 'indoor' && (
        <>
          <rect x="0" y="0" width="200" height="54" fill="#F7E8CE" />
          <rect x="0" y="44" width="200" height="10" fill="#D9C39A" />
          <circle cx="168" cy="14" r="5" fill="#FFC53D" />
          <circle cx="168" cy="14" r="11" fill="#FFC53D" opacity="0.3" />
          <rect x="72" y="18" width="56" height="22" rx="3" fill="#2E7CF6" />
          <rect x="78" y="23" width="44" height="12" rx="2" fill="#FFF3D6" />
        </>
      )}
      {props.env === 'sheltered' && (
        <>
          <rect x="0" y="0" width="200" height="54" fill="#DCE9F2" />
          <rect x="0" y="44" width="200" height="10" fill="#B9C4CE" />
          <path d="M30 16 L100 4 L170 16" fill="none" stroke="#8A6F4D" stroke-width="4" stroke-linecap="round" />
          <rect x="74" y="22" width="52" height="20" rx="3" fill="#2E7CF6" />
          <rect x="80" y="27" width="40" height="10" rx="2" fill="#FFF3D6" />
          {rain([8, 18, 182, 192])}
        </>
      )}
      {props.env === 'exposed' && (
        <>
          <rect x="0" y="0" width="200" height="54" fill="#C4D6E4" />
          <circle cx="178" cy="10" r="7" fill="#FFC53D" />
          <ellipse cx="34" cy="10" rx="20" ry="7" fill="#8A9BA8" />
          <ellipse cx="52" cy="7" rx="14" ry="6" fill="#71808E" />
          <rect x="74" y="24" width="52" height="20" rx="3" fill="#2E7CF6" />
          <rect x="80" y="29" width="40" height="10" rx="2" fill="#FFF3D6" />
          {rain([16, 44, 70, 104, 138, 164, 190])}
        </>
      )}
    </svg>
  );
}

/** §4.2 PSU card mini (Type B): a static SVG from REAL data at render
 *  time — the sign outline in back-view grey, the brick rectangle at
 *  the normalised psuPos, and straight lines brick → each wire hole.
 *  One drawing function; the three locations differ only in data. */
export function PsuMini(props: {
  ringsPath: string;
  heightMm: number;
  widthMm: number;
  psuPos: { x: number; y: number };
  dims: [number, number, number];
  holes: Array<{ x: number; y: number } | null>;
  disabled?: boolean;
}) {
  const { psuPos, dims, heightMm } = props;
  const bw = dims[0];
  const bh = dims[1];
  const pad = 26;
  const minX = Math.min(0, psuPos.x - bw / 2) - pad;
  const maxX = Math.max(props.widthMm, psuPos.x + bw / 2) + pad;
  const minY = Math.min(0, psuPos.y - bh / 2) - pad;
  const maxY = Math.max(heightMm, psuPos.y + bh / 2) + pad;
  const vbW = maxX - minX;
  const vbH = maxY - minY;
  // Sign space is y-up; SVG is y-down. The rings path already lives
  // in SVG coords (ringsToSvgPath flips with heightMm), so every
  // sign-space y converts with the same flip.
  const sy = (y: number) => heightMm - y;
  const brickX = psuPos.x - bw / 2;
  const brickY = sy(psuPos.y + bh / 2);
  return (
    <svg
      class="psu-mini"
      width="100%"
      height="54"
      viewBox={`${minX} ${heightMm - maxY} ${vbW} ${vbH}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Where the power supply sits, drawn from your wiring plan"
      style={{ opacity: props.disabled ? 0.35 : 1 }}
    >
      <path
        d={props.ringsPath}
        fill="#B9C4CE"
        fill-rule="evenodd"
        stroke="#71808E"
        stroke-width={Math.max(1.5, vbW * 0.006)}
      />
      {props.holes.map((h, i) =>
        h ? (
          <line
            key={i}
            x1={psuPos.x}
            y1={sy(psuPos.y)}
            x2={h.x}
            y2={sy(h.y)}
            stroke="#E8A100"
            stroke-width={Math.max(1.5, vbW * 0.006)}
          />
        ) : null,
      )}
      <rect
        x={brickX}
        y={brickY}
        width={bw}
        height={bh}
        rx={Math.min(8, bh * 0.2)}
        fill="#33475B"
        stroke="#FFC53D"
        stroke-width={Math.max(1.5, vbW * 0.006)}
      />
    </svg>
  );
}
