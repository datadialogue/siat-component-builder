import { useEffect, useMemo, useRef, useState } from 'react';
import type { Doc } from '../lib/types';
import { useStore } from '../store';
import shim from '../editor/preview/clf4-shim.css?raw';
import { renderSection } from './util';

const RENDER_W = 1100;

/** A live, scaled-down render of a doc. Mounts when scrolled near; never interactive. */
export function Thumb({ doc, height = 132 }: { doc: Doc; height?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [w, setW] = useState(240);
  const globals = useStore((s) => s.globals);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width || 240));
    ro.observe(el);
    return () => { io.disconnect(); ro.disconnect(); };
  }, []);

  const srcDoc = useMemo(() => {
    if (!near) return '';
    const { html, error } = renderSection(doc, globals, false);
    return `<!doctype html><html><head><meta charset="utf-8"><style>${shim}</style><style>html,body{overflow:hidden;margin:0;background:#fff}body{padding:20px}.main__content,.main__content--content,.page-content,.page-content__main{display:block;padding:0;margin:0}</style></head><body><section class="main"><div class="main__content"><div class="main__content--content"><div class="page-content"><div class="page-content__main"><div class="html section">${error ? '' : html}</div></div></div></div></div></section></body></html>`;
  }, [doc, near, globals]);

  const scale = w / RENDER_W;
  return (
    <div ref={host} aria-hidden className="pointer-events-none relative w-full overflow-hidden bg-white" style={{ height }}>
      {srcDoc && (
        <iframe title="" tabIndex={-1} srcDoc={srcDoc} sandbox="allow-scripts allow-same-origin" loading="lazy"
          className="absolute top-0 left-0 origin-top-left border-0"
          style={{ width: RENDER_W, height: height / scale, transform: `scale(${scale})` }} />
      )}
    </div>
  );
}
