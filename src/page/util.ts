import type { Common, Doc } from '../lib/types';
import { renderDoc, type RenderResult } from '../export/render';

/* Rendering every section on each keystroke would be slow; unchanged sections keep their doc object, so cache by it. */
const cache = new WeakMap<Doc, { g: Common; preview: boolean; state: boolean; r: RenderResult }>();
export function renderSection(doc: Doc, globals: Common, preview: boolean, includeState = false): RenderResult {
  const hit = cache.get(doc);
  if (hit && hit.g === globals && hit.preview === preview && hit.state === includeState) return hit.r;
  const r = renderDoc(doc, { preview, globals, includeState });
  cache.set(doc, { g: globals, preview, state: includeState, r });
  return r;
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/** Drag payload from the Add panel: "component" or "component:presetIndex". */
export const ADD_MIME = 'application/x-sfub-add';
export const addPayload = (component: string, preset = -1) => (preset >= 0 ? `${component}:${preset}` : component);
export function parsePayload(p: string): { component: string; preset: number } | null {
  if (!p) return null;
  const [component, preset] = p.split(':');
  return { component, preset: preset ? Number(preset) : -1 };
}

const LS_STATE = 'sfub:includeState';
export const includeStatePref = () => { try { return localStorage.getItem(LS_STATE) !== '0'; } catch { return true; } };
