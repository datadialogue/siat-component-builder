/**
 * Per-part text sizes, the shared Text size setting, and chip corners.
 */
import { describe, it, expect } from 'vitest';
import { getComponent } from '../src/components/registry';
import { renderDoc } from '../src/export/render';
import { lintForAEM } from '../src/export/lint';
import { partKey, partsInMarkup } from '../src/export/sizes';
import { DEFAULT_COMMON } from '../src/theme/theme';
import type { Doc } from '../src/lib/types';

const doc = (component: string, props: Record<string, any> = {}, common: Doc['common'] = {}): Doc => ({
  component, props: { ...structuredClone(getComponent(component)!.defaults), ...props }, common, instanceId: 's1', name: component, v: 2,
});
const html = (d: Doc) => renderDoc(d, { preview: false, globals: DEFAULT_COMMON }).html;
const titleSize = (h: string) => {
  const tpl = document.createElement('template');
  tpl.innerHTML = h;
  return [...tpl.content.querySelectorAll('h3')].map((e) => (e as HTMLElement).style.fontSize);
};

describe('part keys', () => {
  it('drop list indices', () => {
    expect(partKey('rows.0.cards.12.title')).toBe('rows/cards/title');
    expect(partKey('heading')).toBe('heading');
  });
  it('are found in preview markup', () => {
    const prev = renderDoc(doc('card-grid'), { preview: true, globals: DEFAULT_COMMON }).html;
    const keys = partsInMarkup(prev).map((p) => p.key);
    expect(keys).toContain('cards/title');
  });
});

describe('per-part sizes', () => {
  const base = html(doc('card-grid'));
  const big = html(doc('card-grid', { _sizes: { 'cards/title': 150 } }));

  it('scale that part in every item', () => {
    const [a, b] = [titleSize(base), titleSize(big)];
    expect(a.length).toBeGreaterThan(1);
    a.forEach((s, i) => expect(parseFloat(b[i])).toBeCloseTo(parseFloat(s) * 1.5, 1));
  });
  it('leave other parts and export no builder attributes', () => {
    expect(big).not.toMatch(/data-sfub-(path|edit|item)/);
    expect(lintForAEM(big).filter((i) => i.level === 'error')).toEqual([]);
    expect(big.replace(/<h3[^>]*>/g, '')).toBe(base.replace(/<h3[^>]*>/g, ''));
  });
  it('preview keeps markers so editing still works', () => {
    expect(renderDoc(doc('card-grid', { _sizes: { 'cards/title': 150 } }), { preview: true }).html).toMatch(/data-sfub-path="cards\.0\.title"/);
  });
});

describe('Text size setting', () => {
  it('scales every px font size', () => {
    const xl = html(doc('card-grid', {}, { textSize: 'xl' }));
    titleSize(html(doc('card-grid'))).forEach((s, i) => expect(parseFloat(titleSize(xl)[i])).toBeCloseTo(parseFloat(s) * 1.25, 1));
  });
});

describe('chips follow the corner setting', () => {
  it('square by default (SFU), round at M', () => {
    const sq = html(doc('showcase'));
    const md = html(doc('showcase', {}, { radius: 'md' }));
    expect(sq).not.toMatch(/border-radius:999px/);
    expect(md).toMatch(/border-radius:999px/);
  });
});
