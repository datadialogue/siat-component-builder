import type { Common } from '../lib/types';

/*
 * Text sizing that needs no component code. Runs on the rendered markup:
 *  - per-part sizes: every element a component marks with ctx.edit(path, 'text' | 'rich')
 *    is a "part". Its key drops list indices, so "cards.2.title" → "cards/title" and one
 *    setting sizes that part in every card. Stored as percentages in props._sizes.
 *  - the shared "Text size" setting scales every px font size in the snippet.
 */

export const TEXT_SCALE: Record<Common['textSize'], number> = { sm: 0.9, md: 1, lg: 1.12, xl: 1.25 };
export const SIZE_MIN = 50;
export const SIZE_MAX = 250;

/** "rows.0.cards.2.title" → "rows/cards/title" */
export const partKey = (path: string) => path.split('.').filter((s) => !/^\d+$/.test(s)).join('/');

const round = (n: number) => String(Math.round(n * 100) / 100);
const scaleUnits = (value: string, k: number, units: string) =>
  value.replace(new RegExp(`(-?\\d*\\.?\\d+)(${units})\\b`, 'g'), (_, n, u) => `${round(parseFloat(n) * k)}${u}`);

/** Scale one declaration in a normalised style string ("prop:value;…"). Returns null if absent. */
function scaleDecl(style: string, prop: string, k: number, units: string): string | null {
  const re = new RegExp(`(^|;)${prop}:([^;]*);`);
  const m = re.exec(style);
  if (!m) return null;
  return style.replace(re, `${m[1]}${prop}:${scaleUnits(m[2], k, units)};`);
}

function scaleEl(el: Element, k: number, units: string, fallbackEm: boolean) {
  let st = el.getAttribute('style') ?? '';
  const fs = scaleDecl(st, 'font-size', k, units);
  if (fs !== null) st = fs;
  else if (fallbackEm) st += `font-size:${round(k)}em;`;
  const lh = scaleDecl(st, 'line-height', k, 'px');
  if (lh !== null) st = lh;
  if (st) el.setAttribute('style', st);
}

export interface SizeOptions {
  /** part key → percent */
  parts?: Record<string, number | undefined>;
  /** multiplier for every px font size */
  text?: number;
}

/** Apply sizes to a fragment whose styles are already normalised. Needs data-sfub-path/-edit still present. */
export function applySizes(frag: DocumentFragment | Element, opts: SizeOptions) {
  const parts = opts.parts ?? {};
  if (Object.values(parts).some((v) => v && v !== 100)) {
    frag.querySelectorAll('[data-sfub-path][data-sfub-edit="text"], [data-sfub-path][data-sfub-edit="rich"]').forEach((el) => {
      const pct = parts[partKey(el.getAttribute('data-sfub-path')!)];
      if (!pct || pct === 100) return;
      const k = Math.max(SIZE_MIN, Math.min(SIZE_MAX, pct)) / 100;
      // The part itself: px or em (em is relative to an unscaled parent).
      scaleEl(el, k, 'px|em', true);
      // Inside it, only absolute sizes; em children follow the part.
      el.querySelectorAll('[style]').forEach((d) => scaleEl(d, k, 'px', false));
    });
  }
  const t = opts.text ?? 1;
  if (t !== 1) frag.querySelectorAll('[style]').forEach((el) => scaleEl(el, t, 'px', false));
}

/** Text parts present in preview markup, in order, with one sample path each. */
export function partsInMarkup(html: string): { key: string; sample: string }[] {
  const seen = new Map<string, string>();
  for (const m of html.matchAll(/<[^>]*\bdata-sfub-path="([^"]+)"[^>]*>/g)) {
    if (!/\bdata-sfub-edit="(text|rich)"/.test(m[0])) continue;
    const key = partKey(m[1]);
    if (!seen.has(key)) seen.set(key, m[1]);
  }
  return [...seen].map(([key, sample]) => ({ key, sample }));
}
