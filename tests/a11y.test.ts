import { describe, it, expect } from 'vitest';
import { components } from '../src/components/registry';
import { renderDoc } from '../src/export/render';
import { lintAccessibility } from '../src/export/a11y';
import { DEFAULT_COMMON } from '../src/theme/theme';
import type { Doc } from '../src/lib/types';

function docFor(id: string, overrides?: Partial<Doc>): Doc {
  const def = components.find((c) => c.id === id)!;
  return {
    component: id,
    props: structuredClone(def.defaults),
    common: { ...DEFAULT_COMMON, ...def.commonDefaults },
    instanceId: 'a11y1',
    name: def.name,
    ...overrides,
  };
}

describe('Accessibility & ARIA linter', () => {
  it('flags images missing an alt attribute as an error', () => {
    const issues = lintAccessibility('<div style="margin:0;"><img src="/content/dam/test.jpg" /></div>');
    expect(issues.some((i) => i.code === 'a11y-img-no-alt' && i.level === 'error')).toBe(true);
  });

  it('flags placeholder alt text as a warning', () => {
    const issues = lintAccessibility('<div style="margin:0;"><img src="/content/dam/test.jpg" alt="Placeholder image 1" /></div>');
    expect(issues.some((i) => i.code === 'a11y-img-placeholder-alt' && i.level === 'warn')).toBe(true);
  });

  it('flags unlabelled buttons and links as errors', () => {
    const issues = lintAccessibility('<div style="margin:0;"><button type="button"></button><a href="/siat/"></a></div>');
    expect(issues.some((i) => i.code === 'a11y-button-name' && i.level === 'error')).toBe(true);
    expect(issues.some((i) => i.code === 'a11y-link-name' && i.level === 'error')).toBe(true);
  });

  it('flags generic link text without aria-label, and passes with aria-label', () => {
    const bad = lintAccessibility('<div style="margin:0;"><a href="/siat/">Read more</a></div>');
    expect(bad.some((i) => i.code === 'a11y-generic-link')).toBe(true);

    const good = lintAccessibility('<div style="margin:0;"><a href="/siat/" aria-label="Read more: SIAT Design">Read more</a></div>');
    expect(good.some((i) => i.code === 'a11y-generic-link')).toBe(false);
  });

  it('flags skipped heading levels', () => {
    const issues = lintAccessibility('<div style="margin:0;"><h2>Title</h2><h4>Skipped</h4></div>');
    expect(issues.some((i) => i.code === 'a11y-heading-skip')).toBe(true);
  });

  it('flags broken ARIA ID references and duplicate IDs', () => {
    const broken = lintAccessibility('<div style="margin:0;"><button type="button" aria-controls="missing-panel">Open</button></div>');
    expect(broken.some((i) => i.code === 'a11y-broken-aria-ref' && i.level === 'error')).toBe(true);

    const dup = lintAccessibility('<div style="margin:0;"><div id="dup1">A</div><div id="dup1">B</div></div>');
    expect(dup.some((i) => i.code === 'a11y-duplicate-id' && i.level === 'error')).toBe(true);
  });

  it('flags low text colour contrast', () => {
    const issues = lintAccessibility('<div style="background:#ffffff;"><p style="color:#cccccc;font-size:16px;">Hard to read</p></div>');
    expect(issues.some((i) => i.code === 'a11y-contrast' && i.level === 'warn')).toBe(true);
  });

  it('flags autoplaying content without a pause button', () => {
    const issues = lintAccessibility('<div data-sfub="custom" data-autoplay="5" style="margin:0;"><h2>Auto</h2></div>');
    expect(issues.some((i) => i.code === 'a11y-autoplay-pause')).toBe(true);
  });
});

describe('Component ARIA & accessibility contract', () => {
  it.each(components.map((c) => [c.id] as const))('%s renders with zero accessibility errors', (id) => {
    const out = renderDoc(docFor(id), { preview: false });
    expect(out.error).toBeUndefined();
    const errors = lintAccessibility(out.html).filter((i) => i.level === 'error');
    expect(errors).toEqual([]);
  });

  it('applies role="region" and aria-label when common.ariaLabel is set', () => {
    const d = docFor('card-grid');
    d.common = { ...d.common, ariaLabel: 'Undergraduate Programs' };
    const out = renderDoc(d, { preview: false });
    expect(out.html).toContain('role="region"');
    expect(out.html).toContain('aria-label="Undergraduate Programs"');
  });

  it('gives card-grid text links unique contextual aria-labels', () => {
    const d = docFor('card-grid');
    d.props.linkMode = 'text';
    const out = renderDoc(d, { preview: false });
    expect(out.html).toContain('aria-label="Read more: Card title 1"');
    const genericWarn = lintAccessibility(out.html).filter((i) => i.code === 'a11y-generic-link');
    expect(genericWarn).toEqual([]);
  });

  it('includes carousel ARIA landmarks and live status on multi-slide hero and quote-block', () => {
    const heroDoc = docFor('hero');
    heroDoc.props.slides = [heroDoc.props.slides[0], { ...heroDoc.props.slides[0], _id: 's2', heading: 'Second slide' }];
    const heroHtml = renderDoc(heroDoc, { preview: false }).html;
    expect(heroHtml).toContain('aria-roledescription="carousel"');
    expect(heroHtml).toContain('aria-live="polite"');
    expect(heroHtml).toContain('sfub-a11y');

    const quoteHtml = renderDoc(docFor('quote-block'), { preview: false }).html;
    expect(quoteHtml).toContain('aria-roledescription="carousel"');
    expect(quoteHtml).toContain('aria-roledescription="slide"');
  });
});
