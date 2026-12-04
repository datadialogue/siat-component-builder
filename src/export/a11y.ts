import { contrastRatio } from '../theme/theme';
import type { LintLevel } from './lint';

export interface A11yIssue {
  level: LintLevel;
  code: string;
  wcag: string;
  message: string;
  fix?: string;
}

const GENERIC_LINKS = /^(click here|here|read more|learn more|more|more info|link|view more|details|go)\s*[→\u2192\u203a›»]*$/i;
const PLACEHOLDER_ALT = /^(placeholder\b|describe\s+(slide|image|photo)\b|image\s+\d+$)/i;

/** Parse #rgb, #rrggbb, or rgb(r,g,b) into a 6-digit hex string, or null. */
function parseHexColor(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  const h6 = /^#([0-9a-f]{6})$/.exec(v);
  if (h6) return `#${h6[1]}`;
  const h3 = /^#([0-9a-f]{3})$/.exec(v);
  if (h3) return '#' + h3[1].split('').map((c) => c + c).join('');
  const rgbm = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(v);
  if (rgbm) {
    const hex = [rgbm[1], rgbm[2], rgbm[3]]
      .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0'))
      .join('');
    return `#${hex}`;
  }
  return null;
}

function parseStyleMap(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  const s = el.getAttribute('style') || '';
  for (const decl of s.split(';')) {
    const i = decl.indexOf(':');
    if (i > 0) out[decl.slice(0, i).trim().toLowerCase()] = decl.slice(i + 1).trim();
  }
  return out;
}

function getEffectiveBg(el: Element | null): string {
  let cur: Element | null = el;
  while (cur) {
    const st = parseStyleMap(cur);
    const bg = parseHexColor(st['background-color']) || parseHexColor(st['background']);
    if (bg) return bg;
    cur = cur.parentElement;
  }
  return '#ffffff';
}

function isLargeText(st: Record<string, string>, tag: string): boolean {
  const fs = parseFloat(st['font-size'] || '');
  const fw = parseInt(st['font-weight'] || '', 10) || (st['font-weight'] === 'bold' ? 700 : 400);
  if (!Number.isNaN(fs)) {
    if (fs >= 24) return true;
    if (fs >= 18.66 && fw >= 700) return true;
  }
  return tag === 'H2' || tag === 'H3';
}

function accessibleName(el: Element, root: DocumentFragment): string {
  const ariaLabel = (el.getAttribute('aria-label') || '').trim();
  if (ariaLabel) return ariaLabel;
  const labelledBy = (el.getAttribute('aria-labelledby') || '').trim();
  if (labelledBy) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => root.getElementById(id)?.textContent?.trim() || '')
      .filter(Boolean);
    if (parts.length) return parts.join(' ');
  }
  const title = (el.getAttribute('title') || '').trim();
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (text) return text;
  const imgAlt = Array.from(el.querySelectorAll('img'))
    .map((img) => (img.getAttribute('alt') || '').trim())
    .filter(Boolean)
    .join(' ');
  if (imgAlt) return imgAlt;
  return title;
}

/**
 * Audit an exported HTML snippet for WCAG 2.1 AA and WAI-ARIA issues.
 * Structural/ARIA defects are reported as 'error'; content/editorial checks as 'warn' or 'info'.
 */
export function lintAccessibility(html: string): A11yIssue[] {
  const issues: A11yIssue[] = [];
  const add = (level: LintLevel, code: string, wcag: string, message: string, fix?: string) =>
    issues.push({ level, code, wcag, message, fix });

  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const f = tpl.content;

  // 1. Images: missing alt attribute vs placeholder alt text (WCAG 1.1.1)
  let missingAltAttr = 0;
  let placeholderAlts = 0;
  f.querySelectorAll('img').forEach((img) => {
    if (img.getAttribute('aria-hidden') === 'true' || img.getAttribute('role') === 'presentation') return;
    if (!img.hasAttribute('alt')) {
      missingAltAttr++;
    } else {
      const alt = (img.getAttribute('alt') || '').trim();
      if (alt && PLACEHOLDER_ALT.test(alt)) placeholderAlts++;
    }
  });
  if (missingAltAttr) {
    add('error', 'a11y-img-no-alt', 'WCAG 1.1.1', `${missingAltAttr} image(s) are missing an alt attribute.`, 'Add descriptive alt text (or empty alt="" for decorative images).');
  }
  if (placeholderAlts) {
    add('warn', 'a11y-img-placeholder-alt', 'WCAG 1.1.1', `${placeholderAlts} image(s) still have placeholder alt text.`, 'Replace placeholder alt text with a concise description of each image.');
  }

  // 2. Interactive controls must have accessible names (WCAG 4.1.2)
  let unlabelledBtns = 0;
  let unlabelledLinks = 0;
  let genericLinks = 0;
  f.querySelectorAll('button').forEach((btn) => {
    if (btn.getAttribute('aria-hidden') === 'true') return;
    if (!accessibleName(btn, f)) unlabelledBtns++;
  });
  f.querySelectorAll('a[href]').forEach((a) => {
    if (a.getAttribute('aria-hidden') === 'true') return;
    const name = accessibleName(a, f);
    if (!name) unlabelledLinks++;
    else if (GENERIC_LINKS.test(name) && !a.hasAttribute('aria-label') && !a.hasAttribute('aria-labelledby')) {
      genericLinks++;
    }
  });
  if (unlabelledBtns) {
    add('error', 'a11y-button-name', 'WCAG 4.1.2', `${unlabelledBtns} button(s) have no accessible name.`, 'Add visible text or an aria-label attribute.');
  }
  if (unlabelledLinks) {
    add('error', 'a11y-link-name', 'WCAG 4.1.2', `${unlabelledLinks} link(s) have no accessible name.`, 'Add visible link text, image alt text, or an aria-label.');
  }
  if (genericLinks) {
    add('warn', 'a11y-generic-link', 'WCAG 2.4.4', `${genericLinks} link(s) use generic text like "Read more" or "Learn more" without extra context.`, 'Use specific link text (e.g. "Explore SIAT undergraduate programs").');
  }

  // 3. Heading hierarchy (WCAG 1.3.1 / 2.4.6)
  const headings = Array.from(f.querySelectorAll('h1, h2, h3, h4, h5, h6'));
  let skippedHeadings = 0;
  let prevLevel = 0;
  for (const h of headings) {
    const level = Number(h.tagName.slice(1));
    if (prevLevel > 0 && level > prevLevel + 1) skippedHeadings++;
    prevLevel = level;
  }
  if (skippedHeadings) {
    add('warn', 'a11y-heading-skip', 'WCAG 1.3.1', `${skippedHeadings} skipped heading level(s) (e.g. h2 jumping to h4).`, 'Keep heading levels sequential (h2 → h3 → h4) for screen reader navigation.');
  }

  // 4. Broken ARIA ID references (WCAG 4.1.2)
  let brokenAriaRef = 0;
  const idRefAttrs = ['aria-controls', 'aria-labelledby', 'aria-describedby'];
  f.querySelectorAll('[aria-controls], [aria-labelledby], [aria-describedby]').forEach((el) => {
    for (const attr of idRefAttrs) {
      const val = (el.getAttribute(attr) || '').trim();
      if (!val) continue;
      for (const id of val.split(/\s+/)) {
        if (!f.getElementById(id)) brokenAriaRef++;
      }
    }
  });
  if (brokenAriaRef) {
    add('error', 'a11y-broken-aria-ref', 'WCAG 4.1.2', `${brokenAriaRef} ARIA reference(s) (aria-controls/aria-labelledby) point to a missing id.`, 'Ensure referenced element IDs exist inside the component.');
  }

  // 5. Duplicate IDs inside snippet (WCAG 4.1.1 / ARIA integrity)
  const seenIds = new Set<string>();
  let dupIds = 0;
  f.querySelectorAll('[id]').forEach((el) => {
    const id = el.getAttribute('id') || '';
    if (!id) return;
    if (seenIds.has(id)) dupIds++;
    else seenIds.add(id);
  });
  if (dupIds) {
    add('error', 'a11y-duplicate-id', 'WCAG 4.1.2', `${dupIds} duplicate element id(s) found inside the snippet.`, 'Prefix IDs with the unique instance id.');
  }

  // 6. ARIA tablist / tab contract (WAI-ARIA 1.2)
  let invalidTabs = 0;
  f.querySelectorAll('[role="tab"]').forEach((tab) => {
    if (!tab.hasAttribute('aria-selected')) invalidTabs++;
  });
  if (invalidTabs) {
    add('error', 'a11y-tab-selected', 'WCAG 4.1.2', `${invalidTabs} element(s) with role="tab" are missing aria-selected.`, 'Set aria-selected="true" or "false" on every tab.');
  }

  // 7. Focusable elements inside aria-hidden="true" (WCAG 4.1.2)
  // Note: carousel slides initially aria-hidden="true" have inert applied by runtime, so ignore .sfuh-slide / .sfqb-s.
  let hiddenFocusable = 0;
  f.querySelectorAll('[aria-hidden="true"]').forEach((el) => {
    if (el.classList.contains('sfuh-slide') || el.classList.contains('sfqb-s')) return;
    if (el.matches('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')) {
      hiddenFocusable++;
    }
  });
  if (hiddenFocusable) {
    add('error', 'a11y-hidden-focusable', 'WCAG 4.1.2', `${hiddenFocusable} focusable element(s) are marked aria-hidden="true".`, 'Remove aria-hidden or add tabindex="-1" so keyboard users cannot focus hidden controls.');
  }

  // 8. Autoplay must include a pause control (WCAG 2.2.2)
  const rootEl = f.firstElementChild;
  if (rootEl) {
    const autoAttr = Number(rootEl.getAttribute('data-autoplay') || rootEl.getAttribute('data-auto') || '0');
    const isAutoMarquee = rootEl.getAttribute('data-sfub') === 'marquee' && rootEl.getAttribute('data-mode') === 'auto';
    if (autoAttr > 0 || isAutoMarquee) {
      const hasPause = !!f.querySelector('button[aria-label*="Pause" i], button[aria-label*="Stop" i], [class*="pause"]');
      if (!hasPause) {
        add('warn', 'a11y-autoplay-pause', 'WCAG 2.2.2', 'Autoplaying content has no pause button.', 'Provide a visible pause/play button for auto-advancing content.');
      }
    }
  }

  // 9. Inline colour contrast check (WCAG 1.4.3 AA)
  let lowContrast = 0;
  let worstPair = '';
  let worstRatio = 21;
  f.querySelectorAll('h2, h3, h4, p, a, button, span, figcaption').forEach((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return;
    const directText = Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent?.trim() || '')
      .join('');
    if (!directText) return;
    const st = parseStyleMap(el);
    // Skip elements sitting over photos/gradients where background cannot be resolved accurately from hex alone.
    let overMedia = false;
    let cur: Element | null = el;
    while (cur) {
      const cst = parseStyleMap(cur);
      if ((cst['background'] || '').includes('gradient') || cur.querySelector(':scope > img')) {
        overMedia = true;
        break;
      }
      cur = cur.parentElement;
    }
    if (overMedia) return;
    const fg = parseHexColor(st['color']);
    if (!fg) return;
    const bg = getEffectiveBg(el);
    const ratio = contrastRatio(fg, bg);
    const min = isLargeText(st, el.tagName) ? 3 : 4.5;
    if (ratio < min) {
      lowContrast++;
      if (ratio < worstRatio) {
        worstRatio = ratio;
        worstPair = `${fg} on ${bg} (${ratio.toFixed(2)}:1)`;
      }
    }
  });
  if (lowContrast) {
    add(
      'warn',
      'a11y-contrast',
      'WCAG 1.4.3',
      `${lowContrast} text element(s) may have low colour contrast (lowest: ${worstPair}).`,
      'Use a darker text colour or higher-contrast theme/accent to meet WCAG AA (4.5:1 normal, 3:1 large).',
    );
  }

  // 10. Landmark guidance (informational, for SFUB components)
  if (rootEl && rootEl.hasAttribute('data-sfub') && !rootEl.getAttribute('aria-label') && !rootEl.getAttribute('aria-labelledby') && !f.querySelector('h2')) {
    add(
      'info',
      'a11y-landmark',
      'WCAG 1.3.1',
      'No heading or ARIA region label set.',
      'Add a heading or set an ARIA label in the A11y tab so screen-reader users can identify this section.',
    );
  }

  return issues;
}
