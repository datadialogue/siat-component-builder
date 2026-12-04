import { useEffect, useState } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  Undo2,
  Redo2,
  FolderOpen,
  LayoutGrid,
  SlidersHorizontal,
  X,
  Lightbulb,
  Wrench,
  LayoutTemplate,
  Globe,
  MousePointerClick,
  Plus,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { Ideas } from '../ideas/Ideas';
import { PagePanel } from '../page/PagePanel';
import { PageExport } from '../page/PageExport';
import { TEMPLATES } from '../page/templates';
import { useStore as useZustand } from 'zustand';
import { useStore, undo, redo } from '../store';
import { useCloudStore } from '../cloudStore';
import { Library } from './Library';
import { Preview } from './Preview';
import { Inspector } from './inspector/Inspector';
import { ExportDialog } from './ExportDialog';
import { ImportDialog } from './ImportDialog';
import { SavedMenu } from './SavedMenu';
import { GlobalSettings } from './GlobalSettings';
import { AuthMenu } from './AuthMenu';
import { TeamDialog } from './TeamDialog';
import { SaveDialog } from './SaveDialog';
import { Walkthrough, type TourView } from './Walkthrough';
import { cx, IconButton, Tip } from './ui';

type View = TourView;
/** "#ideas" and "#mockup" show those pages; anything else is the builder. */
function useHashView(): View {
  const read = (): View => (window.location.hash === '#ideas' ? 'ideas' : window.location.hash === '#mockup' ? 'mockup' : 'build');
  const [view, setView] = useState<View>(read);
  useEffect(() => {
    const on = () => setView(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return view;
}

export function App() {
  const panel = useStore((s) => s.ui.panel);
  const setUi = useStore((s) => s.setUi);
  const name = useStore((s) => s.doc.name);
  const setValue = useStore((s) => s.setValue);
  const pageName = useStore((s) => s.page?.name ?? '');
  const renamePage = useStore((s) => s.renamePage);
  const active = useStore((s) => s.active);
  const globalsOpen = useStore((s) => s.ui.globalsOpen);
  const canUndo = useZustand(useStore.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useZustand(useStore.temporal, (s) => s.futureStates.length > 0);

  const initCloud = useCloudStore((s) => s.init);
  const cloudError = useCloudStore((s) => s.error);
  const clearError = useCloudStore((s) => s.clearError);
  const announcement = useCloudStore((s) => s.announcement);
  const setSaveDialogOpen = useCloudStore((s) => s.setSaveDialogOpen);

  const [tourOpen, setTourOpen] = useState(false);

  const view = useHashView();
  const pageView = view === 'mockup';

  useEffect(() => initCloud(), [initCloud]);

  // The mockup view is the page builder: it edits page sections through the same store doc.
  useEffect(() => {
    const st = useStore.getState();
    if (!pageView) { st.exitPage(); return; }
    st.enterPage();
    if (!useStore.getState().page) {
      const home = TEMPLATES.find((t) => t.id === 'home')!;
      st.createPage(home.name, home.sections());
    }
  }, [pageView]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.closest('input, textarea, [contenteditable=true], .ProseMirror');
      if (!(e.metaKey || e.ctrlKey) || view === 'ideas') return;
      const k = e.key.toLowerCase();
      if (k === 's' && !pageView) {
        e.preventDefault();
        setSaveDialogOpen(true);
        return;
      }
      if (typing) return;
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (k === 'y') { e.preventDefault(); redo(); }
      else if (k === 'e') { e.preventDefault(); setUi(view === 'mockup' ? { pageExportOpen: true } : { exportOpen: true }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setUi, setSaveDialogOpen, view, pageView]);

  const close = () => setUi({ panel: null });

  return (
    <Tooltip.Provider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#cc0633] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-sky-600"
      >
        Skip to main content
      </a>

      <div className="flex h-dvh flex-col overflow-hidden bg-zinc-50 text-zinc-900">
        {/* Top bar */}
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-2 sm:px-3">
          {view !== 'ideas' && (
            <IconButton
              label={pageView ? 'Sections' : 'Components'}
              className="lg:hidden"
              onClick={() => setUi({ panel: panel === 'library' ? null : 'library' })}
            >
              <LayoutGrid className="size-4" aria-hidden="true" />
            </IconButton>
          )}
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-md bg-[#cc0633] text-[11px] font-black tracking-tight text-white" aria-hidden="true">SIAT</span>
            <h1 className="hidden text-sm font-semibold text-zinc-900 xl:block">Component Builder</h1>
          </div>
          <nav data-tour="header-views" className="ml-1 flex rounded-lg bg-zinc-100 p-0.5" aria-label="Editor mode">
            {([['build', 'Build', Wrench], ['mockup', 'Mockup', LayoutTemplate]] as const).map(([v, label, I]) => (
              <a
                key={v}
                href={v === 'build' ? '#' : `#${v}`}
                aria-current={view === v ? 'page' : undefined}
                onClick={(e) => { e.preventDefault(); window.location.hash = v === 'build' ? '' : v; }}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-sky-600',
                  view === v ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900',
                )}
              >
                <I className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{label}</span>
              </a>
            ))}
          </nav>
          {view !== 'ideas' && (
            <>
              <span className="mx-1 hidden h-5 w-px bg-zinc-200 sm:block" aria-hidden="true" />
              <input
                value={pageView ? pageName : name}
                onChange={(e) => (pageView ? renamePage(e.target.value) : setValue('name', e.target.value))}
                aria-label={pageView ? 'Page name' : 'Component instance name'}
                className="hidden w-36 min-w-0 rounded-md border border-transparent px-2 py-1 text-sm text-zinc-700 hover:border-zinc-200 focus:border-sky-500 focus:outline-none md:block lg:w-52"
              />
            </>
          )}

          <div className="ml-auto flex items-center gap-1">
            <IconButton label="Global settings" active={globalsOpen} onClick={() => setUi({ globalsOpen: !globalsOpen })}>
              <Globe className="size-4" aria-hidden="true" />
            </IconButton>
            {view !== 'ideas' && (
              <>
                <IconButton label="Undo (⌘Z)" onClick={undo} disabled={!canUndo}><Undo2 className="size-4" aria-hidden="true" /></IconButton>
                <IconButton label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo}><Redo2 className="size-4" aria-hidden="true" /></IconButton>
                <SavedMenu />
                <IconButton label="Open exported snippet" onClick={() => setUi({ importOpen: true })}><FolderOpen className="size-4" aria-hidden="true" /></IconButton>
                <IconButton label="Edit inspector" className="md:hidden" onClick={() => setUi({ panel: panel === 'inspector' ? null : 'inspector' })}><SlidersHorizontal className="size-4" aria-hidden="true" /></IconButton>
              </>
            )}

            <span className="mx-0.5 hidden h-5 w-px bg-zinc-200 sm:block" aria-hidden="true" />

            <div data-tour="header-right" className="flex items-center gap-1">
              <Tip label="Design ideas & Webby patterns">
                <a
                  href="#ideas"
                  aria-current={view === 'ideas' ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    window.location.hash = view === 'ideas' ? '' : 'ideas';
                  }}
                  className={cx(
                    'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-sky-600',
                    view === 'ideas'
                      ? 'bg-[#cc0633]/10 text-[#a6192e]'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
                  )}
                >
                  <Lightbulb className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Ideas</span>
                </a>
              </Tip>

              <Tip label="Guided walkthrough for this page">
                <button
                  type="button"
                  onClick={() => setTourOpen(true)}
                  aria-label="Help: guided walkthrough"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-sky-600"
                >
                  <HelpCircle className="size-4" aria-hidden="true" />
                  <span className="hidden md:inline">Help</span>
                </button>
              </Tip>

              <AuthMenu />
            </div>
          </div>
        </header>

        {cloudError && (
          <div role="alert" className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-900">
            <AlertCircle className="size-4 shrink-0 text-red-600" aria-hidden="true" />
            <span className="flex-1">{cloudError}</span>
            <button type="button" onClick={clearError} aria-label="Dismiss error" className="rounded p-1 hover:bg-red-100">
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {view === 'ideas' ? (
          <main id="main-content" tabIndex={-1} className="min-h-0 flex-1 outline-none"><Ideas /></main>
        ) : (
          <div className="relative flex min-h-0 flex-1">
            {/* Library: sidebar on large screens, drawer otherwise */}
            <aside
              data-tour="library"
              aria-label={pageView ? 'Page sections' : 'Component library'}
              className={cx(
                'z-30 w-72 shrink-0 border-r border-zinc-200 bg-zinc-50 transition-transform duration-200 lg:static lg:translate-x-0',
                pageView ? 'lg:w-72' : 'lg:w-64',
                'absolute inset-y-0 left-0 shadow-xl lg:shadow-none',
                panel === 'library' ? 'translate-x-0' : '-translate-x-full',
              )}
            >
              {pageView ? <PagePanel onPick={close} /> : <Library onPick={close} />}
            </aside>

            <main id="main-content" tabIndex={-1} aria-label="Live component preview" className="min-w-0 flex-1 outline-none">
              <Preview key={view} page={pageView} />
            </main>

            {/* Inspector: sidebar on md+, bottom sheet on phones */}
            <aside
              aria-label="Component inspector"
              className={cx(
                'z-30 shrink-0 bg-white transition-transform duration-200',
                'max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:h-[72%] max-md:rounded-t-2xl max-md:shadow-[0_-12px_40px_rgba(0,0,0,.18)]',
                panel === 'inspector' ? 'max-md:translate-y-0' : 'max-md:translate-y-full',
                'md:w-80 md:border-l md:border-zinc-200 xl:w-96',
              )}
            >
              <div className="flex justify-center pt-2 md:hidden">
                <button type="button" aria-label="Close inspector" onClick={close} className="flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-600"><X className="size-3" /></button>
              </div>
              <div className="h-full max-md:h-[calc(100%-32px)]">{pageView && !active ? <NothingSelected /> : <Inspector />}</div>
            </aside>

            {panel && <div aria-hidden="true" className={cx('absolute inset-0 z-20 bg-zinc-950/20', panel === 'library' ? 'lg:hidden' : 'md:hidden')} onClick={close} />}
          </div>
        )}
      </div>

      {/* Screen-reader live status announcements */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      <ExportDialog />
      <ImportDialog />
      <GlobalSettings />
      <PageExport />
      <SaveDialog />
      <TeamDialog />
      <Walkthrough open={tourOpen} view={view} onClose={() => setTourOpen(false)} />
    </Tooltip.Provider>
  );
}

/** Page builder inspector when no section is selected. */
function NothingSelected() {
  const count = useStore((s) => s.page?.sections.length ?? 0);
  const setUi = useStore((s) => s.setUi);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-500" aria-hidden="true"><MousePointerClick className="size-5" /></span>
      <p className="text-sm text-zinc-600">{count ? 'Click a section on the page to edit it.' : 'Start by adding a section.'}</p>
      {!count && (
        <button type="button" onClick={() => setUi({ pageTab: 'add', panel: window.innerWidth < 1024 ? 'library' : null })}
          className="flex items-center gap-1.5 rounded-md bg-[#cc0633] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#a6192e]"><Plus className="size-4" aria-hidden="true" />Add a section</button>
      )}
    </div>
  );
}
