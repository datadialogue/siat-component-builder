import { useMemo, useRef, useState, type ReactNode } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, Copy, FilePlus2, GripVertical, Layers, Plus, Search, Shuffle, Trash2, X, FileText, Check } from 'lucide-react';
import { components, getComponent } from '../components/registry';
import { newDoc, useStore } from '../store';
import type { Doc } from '../lib/types';
import { cx, Help, Tip } from '../editor/ui';
import { Thumb } from './Thumb';
import { ADD_MIME, addPayload } from './util';
import { switchContent } from './switch';
import { TEMPLATES } from './templates';

const CATS = ['Media', 'Content', 'Interactive', 'Layout'] as const;

/** Left panel of the page builder: add sections, the section list, and "switch component". */
export function PagePanel({ onPick }: { onPick?: () => void }) {
  const tab = useStore((s) => s.ui.pageTab);
  const setUi = useStore((s) => s.setUi);
  const active = useStore((s) => s.active);
  const tabs: { id: typeof tab; label: string; icon: typeof Plus; hidden?: boolean }[] = [
    { id: 'add', label: 'Add', icon: Plus },
    { id: 'layers', label: 'Sections', icon: Layers },
    { id: 'switch', label: 'Switch', icon: Shuffle, hidden: !active },
  ];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageMenu />
      <div role="tablist" className="flex gap-1 border-b border-zinc-200 px-3 pt-1">
        {tabs.filter((t) => !t.hidden).map((t) => {
          const I = t.icon;
          return (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setUi({ pageTab: t.id })}
              className={cx('-mb-px flex items-center gap-1.5 border-b-2 px-2 pb-2 text-xs font-medium transition',
                tab === t.id ? 'border-[#cc0633] text-zinc-900' : 'border-transparent text-zinc-500 hover:text-zinc-800')}>
              <I className="size-3.5" />{t.label}
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'add' && <AddTab onPick={onPick} />}
        {tab === 'layers' && <LayersTab onPick={onPick} />}
        {tab === 'switch' && (active ? <SwitchTab onPick={onPick} /> : <AddTab onPick={onPick} />)}
      </div>
    </div>
  );
}

/* ------------------------------ page menu ------------------------------ */

function PageMenu() {
  const page = useStore((s) => s.page);
  const pages = useStore((s) => s.pages);
  const createPage = useStore((s) => s.createPage);
  const openPage = useStore((s) => s.openPage);
  const deletePage = useStore((s) => s.deletePage);
  const [open, setOpen] = useState(false);
  const all = page ? [page, ...pages.filter((p) => p.id !== page.id)] : pages;
  const item = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-100';
  return (
    <div className="flex items-center gap-1 border-b border-zinc-200 px-3 py-2.5">
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left hover:bg-zinc-100">
            <FileText className="size-4 shrink-0 text-zinc-500" />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900">{page?.name ?? 'No page'}</span>
            <ChevronDown className="size-3.5 shrink-0 text-zinc-400" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={4} collisionPadding={12} className="z-50 w-64 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-xl">
            <div className="px-2 pt-1 pb-1 text-[10px] font-semibold tracking-wide text-zinc-400 uppercase">Pages</div>
            <div className="max-h-56 overflow-y-auto">
              {all.map((p) => (
                <div key={p.id} className="group flex items-center">
                  <button type="button" className={item} onClick={() => { openPage(p.id); setOpen(false); }}>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="text-[11px] text-zinc-400">{p.sections.length}</span>
                    {p.id === page?.id && <Check className="size-3.5 text-[#cc0633]" />}
                  </button>
                  <Tip label="Delete page">
                    <button type="button" aria-label={`Delete ${p.name}`} onClick={() => { if (confirm(`Delete "${p.name}"?`)) deletePage(p.id); }}
                      className="rounded p-1 text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100"><Trash2 className="size-3.5" /></button>
                  </Tip>
                </div>
              ))}
            </div>
            <div className="mt-1 border-t border-zinc-100 px-2 pt-2 pb-1 text-[10px] font-semibold tracking-wide text-zinc-400 uppercase">New page</div>
            {TEMPLATES.map((t) => (
              <button key={t.id} type="button" className={item} onClick={() => { createPage(t.id === 'blank' ? 'Untitled page' : t.name, t.sections()); setOpen(false); }}>
                <FilePlus2 className="size-3.5 text-zinc-400" />{t.name}
              </button>
            ))}
            {page && (
              <button type="button" className={item} onClick={() => { createPage(`${page.name} copy`, structuredClone(page.sections)); setOpen(false); }}>
                <Copy className="size-3.5 text-zinc-400" />Duplicate this page
              </button>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Help side="right">Build a page from components. Every section is its own AEM HTML component: add them in order and paste each one. Hover a section on the page to move, switch, copy or delete it.</Help>
    </div>
  );
}

/* -------------------------------- add -------------------------------- */

/** Default docs for thumbnails, made once (stable objects keep the render cache warm). */
const DEFAULTS = new Map<string, Doc>();
const defaultDoc = (id: string, preset = -1) => {
  const k = `${id}:${preset}`;
  if (!DEFAULTS.has(k)) DEFAULTS.set(k, { ...newDoc(id, preset), instanceId: `th${DEFAULTS.size}` });
  return DEFAULTS.get(k)!;
};

function AddTab({ onPick }: { onPick?: () => void }) {
  const addSection = useStore((s) => s.addSection);
  const addAt = useStore((s) => s.ui.addAt);
  const count = useStore((s) => s.page?.sections.length ?? 0);
  const setUi = useStore((s) => s.setUi);
  const [q, setQ] = useState('');
  const hit = (c: (typeof components)[number]) => !q || `${c.name} ${c.description} ${c.category}`.toLowerCase().includes(q.toLowerCase());
  const add = (id: string, preset = -1) => { addSection(newDoc(id, preset)); onPick?.(); };

  return (
    <div className="space-y-4 p-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search components" aria-label="Search components"
          className="w-full rounded-md border border-zinc-200 bg-white py-1.5 pr-2 pl-8 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20" />
      </div>
      {addAt != null && (
        <div className="flex items-center gap-2 rounded-md bg-sky-50 px-2.5 py-1.5 text-xs text-sky-800">
          <span className="flex-1">Adding at position {Math.min(addAt, count) + 1}</span>
          <button type="button" aria-label="Add after the selected section instead" onClick={() => setUi({ addAt: null })} className="rounded p-0.5 hover:bg-sky-100"><X className="size-3.5" /></button>
        </div>
      )}
      {CATS.map((cat) => {
        const list = components.filter((c) => c.category === cat && hit(c));
        if (!list.length) return null;
        return (
          <section key={cat}>
            <div className="mb-1.5 px-0.5 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">{cat}</div>
            <div className="space-y-2.5">
              {list.map((c) => (
                <Card key={c.id} title={c.name} hint={c.description} payload={addPayload(c.id)} onClick={() => add(c.id)} icon={<c.icon className="size-3.5" />}
                  doc={defaultDoc(c.id)}
                  footer={c.presets && c.presets.length > 1 ? (
                    <div className="flex flex-wrap gap-1 px-2 pb-2">
                      {c.presets.map((p, i) => (
                        <button key={p.name} type="button" draggable onDragStart={(e) => drag(e, addPayload(c.id, i))}
                          onClick={(e) => { e.stopPropagation(); add(c.id, i); }}
                          className="rounded-full border border-zinc-200 px-2 py-0.5 text-[11px] text-zinc-600 hover:border-[#cc0633] hover:text-[#cc0633]">{p.name}</button>
                      ))}
                    </div>
                  ) : null} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function drag(e: React.DragEvent, payload: string) {
  e.stopPropagation();
  e.dataTransfer.setData(ADD_MIME, payload);
  e.dataTransfer.setData('text/plain', payload);
  e.dataTransfer.effectAllowed = 'copy';
}

/** A clickable / draggable thumbnail card. */
function Card({ title, hint, doc, onClick, payload, icon, footer, current }: {
  title: string; hint?: string; doc: Doc; onClick: () => void; payload?: string; icon?: ReactNode; footer?: ReactNode; current?: boolean;
}) {
  return (
    <div className={cx('group overflow-hidden rounded-lg border bg-white transition', current ? 'border-[#cc0633] ring-1 ring-[#cc0633]' : 'border-zinc-200 hover:border-zinc-400 hover:shadow-md')}>
      <button type="button" title={hint} onClick={onClick} draggable={!!payload} onDragStart={payload ? (e) => drag(e, payload) : undefined}
        className="block w-full cursor-pointer text-left active:cursor-grabbing">
        <Thumb doc={doc} />
        <span className="flex items-center gap-1.5 border-t border-zinc-100 px-2 py-1.5">
          {icon && <span className="text-zinc-400 group-hover:text-[#cc0633]">{icon}</span>}
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-800">{title}</span>
          {current ? <Check className="size-3.5 text-[#cc0633]" /> : <Plus className="size-3.5 text-zinc-300 group-hover:text-zinc-600" />}
        </span>
      </button>
      {footer}
    </div>
  );
}

/* ------------------------------- switch ------------------------------- */

/**
 * Previews of the selected section's content in every other component.
 * While you try layouts, the content comes from the section as it was before the first
 * switch, so switching to a simpler component and back doesn't lose anything.
 */
const base = { id: '', doc: null as Doc | null, produced: null as Doc | null };

function SwitchTab({ onPick }: { onPick?: () => void }) {
  const doc = useStore((s) => s.doc);
  const active = useStore((s) => s.active)!;
  const replaceSection = useStore((s) => s.replaceSection);
  if (base.id !== active || base.produced !== doc) { base.id = active; base.doc = doc; base.produced = null; }
  const src = base.doc!;
  const def = getComponent(doc.component)!;
  const srcDef = getComponent(src.component)!;

  const options = useMemo(() => components.map((c) => ({ c, d: switchContent(src, c.id) })), [src]);
  const variants = useMemo(() => (srcDef.presets ?? []).map((p, i) => ({ p, d: switchContent(src, src.component, i) })), [src, srcDef]);
  const pick = (d: Doc) => { base.produced = d; replaceSection(active, d); onPick?.(); };

  return (
    <div className="space-y-4 p-3">
      <div className="flex items-start gap-1 text-xs text-zinc-500">
        <span className="flex-1">Your content in other layouts. Pick one to switch; undo goes back.</span>
        <Help side="right">Headings, items, images and links carry over. Text with no place in the new layout is kept aside while you keep switching.</Help>
      </div>
      {variants.length > 0 && (
        <section>
          <div className="mb-1.5 px-0.5 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">{srcDef.name} variants</div>
          <div className="grid grid-cols-2 gap-2">
            {variants.map(({ p, d }) => <Card key={p.name} title={p.name} doc={d} onClick={() => pick(d)} />)}
          </div>
        </section>
      )}
      <section>
        <div className="mb-1.5 px-0.5 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">Components</div>
        <div className="space-y-2.5">
          {options.map(({ c, d }) => (
            <Card key={c.id} title={c.name} hint={c.description} doc={c.id === doc.component ? doc : d} icon={<c.icon className="size-3.5" />}
              current={c.id === def.id} onClick={() => (c.id === def.id ? undefined : pick(d))} />
          ))}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------- layers ------------------------------- */

function LayersTab({ onPick }: { onPick?: () => void }) {
  const sections = useStore((s) => s.page?.sections ?? []);
  const active = useStore((s) => s.active);
  const activate = useStore((s) => s.activate);
  const moveSection = useStore((s) => s.moveSection);
  const setUi = useStore((s) => s.setUi);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = sections.findIndex((x) => x.instanceId === e.active.id);
    const to = sections.findIndex((x) => x.instanceId === e.over!.id);
    if (from >= 0 && to >= 0) moveSection(from, to);
  };
  if (!sections.length) {
    return (
      <div className="p-6 text-center text-sm text-zinc-500">
        No sections yet.
        <button type="button" onClick={() => setUi({ pageTab: 'add' })} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md bg-[#cc0633] py-2 text-sm font-semibold text-white hover:bg-[#a6192e]"><Plus className="size-4" />Add a section</button>
      </div>
    );
  }
  return (
    <div className="p-2">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={sections.map((x) => x.instanceId)} strategy={verticalListSortingStrategy}>
          <div className="space-y-1">
            {sections.map((d, i) => <LayerRow key={d.instanceId} doc={d} index={i} on={d.instanceId === active} onOpen={() => { activate(d.instanceId); onPick?.(); }} />)}
          </div>
        </SortableContext>
      </DndContext>
      <button type="button" onClick={() => setUi({ pageTab: 'add', addAt: sections.length })}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-zinc-300 py-2 text-xs font-medium text-zinc-600 hover:border-zinc-400 hover:bg-white">
        <Plus className="size-3.5" />Add section
      </button>
    </div>
  );
}

function LayerRow({ doc, index, on, onOpen }: { doc: Doc; index: number; on: boolean; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: doc.instanceId });
  const duplicateSection = useStore((s) => s.duplicateSection);
  const removeSection = useStore((s) => s.removeSection);
  const activate = useStore((s) => s.activate);
  const setValue = useStore((s) => s.setValue);
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const def = getComponent(doc.component);
  const Icon = def?.icon ?? Layers;
  const rename = (name: string) => { activate(doc.instanceId); setValue('name', name); };
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={cx('group flex items-center gap-1 rounded-lg border px-1 py-1', isDragging ? 'border-sky-400 bg-white shadow-lg' : on ? 'border-[#cc0633]/40 bg-[#cc0633]/5' : 'border-transparent hover:bg-white')}>
      <button type="button" aria-label="Drag to reorder" {...attributes} {...listeners} className="flex h-7 w-4 cursor-grab touch-none items-center justify-center text-zinc-300 hover:text-zinc-600"><GripVertical className="size-3.5" /></button>
      <span className="w-4 shrink-0 text-right text-[11px] font-semibold text-zinc-400 tabular-nums">{index + 1}</span>
      <span className={cx('flex size-7 shrink-0 items-center justify-center rounded-md', on ? 'bg-[#cc0633] text-white' : 'bg-white text-zinc-500 ring-1 ring-zinc-200')}><Icon className="size-3.5" /></span>
      {editing ? (
        <input ref={input} autoFocus defaultValue={doc.name} aria-label="Section name"
          onBlur={(e) => { rename(e.target.value || def?.name || 'Section'); setEditing(false); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }}
          className="min-w-0 flex-1 rounded border border-sky-500 px-1.5 py-0.5 text-sm outline-none" />
      ) : (
        <button type="button" onClick={onOpen} onDoubleClick={() => setEditing(true)} title="Click to edit · double-click to rename" className="min-w-0 flex-1 text-left">
          <span className="block truncate text-sm font-medium text-zinc-800">{doc.name}</span>
          {def && doc.name !== def.name && <span className="block truncate text-[11px] text-zinc-400">{def.name}</span>}
        </button>
      )}
      <Tip label="Duplicate"><button type="button" aria-label="Duplicate section" onClick={() => duplicateSection(doc.instanceId)} className="rounded p-1 text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-zinc-100 hover:text-zinc-700 focus-visible:opacity-100 max-lg:opacity-100"><Copy className="size-3.5" /></button></Tip>
      <Tip label="Delete"><button type="button" aria-label="Delete section" onClick={() => removeSection(doc.instanceId)} className="rounded p-1 text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 max-lg:opacity-100"><Trash2 className="size-3.5" /></button></Tip>
    </div>
  );
}
