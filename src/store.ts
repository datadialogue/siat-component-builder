import { create } from 'zustand';
import { temporal } from 'zundo';
import type { Common, Doc, Tab } from './lib/types';
import { components, getComponent } from './components/registry';
import { DEFAULT_COMMON } from './theme/theme';
import { ensureIds, getIn, moveInArray, setIn, uid } from './lib/path';
import { newInstanceId } from './export/state';
import { migrateCommon, setGlobals } from './lib/common';
import { SIZE_MAX, SIZE_MIN } from './export/sizes';

const LS_KEY = 'sfub:workspace:v1';
const LS_SAVED = 'sfub:saved:v1';
const LS_GLOBALS = 'sfub:globals:v1';
const LS_PAGES = 'sfub:pages:v1';

export interface SavedItem { id: string; name: string; updated: number; doc: Doc }

/** A mockup page: an ordered stack of sections, each its own component doc / AEM snippet. */
export interface Page { id: string; name: string; sections: Doc[]; updated: number }

export const VIEWPORTS = [
  { id: 'full', label: 'Full width', width: 1420, help: 'Full-width SFU page (max 1420px).' },
  { id: 'column', label: 'Main column', width: 980, help: 'Page with a side menu.' },
  { id: 'tablet', label: 'Tablet', width: 720, help: 'Tablet or half-width column.' },
  { id: 'phone', label: 'Phone', width: 360, help: 'Typical phone content width.' },
] as const;

export function newDoc(componentId: string, presetIndex = -1): Doc {
  const def = getComponent(componentId) ?? components[0];
  const preset = presetIndex >= 0 ? def.presets?.[presetIndex] : undefined;
  return {
    component: def.id,
    props: ensureIds(structuredClone({ ...def.defaults, ...(preset?.props ?? {}) })),
    common: { ...(preset?.common ?? {}) },
    instanceId: newInstanceId(),
    name: def.name,
    v: 2,
  };
}

/** Make sure a loaded doc has every current default (components can gain new fields). */
export function hydrate(doc: Doc): Doc {
  const def = getComponent(doc.component);
  if (!def) return newDoc(components[0].id);
  return {
    ...doc,
    props: ensureIds({ ...structuredClone(def.defaults), ...doc.props }),
    common: migrateCommon(def, doc),
    instanceId: doc.instanceId || newInstanceId(),
    name: doc.name || def.name,
    v: 2,
  };
}

function loadGlobals(): Common {
  try {
    const o = JSON.parse(localStorage.getItem(LS_GLOBALS) || 'null');
    if (o && typeof o === 'object') return { ...DEFAULT_COMMON, ...o };
  } catch { /* ignore */ }
  return { ...DEFAULT_COMMON };
}

function loadPages(): { pages: Page[]; current: string | null } {
  try {
    const o = JSON.parse(localStorage.getItem(LS_PAGES) || 'null');
    if (o && Array.isArray(o.pages)) {
      const pages: Page[] = o.pages.map((p: Page) => ({ ...p, sections: (p.sections ?? []).map(hydrate) }));
      return { pages, current: o.current ?? pages[0]?.id ?? null };
    }
  } catch { /* ignore */ }
  return { pages: [], current: null };
}

/** Section ids double as data-sfub-id, so they must be unique on a page. */
function uniqueId(page: Page | null, doc: Doc): Doc {
  if (!page || !page.sections.some((x) => x.instanceId === doc.instanceId)) return doc;
  return { ...doc, instanceId: newInstanceId() };
}

interface UiState {
  viewport: string;          // VIEWPORTS id or 'custom'
  customWidth: number;
  liveCss: boolean;
  tab: Tab;
  panel: 'library' | 'inspector' | null; // mobile/tablet drawers
  exportOpen: boolean;
  importOpen: boolean;
  globalsOpen: boolean;
  /** Text parts in the current preview (for the Sizes section). */
  parts: { key: string; sample: string }[];
  /** Page builder left panel. */
  pageTab: 'add' | 'layers' | 'switch';
  /** Where "Add" inserts on the page (null = after the active section). */
  addAt: number | null;
  pageExportOpen: boolean;
  replayNonce: number;
}

interface State {
  doc: Doc;
  drafts: Record<string, Doc>;
  /** Shared settings every component inherits unless it sets its own. Not part of undo. */
  globals: Common;
  savedId: string | null;
  /** props-relative path of the selected element, e.g. "items.2.title" */
  selected: string | null;
  focusNonce: number;
  ui: UiState;

  /* ---- page builder ---- */
  mode: 'doc' | 'page';
  /** The page being edited (also its entry in `pages` once saved). */
  page: Page | null;
  pages: Page[];
  /** instanceId of the section loaded into `doc` (page mode). */
  active: string | null;
  /** The single-component builder doc, kept while in page mode. */
  stash: Doc | null;

  loadComponent: (id: string) => void;
  applyPreset: (index: number) => void;
  setValue: (path: string, value: any) => void;
  /** Remove a local common override so the component inherits the global value again. */
  clearCommon: (key: keyof Common) => void;
  setGlobal: <K extends keyof Common>(key: K, value: Common[K]) => void;
  resetGlobals: () => void;
  /** Text size of one part, in percent (100 = as designed). */
  setSize: (part: string, pct: number) => void;
  addItem: (listPath: string, item: Record<string, any>, at?: number) => void;
  removeItem: (listPath: string, index: number) => void;
  duplicateItem: (listPath: string, index: number) => void;
  moveItem: (listPath: string, from: number, to: number) => void;
  select: (path: string | null, focus?: boolean) => void;
  loadDoc: (doc: Doc, savedId?: string | null) => void;
  resetDoc: () => void;
  setUi: (patch: Partial<UiState>) => void;
  replay: () => void;

  enterPage: () => void;
  exitPage: () => void;
  createPage: (name: string, sections: Doc[]) => void;
  openPage: (id: string) => void;
  renamePage: (name: string) => void;
  deletePage: (id: string) => void;
  /** Load a section into `doc` for editing (not an undo step). */
  activate: (id: string | null, path?: string | null) => void;
  addSection: (doc: Doc, at?: number) => void;
  moveSection: (from: number, to: number) => void;
  duplicateSection: (id: string) => void;
  removeSection: (id: string) => void;
  replaceSection: (id: string, doc: Doc) => void;
}

function loadWorkspace(): { doc: Doc; drafts: Record<string, Doc>; ui?: Partial<UiState> } | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o?.doc?.component) return null;
    return { doc: hydrate(o.doc), drafts: o.drafts ?? {}, ui: o.ui };
  } catch {
    return null;
  }
}

const initial = loadWorkspace();
const initialGlobals = loadGlobals();
setGlobals(initialGlobals);
const firstDoc = initial?.doc ?? newDoc(components[0].id);
const initialPages = loadPages();

/**
 * In page mode `doc` is the active section. Any update to `doc` is written back into
 * the page in the same state change, so every existing editor action works on sections.
 */
function syncSection(s: State, patch: Partial<State>): Partial<State> {
  if (!patch || !('doc' in patch) || s.mode !== 'page') return patch;
  const page = patch.page ?? s.page;
  const id = patch.active !== undefined ? patch.active : s.active;
  const doc = patch.doc!;
  if (!page || !id) return patch;
  const i = page.sections.findIndex((x) => x.instanceId === id);
  if (i < 0 || page.sections[i] === doc) return patch;
  const sections = page.sections.slice();
  sections[i] = doc;
  return { ...patch, page: { ...page, sections, updated: Date.now() }, active: doc.instanceId };
}

const history = () => useStore.temporal.getState();
/** Run a state change that should not become an undo step. */
function quietly(fn: () => void) {
  history().pause();
  try { fn(); } finally { history().resume(); }
}

export const useStore = create<State>()(
  temporal(
    (rawSet, get) => {
      const set = ((partial: any, replace?: any) => rawSet((s: State) => syncSection(s, typeof partial === 'function' ? partial(s) : partial) as any, replace)) as typeof rawSet;
      /** Put the current page into the saved list. */
      const withPage = (s: State) => (s.page ? [s.page, ...s.pages.filter((p) => p.id !== s.page!.id)] : s.pages);
      const show = (page: Page | null, s: State) => {
        const first = page?.sections[0];
        return { page, active: first?.instanceId ?? null, doc: first ?? s.doc, selected: null };
      };
      return {
      mode: 'doc',
      page: initialPages.pages.find((p) => p.id === initialPages.current) ?? null,
      pages: initialPages.pages,
      active: null,
      stash: null,
      doc: firstDoc,
      drafts: initial?.drafts ?? {},
      globals: initialGlobals,
      savedId: null,
      selected: null,
      focusNonce: 0,
      ui: {
        viewport: typeof window !== 'undefined' && window.innerWidth < 700 ? 'phone' : 'column',
        customWidth: 980,
        liveCss: false,
        tab: 'content',
        replayNonce: 0,
        ...(initial?.ui ?? {}),
        panel: null,
        exportOpen: false,
        importOpen: false,
        globalsOpen: false,
        parts: [],
        pageTab: 'add',
        addAt: null,
        pageExportOpen: false,
      },

      loadComponent: (id) => {
        const { doc, drafts } = get();
        if (id === doc.component) return;
        const nextDrafts = { ...drafts, [doc.component]: doc };
        const next = drafts[id] ? hydrate(drafts[id]) : newDoc(id);
        set({ doc: next, drafts: nextDrafts, selected: null, savedId: null });
      },
      applyPreset: (index) => {
        const { doc } = get();
        const def = getComponent(doc.component);
        const p = def?.presets?.[index];
        if (!p) return;
        set({
          doc: {
            ...doc,
            props: { ...doc.props, ...ensureIds(structuredClone(p.props ?? {})) },
            // Variants replace the local look; page-fit settings the user chose stay.
            common: {
              ...(p.common ?? {}),
              ...(doc.common.maxWidth !== undefined ? { maxWidth: doc.common.maxWidth } : {}),
              ...(doc.common.spaceY !== undefined ? { spaceY: doc.common.spaceY } : {}),
            },
          },
        });
        get().replay();
      },
      setValue: (path, value) => set((s) => ({ doc: setIn(s.doc, path, value) })),
      clearCommon: (key) => set((s) => {
        if (!(key in s.doc.common)) return {};
        const common = { ...s.doc.common };
        delete common[key];
        return { doc: { ...s.doc, common } };
      }),
      setGlobal: (key, value) => set((s) => {
        const globals = { ...s.globals, [key]: value };
        setGlobals(globals);
        return { globals };
      }),
      setSize: (part, pct) => set((s) => {
        const sizes = { ...(s.doc.props._sizes ?? {}) };
        const v = Math.round(Math.max(SIZE_MIN, Math.min(SIZE_MAX, pct)));
        if (v === 100) delete sizes[part];
        else sizes[part] = v;
        return { doc: { ...s.doc, props: { ...s.doc.props, _sizes: sizes } } };
      }),
      resetGlobals: () => set(() => {
        const globals = { ...DEFAULT_COMMON };
        setGlobals(globals);
        return { globals };
      }),
      addItem: (listPath, item, at) =>
        set((s) => {
          const list: any[] = getIn(s.doc, listPath) ?? [];
          const i = at ?? list.length;
          const next = list.slice();
          next.splice(i, 0, ensureIds([item])[0]);
          const rel = listPath.replace(/^props\./, '');
          return { doc: setIn(s.doc, listPath, next), selected: `${rel}.${i}`, focusNonce: s.focusNonce + 1 };
        }),
      removeItem: (listPath, index) =>
        set((s) => {
          const list: any[] = getIn(s.doc, listPath) ?? [];
          return { doc: setIn(s.doc, listPath, list.filter((_, k) => k !== index)), selected: null };
        }),
      duplicateItem: (listPath, index) =>
        set((s) => {
          const list: any[] = getIn(s.doc, listPath) ?? [];
          const copy = { ...structuredClone(list[index]), _id: uid() };
          const next = list.slice();
          next.splice(index + 1, 0, ensureIds(copy));
          const rel = listPath.replace(/^props\./, '');
          return { doc: setIn(s.doc, listPath, next), selected: `${rel}.${index + 1}` };
        }),
      moveItem: (listPath, from, to) =>
        set((s) => {
          const list: any[] = getIn(s.doc, listPath) ?? [];
          if (from === to || from < 0 || from >= list.length) return {};
          const rel = listPath.replace(/^props\./, '');
          const sel = s.selected && s.selected.startsWith(`${rel}.${from}`) ? s.selected.replace(`${rel}.${from}`, `${rel}.${to}`) : s.selected;
          return { doc: setIn(s.doc, listPath, moveInArray(list, from, to)), selected: sel };
        }),
      select: (path, focus = false) => set((s) => ({ selected: path, focusNonce: focus ? s.focusNonce + 1 : s.focusNonce })),
      loadDoc: (doc, savedId = null) => {
        // On a page, opening a snippet adds it as a section.
        if (get().mode === 'page') return get().addSection(hydrate({ ...doc, instanceId: newInstanceId() }));
        set({ doc: hydrate(doc), selected: null, savedId });
      },
      resetDoc: () => set((s) => ({ doc: newDoc(s.doc.component), selected: null, savedId: null })),
      setUi: (patch) => set((s) => ({ ui: { ...s.ui, ...patch } })),
      replay: () => set((s) => ({ ui: { ...s.ui, replayNonce: s.ui.replayNonce + 1 } })),

      enterPage: () => {
        const s = get();
        if (s.mode === 'page') return;
        quietly(() => rawSet({ mode: 'page', stash: s.doc, ...show(s.page, s), ui: { ...s.ui, tab: 'content' } } as any));
        history().clear();
      },
      exitPage: () => {
        const s = get();
        if (s.mode !== 'page') return;
        quietly(() => rawSet({ mode: 'doc', pages: withPage(s), doc: s.stash ?? s.doc, stash: null, active: null, selected: null } as any));
        history().clear();
      },
      createPage: (name, sections) => {
        const s = get();
        const page: Page = { id: uid(), name, sections: sections.map((d) => hydrate(d)), updated: Date.now() };
        quietly(() => rawSet({ pages: [page, ...withPage(s)], ...show(page, s) } as any));
        history().clear();
      },
      openPage: (id) => {
        const s = get();
        const pages = withPage(s);
        const page = pages.find((p) => p.id === id);
        if (!page) return;
        quietly(() => rawSet({ pages, ...show(page, s) } as any));
        history().clear();
      },
      renamePage: (name) => set((s) => (s.page ? { page: { ...s.page, name } } : {})),
      deletePage: (id) => {
        const s = get();
        const pages = withPage(s).filter((p) => p.id !== id);
        const page = s.page?.id === id ? pages[0] ?? null : s.page;
        quietly(() => rawSet({ pages, ...(s.page?.id === id ? show(page, s) : {}) } as any));
        history().clear();
      },
      activate: (id, path = null) => {
        const s = get();
        const doc = id ? s.page?.sections.find((x) => x.instanceId === id) : undefined;
        if (id && !doc) return;
        if (id === s.active && path === s.selected) return;
        quietly(() => rawSet({ active: id, ...(doc ? { doc } : {}), selected: path } as any));
      },
      addSection: (doc, at) => set((s) => {
        if (!s.page) return {};
        const d = uniqueId(s.page, doc);
        const ai = s.page.sections.findIndex((x) => x.instanceId === s.active);
        const i = Math.max(0, Math.min(s.page.sections.length, at ?? s.ui.addAt ?? (ai >= 0 ? ai + 1 : s.page.sections.length)));
        const sections = s.page.sections.slice();
        sections.splice(i, 0, d);
        return { page: { ...s.page, sections, updated: Date.now() }, active: d.instanceId, doc: d, selected: null, ui: { ...s.ui, addAt: null } };
      }),
      moveSection: (from, to) => set((s) => {
        if (!s.page || from === to || from < 0 || from >= s.page.sections.length) return {};
        return { page: { ...s.page, sections: moveInArray(s.page.sections, from, to), updated: Date.now() } };
      }),
      duplicateSection: (id) => {
        const s = get();
        const i = s.page?.sections.findIndex((x) => x.instanceId === id) ?? -1;
        if (i < 0) return;
        const src = s.page!.sections[i];
        get().addSection({ ...structuredClone(src), instanceId: newInstanceId(), name: `${src.name} copy` }, i + 1);
      },
      removeSection: (id) => set((s) => {
        if (!s.page) return {};
        const i = s.page.sections.findIndex((x) => x.instanceId === id);
        if (i < 0) return {};
        const sections = s.page.sections.filter((_, k) => k !== i);
        const next = sections[Math.min(i, sections.length - 1)];
        return { page: { ...s.page, sections, updated: Date.now() }, active: next?.instanceId ?? null, ...(next ? { doc: next } : {}), selected: null };
      }),
      replaceSection: (id, doc) => set((s) => {
        if (!s.page) return {};
        const i = s.page.sections.findIndex((x) => x.instanceId === id);
        if (i < 0) return {};
        const sections = s.page.sections.slice();
        sections[i] = doc;
        return { page: { ...s.page, sections, updated: Date.now() }, active: doc.instanceId, doc, selected: null };
      }),
      };
    },
    {
      partialize: (s) => ({ doc: s.doc, page: s.page, active: s.active }),
      limit: 150,
      equality: (a, b) => a.doc === b.doc && a.page === b.page,
      // Group rapid edits (typing) into one undo step.
      handleSet: (handleSet) => {
        let t: ReturnType<typeof setTimeout> | undefined;
        let first = true;
        return (...args: Parameters<typeof handleSet>) => {
          if (first) { handleSet(...args); first = false; }
          clearTimeout(t);
          t = setTimeout(() => { first = true; }, 400);
        };
      },
    },
  ),
);

/* ---------- autosave ---------- */
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s) => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const { viewport, customWidth, liveCss, tab } = s.ui;
      const doc = s.mode === 'page' ? s.stash ?? s.doc : s.doc;
      localStorage.setItem(LS_KEY, JSON.stringify({ doc, drafts: s.drafts, ui: { viewport, customWidth, liveCss, tab } }));
      const pages = s.page ? [s.page, ...s.pages.filter((p) => p.id !== s.page!.id)] : s.pages;
      localStorage.setItem(LS_PAGES, JSON.stringify({ current: s.page?.id ?? null, pages }));
      localStorage.setItem(LS_GLOBALS, JSON.stringify(s.globals));
    } catch {
      /* quota or private mode: ignore */
    }
  }, 400);
});

export const undo = () => useStore.temporal.getState().undo();
export const redo = () => useStore.temporal.getState().redo();

/* ---------- saved components library ---------- */
export function listSaved(): SavedItem[] {
  try {
    return JSON.parse(localStorage.getItem(LS_SAVED) || '[]');
  } catch {
    return [];
  }
}
export function saveCurrent(name: string): SavedItem | null {
  const { doc, savedId } = useStore.getState();
  const items = listSaved();
  const id = savedId ?? uid();
  const item: SavedItem = { id, name, updated: Date.now(), doc: { ...doc, name } };
  const next = [item, ...items.filter((i) => i.id !== id)];
  try {
    localStorage.setItem(LS_SAVED, JSON.stringify(next));
  } catch {
    return null;
  }
  useStore.setState({ savedId: id, doc: { ...doc, name } });
  return item;
}
export function deleteSaved(id: string) {
  try {
    localStorage.setItem(LS_SAVED, JSON.stringify(listSaved().filter((i) => i.id !== id)));
  } catch {
    /* ignore */
  }
}
