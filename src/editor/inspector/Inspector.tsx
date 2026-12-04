import { useEffect, useMemo, useRef } from 'react';
import { RotateCcw, Play, Type, Palette, Sparkles, ArrowLeft, ChevronUp, ChevronDown, Copy, Trash2, Globe, Shuffle, ShieldCheck } from 'lucide-react';
import { useStore } from '../../store';
import { getComponent } from '../../components/registry';
import { COMMON_MOTION_FIELDS, COMMON_STYLE_FIELDS } from '../../lib/commonFields';
import { walkFields, type ItemStep } from '../../lib/fieldPath';
import type { ComponentDef, Field, Tab } from '../../lib/types';
import { SIZE_MAX, SIZE_MIN } from '../../export/sizes';
import { renderDoc } from '../../export/render';
import { lintAccessibility } from '../../export/a11y';
import { CommonFieldGroup, FieldGroup } from './Fields';
import { A11yPanel } from './A11yPanel';
import { cx, Help, IconButton, Tip } from '../ui';

const TABS: { id: Tab; label: string; icon: typeof Type }[] = [
  { id: 'content', label: 'Content', icon: Type },
  { id: 'style', label: 'Style', icon: Palette },
  { id: 'behaviour', label: 'Motion', icon: Sparkles },
  { id: 'a11y', label: 'A11y', icon: ShieldCheck },
];

export function Inspector() {
  const doc = useStore((s) => s.doc);
  const globals = useStore((s) => s.globals);
  const docComponent = doc.component;
  const props = doc.props;
  const tab = useStore((s) => s.ui.tab);
  const setUi = useStore((s) => s.setUi);
  const selected = useStore((s) => s.selected);
  const focusNonce = useStore((s) => s.focusNonce);
  const resetDoc = useStore((s) => s.resetDoc);
  const applyPreset = useStore((s) => s.applyPreset);
  const replay = useStore((s) => s.replay);
  const def = getComponent(docComponent);
  const scroller = useRef<HTMLDivElement>(null);
  const pageMode = useStore((s) => s.mode === 'page');
  const sectionName = doc.name;

  const a11yAlertCount = useMemo(() => {
    const out = renderDoc(doc, { preview: false, includeState: false, globals });
    if (!out.html) return 0;
    return lintAccessibility(out.html).filter((i) => i.level === 'error' || i.level === 'warn').length;
  }, [doc, globals]);

  const chain = def ? walkFields(def.fields, props, selected) : { items: [] as ItemStep[] };
  const focus = tab === 'content' ? chain.items[chain.items.length - 1] : undefined;
  const focusKey = focus ? `${focus.listPath}.${focus.index}` : '';

  // Opening an item starts at its top.
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); }, [focusKey]);

  // Scroll to / focus the field that was clicked in the preview.
  useEffect(() => {
    if (!selected) return;
    const t = setTimeout(() => {
      const el = scroller.current?.querySelector<HTMLElement>(`[data-field-path="${CSS.escape(selected)}"]`);
      if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (focusNonce) {
        const input = el.querySelector<HTMLElement>('input:not([type=file]):not([type=range]), textarea, .ProseMirror');
        input?.focus({ preventScroll: true });
      }
    }, 60);
    return () => clearTimeout(t);
  }, [selected, focusNonce]);

  if (!def) return null;
  const Icon = def.icon;
  const hasTab = (t: Tab) => def.fields.some((f) => (f.tab ?? 'content') === t);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-zinc-200 px-4 py-3">
        <span className="flex size-7 items-center justify-center rounded-md bg-[#cc0633]/10 text-[#cc0633]"><Icon className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h2 className="truncate text-sm font-semibold text-zinc-900">{pageMode ? sectionName : def.name}</h2>
            <Help side="bottom">{def.description} Click anything in the preview to edit it; click selected text again to type in place.</Help>
          </div>
        </div>
        {pageMode && <IconButton label="Switch component" onClick={() => setUi({ pageTab: 'switch', panel: window.innerWidth < 1024 ? 'library' : null })}><Shuffle className="size-4" /></IconButton>}
        <IconButton label="Reset to defaults" onClick={() => { if (confirm('Reset this component to its defaults?')) resetDoc(); }}><RotateCcw className="size-4" /></IconButton>
      </div>

      <div data-tour="inspector-tabs" role="tablist" aria-label="Inspector sections" className="flex gap-1 border-b border-zinc-200 px-3 pt-2">
        {TABS.map((t) => {
          const I = t.icon;
          return (
            <button key={t.id} id={`insp-tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`insp-panel-${t.id}`} onClick={() => setUi({ tab: t.id })}
              className={cx('-mb-px flex items-center gap-1.5 border-b-2 px-2.5 pb-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-600',
                tab === t.id ? 'border-[#cc0633] text-zinc-900' : 'border-transparent text-zinc-600 hover:text-zinc-900')}>
              <I className="size-3.5" aria-hidden="true" />
              <span>{t.label}</span>
              {t.id === 'a11y' && a11yAlertCount > 0 && (
                <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-900 tabular-nums" aria-label={`${a11yAlertCount} accessibility alerts`}>
                  {a11yAlertCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div ref={scroller} id={`insp-panel-${tab}`} role="tabpanel" aria-labelledby={`insp-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {tab === 'content' && (focus
          ? <ItemFocus steps={chain.items} />
          : <div className="pt-4"><FieldGroup fields={def.fields} base="props" tab="content" /></div>)}

        {tab === 'style' && (
          <div className="space-y-6 pt-4">
            {!!def.presets?.length && (
              <section>
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Variants</div>
                <div className="flex flex-wrap gap-1.5">
                  {def.presets.map((p, i) => (
                    <button key={p.name} type="button" onClick={() => applyPreset(i)}
                      className="rounded-full border border-zinc-200 px-3 py-1 text-xs font-medium text-zinc-700 transition hover:border-[#cc0633] hover:text-[#cc0633]">
                      {p.name}
                    </button>
                  ))}
                </div>
              </section>
            )}
            {hasTab('style') && <Section title={def.name}><FieldGroup fields={def.fields} base="props" tab="style" /></Section>}
            <SizesSection def={def} />
            <Section title="Theme" action={<CommonActions fields={COMMON_STYLE_FIELDS} />}><CommonFieldGroup fields={COMMON_STYLE_FIELDS} scope="doc" /></Section>
          </div>
        )}

        {tab === 'behaviour' && (
          <div className="space-y-6 pt-4">
            {hasTab('behaviour') && <Section title="Interaction"><FieldGroup fields={def.fields} base="props" tab="behaviour" /></Section>}
            <Section title="Animation" action={
              <div className="flex items-center gap-1">
                <CommonActions fields={COMMON_MOTION_FIELDS} />
                <button type="button" onClick={replay} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100"><Play className="size-3" aria-hidden="true" />Replay</button>
              </div>
            }>
              <CommonFieldGroup fields={COMMON_MOTION_FIELDS} scope="doc" />
            </Section>
          </div>
        )}

        {tab === 'a11y' && <A11yPanel />}
      </div>
    </div>
  );
}

/** "Use global for all" (when anything is set locally) and a shortcut to the global settings. */
function CommonActions({ fields }: { fields: Field[] }) {
  const common = useStore((s) => s.doc.common);
  const clearCommon = useStore((s) => s.clearCommon);
  const setUi = useStore((s) => s.setUi);
  const local = fields.filter((f) => (common as any)[f.key] !== undefined);
  return (
    <div className="flex items-center gap-0.5">
      {local.length > 0 && (
        <Tip label="Use global settings for all of these">
          <button type="button" onClick={() => local.forEach((f) => clearCommon(f.key as any))}
            className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-50">
            <RotateCcw className="size-3" />{local.length}
          </button>
        </Tip>
      )}
      <Tip label="Global settings">
        <button type="button" aria-label="Global settings" onClick={() => setUi({ globalsOpen: true })}
          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"><Globe className="size-3.5" /></button>
      </Tip>
    </div>
  );
}

/** The selected list item on its own: breadcrumb, step through siblings, its fields. */
function ItemFocus({ steps }: { steps: ItemStep[] }) {
  const select = useStore((s) => s.select);
  const duplicateItem = useStore((s) => s.duplicateItem);
  const removeItem = useStore((s) => s.removeItem);
  const step = steps[steps.length - 1];
  const parent = steps[steps.length - 2];
  const back = () => select(parent ? `${parent.listPath}.${parent.index}` : null);
  const go = (i: number) => select(`${step.listPath}.${i}`);
  const list = `props.${step.listPath}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement).closest('input, textarea, select, .ProseMirror, [role=dialog]')) return;
      back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-4 mb-4 border-b border-zinc-100 bg-white px-2 py-2">
        <div className="flex items-center gap-1">
          <IconButton label={parent ? `Back to ${parent.title}` : 'All content (Esc)'} onClick={back}><ArrowLeft className="size-4" /></IconButton>
          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1 text-xs text-zinc-500">
            <button type="button" onClick={() => select(null)} className="shrink-0 hover:text-zinc-900">Content</button>
            {steps.map((s, k) => (
              <span key={s.listPath} className="flex min-w-0 items-center gap-1">
                <span className="text-zinc-300">/</span>
                {k < steps.length - 1
                  ? <button type="button" onClick={() => select(`${s.listPath}.${s.index}`)} className="min-w-0 truncate hover:text-zinc-900">{s.title}</button>
                  : <span className="min-w-0 truncate font-semibold text-zinc-900">{s.title}</span>}
              </span>
            ))}
          </nav>
        </div>
        <div className="mt-1 flex items-center gap-0.5 pl-1">
          <span className="mr-auto pl-1 text-[11px] text-zinc-400 tabular-nums">{cap(step.noun)} {step.index + 1} of {step.count}</span>
          <IconButton label={`Previous ${step.noun}`} disabled={step.index === 0} onClick={() => go(step.index - 1)}><ChevronUp className="size-4" /></IconButton>
          <IconButton label={`Next ${step.noun}`} disabled={step.index >= step.count - 1} onClick={() => go(step.index + 1)}><ChevronDown className="size-4" /></IconButton>
          <span className="mx-1 h-4 w-px bg-zinc-200" />
          <IconButton label="Duplicate" disabled={step.count >= step.max} onClick={() => duplicateItem(list, step.index)}><Copy className="size-3.5" /></IconButton>
          <IconButton label="Delete" disabled={step.count <= step.min} onClick={() => { removeItem(list, step.index); if (step.count > 1) select(`${step.listPath}.${Math.max(0, step.index - 1)}`); }}><Trash2 className="size-3.5" /></IconButton>
        </div>
      </div>
      <FieldGroup key={`${step.listPath}.${step.index}`} fields={step.itemFields} base={`props.${step.listPath}.${step.index}`} />
    </div>
  );
}

/** One slider per text part in the preview (titles, labels, body…), applied to every item. */
function SizesSection({ def }: { def: ComponentDef }) {
  const parts = useStore((s) => s.ui.parts);
  const props = useStore((s) => s.doc.props);
  const setSize = useStore((s) => s.setSize);
  const select = useStore((s) => s.select);
  const selected = useStore((s) => s.selected);
  const sizes: Record<string, number> = props._sizes ?? {};
  if (!parts.length) return null;
  const changed = parts.filter((p) => sizes[p.key] && sizes[p.key] !== 100);
  const label = (sample: string) => {
    const ch = walkFields(def.fields, props, sample);
    const list = ch.items[ch.items.length - 1];
    return [list?.field.label, ch.leaf?.label].filter(Boolean).join(' › ') || sample;
  };
  return (
    <Section title="Sizes" action={
      <div className="flex items-center gap-0.5">
        {changed.length > 0 && (
          <Tip label="Reset all sizes">
            <button type="button" onClick={() => changed.forEach((p) => setSize(p.key, 100))}
              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-50"><RotateCcw className="size-3" />{changed.length}</button>
          </Tip>
        )}
        <Help side="left">Text size of each part, applied to every item (all card titles, for example). Select text in the preview for quick A−/A+.</Help>
      </div>
    }>
      <div className="space-y-2">
        {parts.map((p) => {
          const v = sizes[p.key] ?? 100;
          const on = !!selected && selected.split('.').filter((s) => !/^\d+$/.test(s)).join('/') === p.key;
          return (
            <div key={p.key} className={cx('flex items-center gap-2 rounded-md', on && 'ring-2 ring-sky-500 ring-offset-2')}>
              <button type="button" onClick={() => select(p.sample)} title="Show in preview"
                className={cx('w-28 shrink-0 truncate text-left text-xs', v !== 100 ? 'font-medium text-sky-700' : 'text-zinc-600 hover:text-zinc-900')}>{label(p.sample)}</button>
              <input type="range" min={SIZE_MIN} max={SIZE_MAX} step={5} value={v} aria-label={`${label(p.sample)} size`}
                onChange={(e) => setSize(p.key, Number(e.target.value))} className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[#cc0633]" />
              <button type="button" onClick={() => setSize(p.key, 100)} disabled={v === 100} title="Reset"
                className="w-10 shrink-0 rounded text-right text-[11px] text-zinc-500 tabular-nums hover:text-zinc-900 disabled:hover:text-zinc-500">{v}%</button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">{title}</div>
        {action}
      </div>
      {children}
    </section>
  );
}
