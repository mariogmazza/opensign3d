import { useEffect, useRef, useState } from 'preact/hooks';
import { ringsToSvgPath, layoutText, type TextLayoutResult } from '../text-layout/layout';
import { loadFont } from '../text-layout/fonts';
import { galleryCaptionWidthMm } from '../viewport/scene-data';
import { reducedMotion } from '../state/preview';
import { updateProject } from '../state/project';
import { buyItemAnchor, type BuyAnchorCtx, type BuyItemKey } from '../viewport/scene-data';
import { ledProduct } from '../led/products';
import type { ExportPermit } from '../checks/assess';
import { startWizard } from '../state/ui';

/**
 * Wave 8C Type B/C surfaces in ONE lazy chunk (loaded by Step 4 and
 * the landing via dynamic import): environment + PSU card minis,
 * the rain overlay, and the landing gallery. They are all below-fold
 * or card-level decorations, so keeping them out of the initial
 * bundle protects the 125 KB cap; the cards' text carries the
 * meaning until this chunk lands a beat later.
 */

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

/** §4.1 Type C rain overlay: one 2D canvas over the env stage.
 *  ~60 streaks falling ~1,200px/s, 30fps cap via timestamp gate,
 *  pauses when hidden/offscreen, pointer-events:none so orbit works
 *  through it. Reduced motion → one static frame at 40% opacity. */
export function RainOverlay(props: { zone: 'gutters' | 'full'; slantDeg: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = (canvas.width = canvas.clientWidth || 320);
    const H = (canvas.height = canvas.clientHeight || 240);
    interface Streak { x: number; y: number; len: number; speed: number }
    const inZone = () =>
      props.zone === 'full' ? Math.random() * W : Math.random() < 0.5 ? Math.random() * W * 0.18 : W * 0.82 + Math.random() * W * 0.18;
    const streaks: Streak[] = Array.from({ length: 60 }, () => ({
      x: inZone(),
      y: Math.random() * H,
      len: 10 + Math.random() * 6,
      speed: 1200 * (0.85 + Math.random() * 0.3),
    }));
    const slant = Math.tan((props.slantDeg * Math.PI) / 180);
    const draw = (alpha: number) => {
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(120,170,220,${alpha})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const st of streaks) {
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x + st.len * slant, st.y + st.len);
      }
      ctx.stroke();
    };
    if (reducedMotion) {
      draw(0.4);
      return;
    }
    let raf = 0;
    let last = 0;
    let prev = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) { prev = t; return; }
      const dt = Math.min(0.05, (t - prev) / 1000);
      prev = t;
      for (const st of streaks) {
        st.y += st.speed * dt;
        st.x += st.speed * dt * slant;
        if (st.y > H + 20) { st.y = -20; st.x = inZone(); }
      }
      if (t - last >= 33) { // 30fps cap
        last = t;
        draw(0.85);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [props.zone, props.slantDeg]);
  return (
    <canvas
      ref={ref}
      class="rain-canvas"
      data-anim={reducedMotion ? 'static' : 'live'}
      aria-hidden="true"
    />
  );
}

/** §7.2 gallery minis: real pipeline layouts (loadFont + layoutText
 *  at 100mm, ringsToSvgPath) rendered lazily on first scroll into
 *  view — no WebGL, no kernel, no hand-typed numbers. */
const GALLERY: Array<{
  word: string;
  fontId: string;
  style: 'front' | 'halo' | 'night' | 'colour';
  label: string;
}> = [
  { word: 'OPEN', fontId: 'anton', style: 'front', label: 'Front glow' },
  { word: 'CAFE', fontId: 'poppins-bold', style: 'halo', label: 'Halo' },
  { word: 'BAKERY', fontId: 'archivo-black', style: 'night', label: 'Night' },
  { word: 'PIZZA', fontId: 'anton', style: 'colour', label: 'Colour' },
  { word: 'Sophia', fontId: 'sacramento', style: 'night', label: 'Script' },
];

export function GalleryMinis() {
  const ref = useRef<HTMLDivElement>(null);
  const [layouts, setLayouts] = useState<Map<string, TextLayoutResult> | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void (async () => {
          const map = new Map<string, TextLayoutResult>();
          for (const g of GALLERY) {
            const font = await loadFont(g.fontId);
            map.set(g.word, layoutText(font, g.word, 100));
          }
          setLayouts(map);
        })();
      },
      { rootMargin: '120px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref}>
      <p class="lede">Previews — tap one to make it yours; the glow is drawn properly in Step 3.</p>
      <div class="gallery-row">
        {GALLERY.map((g) => {
          const layout = layouts?.get(g.word);
          const path = layout ? ringsToSvgPath(layout.rings, layout.heightMm) : '';
          const w = layout?.widthMm ?? 100;
          const h = layout?.heightMm ?? 100;
          const face =
            g.style === 'halo' ? '#21303E' : g.style === 'colour' ? '#FF6B57' : '#FFF3D6';
          const glowColor = g.style === 'colour' ? '#2FBF9B' : '#FFC53D';
          return (
            <button
              key={g.word}
              type="button"
              class="gallery-mini"
              aria-label={`Make the ${g.word} sign (${g.label})`}
              onClick={() => {
                updateProject({ text: g.word, fontId: g.fontId });
                startWizard();
              }}
            >
              <svg viewBox={`-8 -8 ${w + 16} ${h + 16}`} role="img" aria-label={`${g.word} in the ${g.label} style`}>
                {g.style === 'night' && (
                  <rect x="-8" y="-8" width={w + 16} height={h + 16} rx="6" fill="#0A1A2C" />
                )}
                {layout && (
                  <>
                    {(g.style === 'front' || g.style === 'halo' || g.style === 'night') && (
                      <path
                        d={path}
                        fill={glowColor}
                        fill-rule="evenodd"
                        opacity="0.85"
                        style={{ filter: 'blur(4px)' }}
                        transform="translate(0 0)"
                      />
                    )}
                    <path
                      d={path}
                      fill={face}
                      fill-rule="evenodd"
                      stroke={g.style === 'colour' ? '#2FBF9B' : 'none'}
                      stroke-width={g.style === 'colour' ? 3 : 0}
                    />
                  </>
                )}
              </svg>
              <span class="gallery-caption">
                {layout
                  ? `${layout.glyphCount} letters · ${galleryCaptionWidthMm(layout.widthMm)} mm wide at 150 mm tall`
                  : '…'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** §6.2 focus chips (Step 6): one chip per anchor that exists. */
export function BuyFocusChips(props: {
  ctx: BuyAnchorCtx;
  active: BuyItemKey | null;
  onToggle: (k: BuyItemKey) => void;
  fuseNote: string;
}) {
  const CHIPS: Array<[BuyItemKey, string]> = [
    ['psu', 'Power supply'],
    ['strip', 'LED strip'],
    ['gland', 'Cable gland'],
    ['gasket', 'Gasket'],
    ['fuses', 'Fuses & wire'],
    ['seams', 'Seams'],
    ['joints', 'Joints'],
  ];
  return (
    <>
      <div class="chip-row focus-chip-row" role="group" aria-label="See where each buy-list item goes">
        {CHIPS.map(([key, label]) =>
          buyItemAnchor(key, props.ctx) ? (
            <button
              key={key}
              type="button"
              class="chip buy-chip"
              aria-pressed={props.active === key}
              onClick={() => props.onToggle(key)}
            >
              {label}
            </button>
          ) : null,
        )}
        {props.active && (
          <button type="button" class="chip" onClick={() => props.onToggle(props.active!)}>
            Show everything
          </button>
        )}
      </div>
      {props.fuseNote && <p class="scene-note fuse-legend">{props.fuseNote}</p>}
    </>
  );
}

/** §6.2 tappable buy rows + the one on-screen LED strip row (the
 *  ZIP list is NOT changed — flagged in the wave notes). */
export function BuyRows(props: {
  permit: ExportPermit;
  env: string;
  ctx: BuyAnchorCtx;
  active: BuyItemKey | null;
  onToggle: (k: BuyItemKey) => void;
}) {
  const permit = props.permit;
  const product = ledProduct(permit.project.ledProductId);
  const bossSeams = permit.kernel.connectorOutcomes.filter(
    (o) => o.connector === 'boss' && o.applied,
  ).length;
  type Row = { label: string; qty: string; note?: string; anchor?: BuyItemKey };
  const rows: Row[] = [
    ...permit.power.partsList.map((i): Row => {
      const l = i.label.toLowerCase();
      return {
        label: i.label,
        qty: i.qty,
        note: i.note,
        anchor: l.includes('power supply') ? 'psu' : l.includes('fuse') || l.includes('wire') ? 'fuses' : undefined,
      };
    }),
    {
      label: `LED strip — ${product.name}`,
      qty: `${(permit.led.fittedLengthMm / 1000).toFixed(2)} m`,
      note: `Cut every ${product.cutEveryMm} mm — fitted inside your letters in Step 3`,
      anchor: 'strip',
    },
    ...(props.env !== 'indoor' && permit.weather.glandGlyphIndex != null
      ? [
          {
            label: 'Cable gland M12×1.5 / PG7',
            qty: '1',
            note: `for the printed boss on letter ${permit.layout.glyphs[permit.weather.glandGlyphIndex]?.char ?? ''}`,
            anchor: 'gland' as BuyItemKey,
          },
        ]
      : []),
    ...(props.env !== 'indoor'
      ? [
          {
            label: 'Neutral-cure silicone / MS-polymer sealant',
            qty: '1 tube',
            note: 'for the inside seam beads (never acetoxy near electronics)',
            anchor: 'seams' as BuyItemKey,
          },
        ]
      : []),
    ...(bossSeams > 0
      ? [
          {
            label: 'M3 heat-set inserts + M3 × 12 socket screws',
            qty: `${bossSeams} pair${bossSeams > 1 ? 's' : ''}`,
            note: 'one pair per screw-boss seam (the reversible joints on your assembly map)',
            anchor: 'joints' as BuyItemKey,
          },
        ]
      : []),
  ];
  return (
    <ul class="num-list">
      {rows.map((r) => {
        const tappable = r.anchor && buyItemAnchor(r.anchor, props.ctx);
        const body = (
          <>
            <b>{r.label}</b> — {r.qty}
            {r.note ? ` · ${r.note}` : ''}
          </>
        );
        return (
          <li key={r.label}>
            {tappable ? (
              <button
                type="button"
                class="buy-rowbtn"
                aria-pressed={props.active === r.anchor}
                onClick={() => props.onToggle(r.anchor!)}
              >
                {body}
              </button>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}
