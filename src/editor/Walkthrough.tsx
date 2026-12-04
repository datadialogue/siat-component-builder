import { useEffect, useLayoutEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';
import { cx } from './ui';

export type TourView = 'build' | 'mockup' | 'ideas';

export interface TourStep {
  id: string;
  title: string;
  body: string;
  tip?: string;
  /** CSS selector to spotlight on screen. Falls back to centered card if absent or hidden. */
  selector?: string;
}

export const TOUR_STEPS: Record<TourView, TourStep[]> = {
  build: [
    {
      id: 'library',
      title: 'Saved Instances & Base Components',
      body: 'Use the New tab to start a fresh component from any of the 21 AEM-safe templates. Use Saved to manage multiple instances of the same base component for different pages—with search, filters, location tags, and live status badges.',
      tip: 'You can create as many Hero or Card Grid instances as you need, each with its own content.',
      selector: '[data-tour="library"]',
    },
    {
      id: 'direct-edit',
      title: 'Direct Editing in the Preview',
      body: 'Click any heading, paragraph, card, or image right inside the preview to select it. Click selected text again (or double-click) to type directly in place, drag items to reorder them, or drop image files onto photos to preview.',
      tip: 'A floating toolbar appears on the selected element for quick A−/A+ sizing, duplicating, and reordering.',
      selector: '[data-tour="preview-canvas"]',
    },
    {
      id: 'inspector-content-style',
      title: 'Content & Visual Styling',
      body: 'Use the Content tab to edit fields, links, and rich text. Switch to Style for pre-built variants, SFU/SIAT colour palettes, corner styles, per-part text size sliders, and global theme overrides.',
      selector: '[data-tour="inspector-tabs"]',
    },
    {
      id: 'inspector-motion',
      title: 'Motion & Interaction',
      body: 'Open the Motion tab to add scroll-triggered entrance animations, card hover effects, carousel autoplay, or tag filters. Every animation automatically respects visitors who prefer reduced motion.',
      selector: '#insp-tab-behaviour',
    },
    {
      id: 'inspector-a11y',
      title: 'Accessibility & ARIA Audit',
      body: 'Open the A11y tab to set a custom ARIA landmark label (role="region") and view live WCAG 2.1 AA checks—including alt text, colour contrast, generic link warnings, heading order, and ARIA references.',
      selector: '#insp-tab-a11y',
    },
    {
      id: 'preview-controls',
      title: 'Responsive Widths, Replay & Live SFU CSS',
      body: 'Test your component at Full width, Main column, Tablet, or Phone—or drag the preview edges to any width. Click Replay to re-watch entrance animations and toggle Live SFU CSS to preview inside sfu.ca’s real stylesheet.',
      selector: '[data-tour="preview-controls"]',
    },
    {
      id: 'save-export',
      title: 'Save, Export HTML & Push Live Updates',
      body: 'Click Save (⌘S) to store your component with a name, page location, tags, and version history. Click Export / Push to copy self-contained AEM HTML or publish a Live Embed that updates your SFU page automatically whenever you push new content.',
      tip: 'Shortcut: ⌘S saves · ⌘E opens Export / Push · ⌘Z undoes.',
      selector: '[data-tour="preview-actions"]',
    },
    {
      id: 'workspaces-ideas',
      title: 'Sign In, Teams & Ideas',
      body: 'Sign in with Google to sync saved components to Firebase and create Teams to collaborate with other SIAT editors. Visit Ideas anytime for Webby-winning university patterns rebuilt as ready-to-use components.',
      selector: '[data-tour="header-right"]',
    },
  ],
  mockup: [
    {
      id: 'mockup-sections',
      title: 'Build a Full Page from Sections',
      body: 'Use Add to click or drag components onto the page, Sections to reorder or rename bands, and Switch to transform a section into a different component while keeping your existing text and images.',
      selector: '[data-tour="library"]',
    },
    {
      id: 'mockup-canvas',
      title: 'Edit Sections in Place',
      body: 'Click any section to activate it and double-click text to edit directly. Hover over a section for its quick bar to move, switch, duplicate, copy its HTML, or delete it.',
      selector: '[data-tour="preview-canvas"]',
    },
    {
      id: 'mockup-inspector',
      title: 'Style, Motion & Accessibility per Section',
      body: 'The inspector edits whichever section is active—giving every band full Content, Style, Motion, and A11y controls.',
      selector: '[data-tour="inspector-tabs"]',
    },
    {
      id: 'mockup-preview-bar',
      title: 'Test Widths & Export All Sections',
      body: 'Preview your entire page at desktop, tablet, or phone widths with Live SFU CSS, then click Export to copy each section’s AEM HTML component in order.',
      selector: '[data-tour="preview-actions"]',
    },
  ],
  ideas: [
    {
      id: 'ideas-filter',
      title: 'Webby School Patterns',
      body: 'Explore real patterns from Webby-winning university websites, rebuilt as AEM-safe SIAT components. Filter findings by Order, Content, Interaction, or Look.',
      selector: '[data-tour="ideas-bar"]',
    },
    {
      id: 'ideas-mode',
      title: 'Toggle SIAT Photos or Placeholders',
      body: 'Switch between Photos (filled with sfu.ca/siat imagery and sample copy) and Placeholders to see the clean component skeleton.',
      selector: '[data-tour="ideas-mode"]',
    },
    {
      id: 'ideas-build',
      title: 'Open Any Example in Build',
      body: 'Click "Open in builder" on any live example below to customize it in Build, or switch to Build / Mockup in the top bar anytime.',
      selector: '[data-tour="header-views"]',
    },
  ],
};

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function measure(selector?: string): Rect | null {
  if (!selector) return null;
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return null;
  // Ignore elements slid off-screen (e.g. closed mobile drawers)
  if (r.right <= 0 || r.left >= window.innerWidth || r.bottom <= 0 || r.top >= window.innerHeight) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export function Walkthrough({
  open,
  view,
  onClose,
}: {
  open: boolean;
  view: TourView;
  onClose: () => void;
}) {
  const steps = TOUR_STEPS[view];
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    setIndex(0);
  }, [open, view]);

  const step = steps[Math.min(index, steps.length - 1)];

  useLayoutEffect(() => {
    if (!open || !step) return;
    const update = () => setRect(measure(step.selector));
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIndex((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, steps.length, onClose]);

  if (!open || !step) return null;

  const isFirst = index === 0;
  const isLast = index === steps.length - 1;

  // Compute safe popover card position near the spotlight rectangle
  const cardW = Math.min(360, window.innerWidth - 24);
  const cardH = 250;
  const pad = 12;
  let cardStyle: React.CSSProperties;

  if (!rect) {
    cardStyle = {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: cardW,
    };
  } else {
    const spaceRight = window.innerWidth - (rect.left + rect.width);
    const spaceLeft = rect.left;
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const spaceAbove = rect.top;

    let top = rect.top + rect.height + pad;
    let left = rect.left;

    if (spaceBelow >= cardH + pad) {
      top = rect.top + rect.height + pad;
      left = Math.min(Math.max(12, rect.left + rect.width / 2 - cardW / 2), window.innerWidth - cardW - 12);
    } else if (spaceRight >= cardW + pad) {
      left = rect.left + rect.width + pad;
      top = Math.min(Math.max(12, rect.top + rect.height / 2 - cardH / 2), window.innerHeight - cardH - 12);
    } else if (spaceLeft >= cardW + pad) {
      left = rect.left - cardW - pad;
      top = Math.min(Math.max(12, rect.top + rect.height / 2 - cardH / 2), window.innerHeight - cardH - 12);
    } else if (spaceAbove >= cardH + pad) {
      top = rect.top - cardH - pad;
      left = Math.min(Math.max(12, rect.left + rect.width / 2 - cardW / 2), window.innerWidth - cardW - 12);
    } else {
      top = Math.max(12, Math.min(window.innerHeight - cardH - 12, window.innerHeight / 2 - cardH / 2));
      left = Math.max(12, (window.innerWidth - cardW) / 2);
    }

    cardStyle = { top, left, width: cardW };
  }

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Guided walkthrough: ${step.title}`}>
      {/* Click-outside backdrop */}
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      {/* Spotlight ring (or full dimmed backdrop when centered) */}
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-lg ring-2 ring-[#cc0633] transition-all duration-200"
          style={{
            top: Math.max(2, rect.top - 4),
            left: Math.max(2, rect.left - 4),
            width: rect.width + 8,
            height: rect.height + 8,
            boxShadow: '0 0 0 9999px rgba(9, 9, 11, 0.56)',
          }}
        />
      ) : (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-zinc-950/55" />
      )}

      {/* Walkthrough card */}
      <div
        style={cardStyle}
        className="fixed z-10 rounded-xl border border-zinc-200 bg-white p-4 shadow-2xl transition-all duration-200"
      >
        <div className="flex items-start gap-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#cc0633]/10 text-[#cc0633]" aria-hidden="true">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
              {view === 'build' ? 'Build guide' : view === 'mockup' ? 'Mockup guide' : 'Ideas guide'} · Step {index + 1} of {steps.length}
            </div>
            <h2 className="mt-0.5 text-sm font-semibold text-zinc-900">{step.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close walkthrough"
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-zinc-700">{step.body}</p>

        {step.tip && (
          <p className="mt-2.5 rounded-lg bg-zinc-50 px-2.5 py-2 text-[11.5px] leading-relaxed text-zinc-600 ring-1 ring-zinc-200/70">
            {step.tip}
          </p>
        )}

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="group" aria-label="Walkthrough steps">
            {steps.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to step ${i + 1}: ${s.title}`}
                aria-current={i === index ? 'step' : undefined}
                onClick={() => setIndex(i)}
                className={cx(
                  'h-1.5 rounded-full transition-all',
                  i === index ? 'w-5 bg-[#cc0633]' : 'w-1.5 bg-zinc-300 hover:bg-zinc-400',
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back
              </button>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => (isLast ? onClose() : setIndex((i) => Math.min(steps.length - 1, i + 1)))}
              className="inline-flex items-center gap-1 rounded-lg bg-[#cc0633] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#a6192e]"
            >
              {isLast ? (
                <>
                  <Check className="size-3.5" aria-hidden="true" />Done
                </>
              ) : (
                <>
                  Next<ArrowRight className="size-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
