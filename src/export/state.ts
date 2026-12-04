import LZString from 'lz-string';
import type { Common, Doc } from '../lib/types';
import { DEFAULT_COMMON } from '../theme/theme';

/**
 * The builder state is embedded in an HTML comment at the top of an export so a
 * snippet copied back out of AEM can be re-opened and edited.
 * Base64 never contains "--", so it is safe inside a comment.
 */
const RE = /<!--\s*sfub:v1:([A-Za-z0-9+/=]+)\s*-->/;

/** `globals` (the global settings at export time) is stored as a diff from the SFU defaults. */
export function encodeState(doc: Doc, globals?: Common): string {
  const g: Record<string, any> = {};
  if (globals) for (const [k, v] of Object.entries(globals)) if ((DEFAULT_COMMON as any)[k] !== v) g[k] = v;
  const payload = JSON.stringify({ c: doc.component, p: doc.props, m: doc.common, n: doc.name, i: doc.instanceId, v: doc.v ?? 2, ...(Object.keys(g).length ? { g } : {}) });
  return `<!--sfub:v1:${LZString.compressToBase64(payload)}-->`;
}

export type DecodedDoc = Doc & { globals?: Partial<Common> };

export function decodeState(html: string): DecodedDoc | null {
  const m = RE.exec(html);
  if (!m) return null;
  try {
    const raw = LZString.decompressFromBase64(m[1]);
    if (!raw) return null;
    const o = JSON.parse(raw);
    return { component: o.c, props: o.p, common: o.m ?? {}, name: o.n || '', instanceId: o.i || newInstanceId(), v: o.v, ...(o.v >= 2 ? { globals: { ...DEFAULT_COMMON, ...(o.g ?? {}) } } : {}) };
  } catch {
    return null;
  }
}

export function newInstanceId(): string {
  return Math.random().toString(36).slice(2, 7);
}
