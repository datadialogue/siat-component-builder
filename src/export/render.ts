import { renderToStaticMarkup } from 'react-dom/server';
import type { Common, Doc } from '../lib/types';
import { makeCtx } from '../lib/ctx';
import { getComponent } from '../components/registry';
import { normalizeStyle } from './style';
import { buildScript } from './script';
import { encodeState } from './state';
import { effectiveCommon, getGlobals } from '../lib/common';
import { applySizes, TEXT_SCALE, type SizeOptions } from './sizes';

const PREVIEW_ATTRS = ['data-sfub-path', 'data-sfub-edit', 'data-sfub-item'];

/**
 * Post-process rendered markup for AEM: normalise every style attribute,
 * remove <style> blocks (AEM drops them anyway) and preview-only attributes.
 */
export function finalizeForAEM(markup: string, keepPreviewAttrs = false, sizes?: SizeOptions): string {
  const tpl = document.createElement('template');
  tpl.innerHTML = markup;
  const frag = tpl.content;
  frag.querySelectorAll('style').forEach((s) => s.remove());
  // React 19 hoists <link rel="preload"> for eager images with real URLs; it would be a second root.
  frag.querySelectorAll('link[rel="preload"]').forEach((l) => l.remove());
  frag.querySelectorAll('[style]').forEach((el) => {
    const n = normalizeStyle(el.getAttribute('style')!);
    if (n) el.setAttribute('style', n);
    else el.removeAttribute('style');
  });
  // Text sizes need the part markers, so they run before those are stripped.
  if (sizes) applySizes(frag, sizes);
  if (!keepPreviewAttrs) frag.querySelectorAll('*').forEach((el) => PREVIEW_ATTRS.forEach((a) => el.removeAttribute(a)));
  return tpl.innerHTML;
}

/** Insert the script as the last child of the root element (keeps the snippet a single element). */
function appendScript(html: string, script: string): string {
  if (!script) return html;
  const i = html.lastIndexOf('</');
  if (i < 0) return html + script;
  return html.slice(0, i) + script + html.slice(i);
}

export interface RenderResult {
  html: string;
  error?: string;
}

export function renderDoc(doc: Doc, opts: { preview: boolean; includeState?: boolean; globals?: Common }): RenderResult {
  const def = getComponent(doc.component);
  if (!def) return { html: '', error: `Unknown component "${doc.component}"` };
  try {
    const common = effectiveCommon(def, doc.common, opts.globals);
    const ctx = makeCtx(common, doc.instanceId, opts.preview);
    const props = { ...def.defaults, ...doc.props };
    const markup = renderToStaticMarkup(def.render(props, ctx));
    let html = finalizeForAEM(markup, opts.preview, { parts: props._sizes, text: TEXT_SCALE[common.textSize] ?? 1 });
    const runtime = typeof def.runtime === 'function' ? def.runtime(props) : def.runtime;
    html = appendScript(html, buildScript(html, runtime));
    if (!opts.preview) {
      const header = `<!-- ${def.name} · SIAT Component Builder · paste into an AEM HTML component -->`;
      html = [header, opts.includeState ? encodeState(doc, opts.globals ?? getGlobals()) : '', html].filter(Boolean).join('\n');
    }
    return { html };
  } catch (e) {
    return { html: '', error: e instanceof Error ? e.message : String(e) };
  }
}
