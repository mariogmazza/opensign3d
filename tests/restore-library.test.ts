import { catalogPreview } from '../src/text-layout/catalog-preview';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { inspectFont } from '../src/text-layout/private';
import { fontMatches, getCatalog, fetchFont } from '../src/text-layout/library.js';
import { layoutText, parseFont } from '../src/text-layout/layout';

it('filters the historical catalog to searchable, fixed styles',async()=>{
  const raw=readFileSync('public/fonts/catalog.json','utf8');
  vi.stubGlobal('fetch',async()=>new Response(raw));
  try{
    const {entries}=await getCatalog();
    expect(entries.length).toBe(3042);
    expect(entries.some(f=>fontMatches(f,'pacifico regular'))).toBe(true);
  } finally {vi.unstubAllGlobals()}
});
it('uses imported outlines and rejects missing glyphs or corrupt files',()=>{
  const bytes=Uint8Array.from(readFileSync('public/fonts/Anton-Regular.ttf')).buffer;
  expect(layoutText(inspectFont(bytes,'CAFE'),'CAFE',120).glyphCount).toBe(4);
  expect(()=>inspectFont(bytes,'🪐')).toThrow(/Missing characters/);
  expect(()=>inspectFont(new ArrayBuffer(5),'A')).toThrow();
});

it('draws distinct real outlines for the same words and never uses a fallback font', () => {
  const load = (name: string) => parseFont(Uint8Array.from(readFileSync('public/fonts/' + name)).buffer);
  const script = load('Sacramento-Regular.ttf');
  const bold = load('Anton-Regular.ttf');
  const a = catalogPreview(script, 'Sophia')!;
  const b = catalogPreview(bold, 'Sophia')!;
  expect(a.path).toMatch(/^M/);
  expect(b.path).toMatch(/^M/);
  expect(a.path).not.toBe(b.path);
  expect(catalogPreview(script, 'Sophia')!.path).not.toBe(catalogPreview(script, 'OPEN')!.path);
  expect(catalogPreview(script, '   ')).toEqual(catalogPreview(script, 'OPEN'));
  expect(catalogPreview(script, '🪐')).toBeNull();
  for (const result of [a, b]) {
    const box = result.viewBox.split(' ').map(Number);
    expect(box.length).toBe(4);
    expect(box.every(Number.isFinite)).toBe(true);
    expect(box[2]).toBeGreaterThan(0);
    expect(box[3]).toBeGreaterThan(0);
  }
});

it('cancels an offscreen preview fetch and still enforces the font byte limit', async () => {
  const abort = new AbortController();
  vi.stubGlobal('fetch', (_url: string, { signal }: { signal: AbortSignal }) => {
    return new Promise((_resolve, reject) => {
      if (signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
      else signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
  });
  try {
    const pending = fetchFont('https://example.invalid/font.ttf', 12, abort.signal);
    abort.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(8)));
    await expect(fetchFont('https://example.invalid/font.ttf', 12)).rejects.toThrow(/Unexpected font file size/);
  } finally { vi.unstubAllGlobals(); }
});
