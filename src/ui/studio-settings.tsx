import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import './studio-settings.css';

const paths = {
  front: 'M5 7h14v10H5z M9 3v2m6-2v2m-6 14v2m6-2v2',
  halo: 'M8 8h8v8H8z M5 5h14v14H5z',
  sides: 'M8 6h8v12H8z M4 7v10m16-10v10',
  'front-sides': 'M7 6h10v12H7z M3 7v10m18-10v10M12 3v1m0 16v1',
  neon: 'M3 15c3 0 3-6 6-6s3 6 6 6 3-6 6-6',
  none: 'M5 12h14',
  indoor: 'm3 11 9-8 9 8 M6 9v11h12V9 M10 20v-6h4v6',
  sheltered: 'm3 10 9-6 9 6H3 M6 10v10m12-10v10M4 20h16',
  exposed: 'M6 15a4 4 0 0 1 0-8 5 5 0 0 1 9-1 4.5 4.5 0 1 1 3 9H6m2 2-1 3m6-3-1 3m6-3-1 3',
};

export function SettingIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg class="setting-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function SettingDetails({ title, children, reveal }: { title: string; children: ComponentChildren; reveal?: object }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!reveal || !panel.current) return;
    panel.current.open = true;
    setOpen(true);
    const frame = requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [reveal]);
  return (
    <details ref={panel} class="setting-details" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{title}</summary>
      {open && <div class="setting-content">{children}</div>}
    </details>
  );
}
