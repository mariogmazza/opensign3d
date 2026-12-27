import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { inspectFont } from '../src/text-layout/private';
import { fontMatches, getCatalog } from '../src/text-layout/library.js';
import { layoutText } from '../src/text-layout/layout';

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
