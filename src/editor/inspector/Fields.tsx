import { useEffect, useState, type ReactNode } from 'react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import * as Popover from '@radix-ui/react-popover';
import { ChevronRight, Copy, GripVertical, Plus, Trash2, Link2, Globe, RotateCcw } from 'lucide-react';
import type { BlocksField, Common, Field, ListField } from '../../lib/types';
import { useStore } from '../../store';
import { getIn } from '../../lib/path';
import { itemTitle } from '../../lib/fieldPath';
import { inheritedCommon } from '../../lib/common';
import { getComponent } from '../../components/registry';
import { THEMES, colorName, resolveTheme } from '../../theme/theme';
import { cx, Help, inputCls, Label, Segmented, Slider, Switch, Tip } from '../ui';
import { RichText } from './RichText';
import { ImageInput } from './ImageInput';
import { ColorPicker } from './ColorPicker';

const rel = (full: string) => full.replace(/^props\./, '');

/** Renders a set of fields for one object (props or a list item). */
export function FieldGroup({ fields, base, tab }: { fields: Field[]; base: string; tab?: string }) {
  const parent = useStore((s) => getIn(s.doc, base));
  return (
    <div className="space-y-4">
      {fields
        .filter((f) => !tab || (f.tab ?? 'content') === tab)
        .filter((f) => !f.showIf || f.showIf(parent ?? {}))
        .map((f) => <FieldControl key={f.key} field={f} path={`${base}.${f.key}`} />)}
    </div>
  );
}

/** The bare input for a scalar field (no label). */
function FieldInput({ field, value, onChange, id, autoFocusRich, autoColor }: {
  field: Field; value: any; onChange: (v: any) => void; id: string; autoFocusRich?: boolean; autoColor?: string;
}): ReactNode {
  switch (field.type) {
    case 'text':
      return field.multiline
        ? <textarea id={id} rows={3} className={cx(inputCls, 'resize-y')} value={value ?? ''} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} className={inputCls} value={value ?? ''} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />;
    case 'url':
      return (
        <div className="relative">
          <Link2 className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-400" />
          <input id={id} className={cx(inputCls, 'pl-8')} value={value ?? ''} placeholder={field.placeholder ?? 'https://www.sfu.ca/siat/…'} onChange={(e) => onChange(e.target.value.trim())} />
        </div>
      );
    case 'richtext':
      return <RichText value={value ?? ''} onChange={onChange} autoFocus={autoFocusRich} />;
    case 'image':
      return <ImageInput id={id} value={value} onChange={onChange} />;
    case 'color':
      return <ColorPicker id={id} value={value ?? ''} onChange={onChange} allowAuto={field.allowAuto} autoColor={autoColor} />;
    case 'select': {
      const short = field.options.length <= 4 && field.options.every((o) => o.label.length <= 12);
      return short
        ? <Segmented value={String(value)} options={field.options} onChange={onChange} />
        : (
          <select id={id} className={cx(inputCls, 'cursor-pointer')} value={String(value)} onChange={(e) => onChange(e.target.value)}>
            {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
    }
    case 'number':
      return <Slider value={Number(value ?? field.min)} min={field.min} max={field.max} step={field.step} unit={field.unit} onChange={onChange} />;
    case 'toggle':
      return <Switch id={id} checked={!!value} onChange={onChange} />;
    default:
      return null;
  }
}

function FieldControl({ field, path }: { field: Field; path: string }) {
  const value = useStore((s) => getIn(s.doc, path));
  const setValue = useStore((s) => s.setValue);
  const set = (v: any) => setValue(path, v);
  const selected = useStore((s) => s.selected);
  const focusNonce = useStore((s) => s.focusNonce);
  const isSel = selected === rel(path);
  const id = `f-${path}`;
  const [autoFocusRich, setAutoFocusRich] = useState(false);

  useEffect(() => {
    if (!isSel || !focusNonce) return;
    if (field.type === 'richtext') setAutoFocusRich(true);
  }, [isSel, focusNonce, field.type]);

  if (field.type === 'list') return <ListControl field={field} path={path} />;
  if (field.type === 'blocks') return <BlocksControl field={field} path={path} />;

  if (field.type === 'toggle') {
    return (
      <div data-field-path={rel(path)} className={cx('flex items-center justify-between gap-3 rounded-md', isSel && 'ring-2 ring-sky-500 ring-offset-4')}>
        <div className="flex items-center gap-1">
          <label htmlFor={id} className="text-xs font-medium text-zinc-600">{field.label}</label>
          {field.help && <Help>{field.help}</Help>}
        </div>
        <FieldInput field={field} value={value} onChange={set} id={id} />
      </div>
    );
  }
  return (
    <div data-field-path={rel(path)} className={cx('rounded-md transition', isSel && 'ring-2 ring-sky-500 ring-offset-4')}>
      <Label htmlFor={id} help={field.help}>{field.label}</Label>
      <FieldInput field={field} value={value} onChange={set} id={id} autoFocusRich={autoFocusRich} />
    </div>
  );
}

/* ----------------------- Shared (common) settings ----------------------- */

function displayValue(field: Field, v: any): string {
  if (field.type === 'select') return field.options.find((o) => o.value === String(v))?.label ?? String(v);
  if (field.type === 'color') return v ? colorName(v) : 'Auto';
  if (field.type === 'number') return `${v}${field.unit ?? ''}`;
  return String(v);
}

/**
 * Theme, colour, corners, motion…  scope "doc" edits this component's local overrides
 * (unset = inherit the global value); scope "global" edits the global settings.
 */
export function CommonFieldGroup({ fields, scope }: { fields: Field[]; scope: 'doc' | 'global' }) {
  const local = useStore((s) => s.doc.common);
  const globals = useStore((s) => s.globals);
  const component = useStore((s) => s.doc.component);
  const setValue = useStore((s) => s.setValue);
  const setGlobal = useStore((s) => s.setGlobal);
  const clearCommon = useStore((s) => s.clearCommon);
  const def = getComponent(component);
  const inherited = scope === 'doc' ? inheritedCommon(def, globals) : globals;
  const eff: Common = scope === 'doc' ? { ...inherited, ...stripUndef(local) } : globals;
  const autoAccent = resolveTheme({ ...eff, accent: '' }).accent;
  const autoBg = resolveTheme({ ...eff, background: '' }).bg;

  return (
    <div className="space-y-4">
      {fields.filter((f) => !f.showIf || f.showIf(eff)).map((f) => {
        const key = f.key as keyof Common;
        const isLocal = scope === 'doc' && local[key] !== undefined;
        const fromComponent = scope === 'doc' && !isLocal && !!def?.commonDefaults && key in def.commonDefaults;
        const value = eff[key];
        const onChange = (v: any) => (scope === 'doc' ? setValue(`common.${key}`, v) : setGlobal(key, v));
        const id = `c-${scope}-${key}`;
        const autoColor = key === 'accent' ? autoAccent : key === 'background' ? (autoBg === 'transparent' ? undefined : autoBg) : undefined;
        return (
          <div key={key} data-field-path={scope === 'doc' ? `common.${key}` : undefined}>
            <div className="mb-1.5 flex items-center gap-1">
              <label htmlFor={id} className={cx('text-xs font-medium', isLocal ? 'text-sky-700' : 'text-zinc-600')}>{f.label}</label>
              {f.help && <Help>{f.help}</Help>}
              {scope === 'doc' && (
                <span className="ml-auto flex items-center">
                  {isLocal ? (
                    <Tip label={`Set here · global is ${displayValue(f, inherited[key])}`} side="left">
                      <button type="button" aria-label={`Use global ${f.label}`} onClick={() => clearCommon(key)}
                        className="flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-medium text-sky-700 hover:bg-sky-50">
                        <RotateCcw className="size-3" />Global
                      </button>
                    </Tip>
                  ) : (
                    <Tip label={fromComponent ? 'This component’s default' : 'From global settings'} side="left">
                      <span className="flex items-center px-1 text-zinc-300"><Globe className="size-3" /></span>
                    </Tip>
                  )}
                </span>
              )}
            </div>
            {key === 'theme' && f.type === 'select'
              ? <ThemePicker value={String(value)} onChange={onChange} />
              : <FieldInput field={f} value={value} onChange={onChange} id={id} autoColor={autoColor} />}
          </div>
        );
      })}
    </div>
  );
}

function stripUndef<T extends object>(o: T): Partial<T> {
  const out: any = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out;
}

/** Themes as small colour cards. */
function ThemePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
      {Object.entries(THEMES).map(([k, t]) => {
        const bg = t.bg === 'transparent' ? '#ffffff' : t.bg;
        return (
          <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}
            className={cx('overflow-hidden rounded-md border text-left transition', value === k ? 'border-zinc-900 ring-1 ring-zinc-900' : 'border-zinc-200 hover:border-zinc-400')}>
            <span className="flex h-7 items-center gap-1 px-1.5" style={{ background: bg }}>
              <span className="h-1.5 w-5 rounded-full" style={{ background: t.heading }} />
              <span className="ml-auto size-2.5 rounded-full" style={{ background: t.accent, boxShadow: '0 0 0 1px rgba(0,0,0,.12)' }} />
            </span>
            <span className="block truncate px-1.5 py-1 text-[10px] font-medium text-zinc-600">{t.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------- Sortable lists ---------------------------- */

function useListDnd(path: string) {
  const moveItem = useStore((s) => s.moveItem);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const items: any[] = useStore((s) => getIn(s.doc, path)) ?? [];
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = items.findIndex((i) => i._id === e.active.id);
    const to = items.findIndex((i) => i._id === e.over!.id);
    if (from >= 0 && to >= 0) moveItem(path, from, to);
  };
  return { sensors, items, onDragEnd };
}

/** Each row opens the item on its own (see ItemFocus in Inspector). */
function ListControl({ field, path }: { field: ListField; path: string }) {
  const { sensors, items, onDragEnd } = useListDnd(path);
  const addItem = useStore((s) => s.addItem);
  const canAdd = !field.max || items.length < field.max;
  return (
    <div data-field-path={rel(path)}>
      <Label help={field.help}>{field.label} <span className="text-zinc-400">· {items.length}</span></Label>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((i) => i._id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-1.5">
            {items.map((item, i) => (
              <SortableRow key={item._id} id={item._id} path={path} index={i} count={items.length} min={field.min ?? 0}
                title={itemTitle(field, item, i)}
                thumb={field.thumbKey ? item[field.thumbKey]?.src : undefined} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {canAdd && (
        <button type="button" onClick={() => addItem(path, field.newItem(items.length))}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-zinc-300 py-2 text-xs font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-zinc-50">
          <Plus className="size-3.5" /> Add {field.itemLabel}
        </button>
      )}
    </div>
  );
}

function BlocksControl({ field, path }: { field: BlocksField; path: string }) {
  const { sensors, items, onDragEnd } = useListDnd(path);
  const addItem = useStore((s) => s.addItem);
  const [menu, setMenu] = useState(false);
  return (
    <div data-field-path={rel(path)}>
      <Label help="Drag to reorder here or in the preview. Set each block's width to place blocks side by side.">{field.label}</Label>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((i) => i._id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-1.5">
            {items.map((b, i) => {
              const bt = field.blockTypes[b.type];
              if (!bt) return null;
              const Icon = bt.icon;
              return (
                <SortableRow key={b._id} id={b._id} path={path} index={i} count={items.length} min={0}
                  title={itemTitle(field, b, i)} icon={<Icon className="size-3.5" />}
                  badge={b.width && b.width !== '100' ? widthLabel(b.width) : undefined}
                  thumb={b.image?.src} />
              );
            })}
          </div>
        </SortableContext>
      </DndContext>
      <Popover.Root open={menu} onOpenChange={setMenu}>
        <Popover.Trigger asChild>
          <button type="button" className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-zinc-300 py-2 text-xs font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-zinc-50">
            <Plus className="size-3.5" /> Add block
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content sideOffset={6} className="z-50 grid w-64 grid-cols-4 gap-1 rounded-lg border border-zinc-200 bg-white p-2 shadow-xl">
            {Object.entries(field.blockTypes).map(([k, bt]) => {
              const Icon = bt.icon;
              return (
                <button key={k} type="button" onClick={() => { addItem(path, bt.create()); setMenu(false); }}
                  className="flex flex-col items-center gap-1 rounded-md p-2 text-[11px] text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900">
                  <Icon className="size-4" />{bt.label}
                </button>
              );
            })}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

function SortableRow({ id, path, index, count, min, title, thumb, icon, badge }: {
  id: string; path: string; index: number; count: number; min: number; title: string; thumb?: string; icon?: ReactNode; badge?: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const removeItem = useStore((s) => s.removeItem);
  const duplicateItem = useStore((s) => s.duplicateItem);
  const select = useStore((s) => s.select);
  const r = `${rel(path)}.${index}`;

  return (
    <div ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={cx('group rounded-lg border bg-white', isDragging ? 'border-sky-400 shadow-lg' : 'border-zinc-200 hover:border-zinc-300')}>
      <div className="flex items-center gap-1.5 py-1 pr-1 pl-0.5">
        <button type="button" aria-label="Drag to reorder" {...attributes} {...listeners}
          className="flex h-8 w-5 cursor-grab touch-none items-center justify-center rounded text-zinc-400 hover:text-zinc-700 active:cursor-grabbing">
          <GripVertical className="size-3.5" />
        </button>
        <button type="button" onClick={() => select(r)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {thumb ? <img src={thumb} alt="" className="size-7 shrink-0 rounded object-cover" /> : icon ? <span className="flex size-7 shrink-0 items-center justify-center rounded bg-zinc-100 text-zinc-500">{icon}</span> : null}
          <span className="min-w-0 flex-1 truncate text-sm text-zinc-800">{title}</span>
          {badge && <span className="rounded bg-zinc-100 px-1.5 text-[10px] font-medium text-zinc-500">{badge}</span>}
        </button>
        <Tip label="Duplicate"><button type="button" aria-label="Duplicate" onClick={() => duplicateItem(path, index)} className="rounded p-1.5 text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-zinc-100 hover:text-zinc-700 focus-visible:opacity-100 max-md:opacity-100"><Copy className="size-3.5" /></button></Tip>
        <Tip label="Delete"><button type="button" aria-label="Delete" disabled={count <= min} onClick={() => removeItem(path, index)} className="rounded p-1.5 text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 disabled:opacity-30 disabled:hover:bg-transparent max-md:opacity-100"><Trash2 className="size-3.5" /></button></Tip>
        <button type="button" aria-label={`Edit ${title}`} onClick={() => select(r)} className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"><ChevronRight className="size-4" /></button>
      </div>
    </div>
  );
}

function widthLabel(w: string) {
  return ({ '75': '¾', '66': '⅔', '50': '½', '33': '⅓', '25': '¼' } as Record<string, string>)[w] ?? w;
}
