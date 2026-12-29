import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type opentype from 'opentype.js';
import { parseFont } from '../text-layout/layout';
import { fetchFont, upstreamURL, type Entry } from '../text-layout/library.js';
import { catalogPreview } from '../text-layout/catalog-preview';

/** Preview only currently visible rows. Abort scrolling/search requests
 * and release parsed fonts when they leave the viewport; never store
 * previews or register them as the project's chosen font. */
export function CatalogFontSample({ entry, revision, text }: { entry: Entry; revision: string; text: string }) {
  const host = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [font, setFont] = useState<opentype.Font>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([result]) => setVisible(result?.isIntersecting ?? false));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) {
      setFont(undefined);
      setFailed(false);
      return;
    }
    const controller = new AbortController();
    setFailed(false);
    void fetchFont(upstreamURL(revision, entry.path), entry.bytes, controller.signal)
      .then(buffer => {
        if (!controller.signal.aborted) {
          const parsed = parseFont(buffer);
          if (parsed.tables.fvar) throw Error('Variable font');
          setFont(parsed);
        }
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [entry.id, entry.path, entry.bytes, revision, visible]);

  const sample = useMemo(() => {
    if (!font) return null;
    try { return catalogPreview(font, text); }
    catch { return null; }
  }, [font, text]);

  return <span class="catalog-font-sample" ref={host}>
    {sample ? <svg viewBox={sample.viewBox} aria-hidden="true" focusable="false" data-font-sample="ready">
      <path d={sample.path} fill="currentColor" />
    </svg> : <span class="catalog-sample-status" data-font-sample={failed ? 'unavailable' : font ? 'missing' : 'loading'}>
      {failed ? 'Preview unavailable' : font ? 'Letters not supported' : 'Loading preview…'}
    </span>}
  </span>;
}
