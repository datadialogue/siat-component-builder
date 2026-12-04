import { useMemo, useState } from 'react';
import {
  Bookmark,
  Copy,
  Globe,
  Layers,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  User,
} from 'lucide-react';
import { components, getComponent } from '../components/registry';
import { useStore } from '../store';
import { useCloudStore } from '../cloudStore';
import { cx, Help } from './ui';

const CATS = ['Media', 'Content', 'Interactive', 'Layout'] as const;

export function Library({ onPick }: { onPick?: () => void }) {
  const current = useStore((s) => s.doc.component);
  const savedComponents = useCloudStore((s) => s.components);
  const componentsLoading = useCloudStore((s) => s.componentsLoading);
  const activeComponentId = useCloudStore((s) => s.activeComponentId);
  const workspace = useCloudStore((s) => s.workspace);
  const user = useCloudStore((s) => s.user);
  const openComponent = useCloudStore((s) => s.openComponent);
  const startNewInstance = useCloudStore((s) => s.startNewInstance);
  const duplicateComponent = useCloudStore((s) => s.duplicateComponent);
  const deleteComponent = useCloudStore((s) => s.deleteComponent);

  const [tab, setTab] = useState<'saved' | 'templates'>(() => (savedComponents.length > 0 ? 'saved' : 'templates'));
  const [queryText, setQueryText] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const usedTypes = useMemo(() => {
    const ids = Array.from(new Set(savedComponents.map((c) => c.baseComponent)));
    return ids
      .map((id) => ({ id, name: getComponent(id)?.name || id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [savedComponents]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return savedComponents.filter((c) => {
      if (typeFilter && c.baseComponent !== typeFilter) return false;
      if (!q) return true;
      const baseName = getComponent(c.baseComponent)?.name?.toLowerCase() || '';
      return (
        c.name.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        baseName.includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [savedComponents, queryText, typeFilter]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-zinc-200 px-3 pt-2.5 pb-2">
        <div className="flex items-center justify-between gap-1">
          <div role="tablist" aria-label="Component browser" className="flex flex-1 rounded-lg bg-zinc-200/70 p-0.5">
            <button
              type="button"
              role="tab"
              id="lib-tab-saved"
              aria-selected={tab === 'saved'}
              aria-controls="lib-panel-saved"
              onClick={() => setTab('saved')}
              className={cx(
                'flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-sky-600',
                tab === 'saved' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900',
              )}
            >
              <Bookmark className="size-3.5" aria-hidden="true" />
              <span>Saved</span>
              {savedComponents.length > 0 && (
                <span className="rounded-full bg-zinc-100 px-1.5 text-[10px] font-bold text-zinc-700 tabular-nums">
                  {savedComponents.length}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              id="lib-tab-templates"
              aria-selected={tab === 'templates'}
              aria-controls="lib-panel-templates"
              onClick={() => setTab('templates')}
              className={cx(
                'flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-sky-600',
                tab === 'templates' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900',
              )}
            >
              <Layers className="size-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          </div>
          <Help side="right">
            Use <b>New</b> to start a fresh instance of any base component. Use <b>Saved</b> to reopen, update, or push your saved instances—even multiple instances of the same base component for different pages.
          </Help>
        </div>

        {tab === 'saved' && (
          <div className="mt-2 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-600">
              <span className="inline-flex items-center gap-1 truncate font-medium">
                {workspace.kind === 'team' ? (
                  <>
                    <Users className="size-3 shrink-0 text-[#cc0633]" aria-hidden="true" />
                    <span className="truncate">{workspace.teamName}</span>
                  </>
                ) : (
                  <>
                    <User className="size-3 shrink-0 text-zinc-500" aria-hidden="true" />
                    <span>{user ? 'Personal cloud' : 'Local browser'}</span>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => setTab('templates')}
                className="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#cc0633] hover:bg-[#cc0633]/10"
              >
                <Plus className="size-3" aria-hidden="true" />New
              </button>
            </div>

            {savedComponents.length > 0 && (
              <div className="flex gap-1">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
                  <input
                    type="search"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Filter saved…"
                    aria-label="Filter saved components"
                    className="w-full rounded-md border border-zinc-200 bg-white py-1 pr-2 pl-7 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                {usedTypes.length > 1 && (
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    aria-label="Filter by base component type"
                    className="max-w-24 rounded-md border border-zinc-200 bg-white px-1.5 py-1 text-xs text-zinc-700 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="">All</option>
                    {usedTypes.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {tab === 'saved' ? (
        <div id="lib-panel-saved" role="tabpanel" aria-labelledby="lib-tab-saved" className="min-h-0 flex-1 overflow-y-auto p-2.5">
          {componentsLoading && (
            <p className="py-6 text-center text-xs text-zinc-500" aria-live="polite">Loading saved components…</p>
          )}
          {!componentsLoading && savedComponents.length === 0 && (
            <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-center">
              <Bookmark className="size-6 text-zinc-400" aria-hidden="true" />
              <div className="text-xs font-semibold text-zinc-800">No saved instances yet</div>
              <p className="text-[11px] leading-relaxed text-zinc-500">
                Pick a base component, edit its content, and click <b>Save</b> to reuse and push updates later.
              </p>
              <button
                type="button"
                onClick={() => setTab('templates')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#cc0633] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#a6192e]"
              >
                <Plus className="size-3.5" aria-hidden="true" />Create component
              </button>
            </div>
          )}

          {!componentsLoading && savedComponents.length > 0 && filtered.length === 0 && (
            <p className="py-6 text-center text-xs text-zinc-500">No matching components.</p>
          )}

          <div className="space-y-1.5" role="list" aria-label="Saved component instances">
            {filtered.map((item) => {
              const def = getComponent(item.baseComponent);
              const Icon = def?.icon;
              const isSelected = item.id === activeComponentId;
              const isLive = item.publishedVersion !== null;
              const hasUpdatePending = isLive && item.version > (item.publishedVersion ?? 0);

              return (
                <div
                  key={item.id}
                  role="listitem"
                  className={cx(
                    'group rounded-lg border transition',
                    isSelected
                      ? 'border-[#cc0633] bg-[#cc0633]/5'
                      : 'border-zinc-200/80 bg-white hover:border-zinc-300',
                  )}
                >
                  <div className="flex items-start gap-2 p-2">
                    <button
                      type="button"
                      onClick={() => { openComponent(item); onPick?.(); }}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left focus-visible:outline-2 focus-visible:outline-sky-600"
                    >
                      <span
                        className={cx(
                          'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md',
                          isSelected ? 'bg-[#cc0633] text-white' : 'bg-zinc-100 text-zinc-600',
                        )}
                      >
                        {Icon && <Icon className="size-3.5" aria-hidden="true" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-zinc-900">{item.name}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-zinc-500">
                          {def?.name || item.baseComponent} · v{item.version}
                        </span>
                        {item.location && (
                          <span className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] text-zinc-500">
                            <MapPin className="size-2.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{item.location}</span>
                          </span>
                        )}
                        <span className="mt-1 flex flex-wrap items-center gap-1">
                          {isLive && !hasUpdatePending && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              <Globe className="size-2.5" aria-hidden="true" />Live v{item.publishedVersion}
                            </span>
                          )}
                          {hasUpdatePending && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                              Update pending
                            </span>
                          )}
                          {!isLive && (
                            <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                              Draft
                            </span>
                          )}
                        </span>
                      </span>
                    </button>

                    <div className="flex shrink-0 flex-col gap-0.5 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
                      <button
                        type="button"
                        aria-label={`Duplicate ${item.name}`}
                        title="Duplicate as new instance"
                        onClick={() => void duplicateComponent(item)}
                        className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
                      >
                        <Copy className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${item.name}`}
                        title="Delete"
                        onClick={() => { if (confirm(`Delete "${item.name}"?`)) void deleteComponent(item.id); }}
                        className="rounded p-1 text-zinc-500 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div id="lib-panel-templates" role="tabpanel" aria-labelledby="lib-tab-templates" className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3">
          {CATS.map((cat) => {
            const list = components.filter((c) => c.category === cat);
            if (!list.length) return null;
            return (
              <section key={cat} aria-label={cat}>
                <div className="mb-1.5 px-1 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">{cat}</div>
                <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
                  {list.map((c) => {
                    const Icon = c.icon;
                    const on = !activeComponentId && c.id === current;
                    const count = savedComponents.filter((s) => s.baseComponent === c.id).length;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        title={c.description}
                        onClick={() => { startNewInstance(c.id); onPick?.(); }}
                        className={cx(
                          'group flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition focus-visible:outline-2 focus-visible:outline-sky-600',
                          on ? 'border-[#cc0633] bg-[#cc0633]/5' : 'border-transparent hover:border-zinc-200 hover:bg-white',
                        )}
                      >
                        <span
                          className={cx(
                            'flex size-8 shrink-0 items-center justify-center rounded-md transition',
                            on ? 'bg-[#cc0633] text-white' : 'bg-white text-zinc-600 shadow-sm ring-1 ring-zinc-200 group-hover:text-[#cc0633]',
                          )}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cx('block truncate text-sm', on ? 'font-semibold text-zinc-900' : 'text-zinc-700')}>
                            {c.name}
                          </span>
                          {count > 0 && (
                            <span className="block text-[10.5px] text-zinc-500">
                              {count} saved instance{count === 1 ? '' : 's'}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
