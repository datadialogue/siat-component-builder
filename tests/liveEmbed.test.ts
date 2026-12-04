import { describe, it, expect, vi, afterEach } from 'vitest';
import { parse } from 'acorn';
import { buildLiveEmbedSnippet, publishedDocUrl } from '../src/export/liveEmbed';
import { lintForAEM } from '../src/export/lint';
import { renderDoc } from '../src/export/render';
import { newDoc } from '../src/store';

describe('Live Embed snippet for Firebase', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('builds the public Firestore REST URL for published components', () => {
    expect(publishedDocUrl('siat-builder', 'hero_home')).toBe(
      'https://firestore.googleapis.com/v1/projects/siat-builder/databases/(default)/documents/published/hero_home',
    );
  });

  it('produces an AEM-safe ES5 snippet with static fallback', () => {
    const doc = newDoc('stats');
    const fallback = renderDoc(doc, { preview: false, includeState: false }).html;
    const snippet = buildLiveEmbedSnippet({
      componentId: 'stats-home',
      projectId: 'siat-prod',
      version: 2,
      name: 'Homepage Stats',
      fallbackHtml: fallback,
      includeFallback: true,
    });

    const errors = lintForAEM(snippet).filter((i) => i.level === 'error');
    expect(errors).toEqual([]);

    const tpl = document.createElement('template');
    tpl.innerHTML = snippet;
    expect(tpl.content.children.length).toBe(1);
    expect(tpl.content.firstElementChild?.getAttribute('data-sfub-live')).toBe('stats-home');
    expect(tpl.content.firstElementChild?.getAttribute('data-sfub-ver')).toBe('2');

    // Every script block inside must parse as strict ES5
    const scripts = Array.from(tpl.content.querySelectorAll('script'));
    expect(scripts.length).toBeGreaterThanOrEqual(1);
    for (const s of scripts) {
      expect(() => parse(s.textContent || '', { ecmaVersion: 5 })).not.toThrow();
    }
  });

  it('produces a compact AEM-safe loader under 2,000 chars when fallback is off', () => {
    const snippet = buildLiveEmbedSnippet({
      componentId: 'hero-grad',
      projectId: 'siat-prod',
      version: 1,
      name: 'Grad Hero',
      includeFallback: false,
    });
    expect(snippet.length).toBeLessThan(2000);
    expect(snippet).toContain('aria-busy="true"');
    const errors = lintForAEM(snippet).filter((i) => i.level === 'error');
    expect(errors).toEqual([]);
  });

  it('fetches newer published HTML via XHR and updates the DOM + version', () => {
    const updatedHtml = '<div data-sfub="stats" data-sfub-id="live1" style="margin:0;"><h2>Updated Live Content v3</h2></div>';
    const responsePayload = JSON.stringify({
      fields: {
        html: { stringValue: updatedHtml },
        version: { integerValue: '3' },
      },
    });

    class FakeXHR {
      readyState = 0;
      status = 0;
      responseText = '';
      onreadystatechange: (() => void) | null = null;
      open(_method: string, _url: string) {}
      send() {
        this.readyState = 4;
        this.status = 200;
        this.responseText = responsePayload;
        this.onreadystatechange?.();
      }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXHR);

    const snippet = buildLiveEmbedSnippet({
      componentId: 'stats-home',
      projectId: 'siat-prod',
      version: 1,
      name: 'Homepage Stats',
      includeFallback: false,
    });

    document.body.innerHTML = snippet;
    const loaderScript = document.body.querySelector('script')!;
    // Execute the ES5 loader script in jsdom
    new Function(loaderScript.textContent || '')();

    const container = document.body.querySelector('[data-sfub-live="stats-home"]')!;
    expect(container.getAttribute('data-sfub-ver')).toBe('3');
    expect(container.hasAttribute('aria-busy')).toBe(false);
    expect(container.textContent).toContain('Updated Live Content v3');
  });
});
