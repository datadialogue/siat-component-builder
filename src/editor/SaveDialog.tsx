import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X, Save, CopyPlus, History, RotateCcw, Globe, MapPin, Tag } from 'lucide-react';
import { useCloudStore } from '../cloudStore';
import { useStore } from '../store';
import { getComponent } from '../components/registry';
import { cx, inputCls } from './ui';

export function SaveDialog() {
  const open = useCloudStore((s) => s.saveDialogOpen);
  const setOpen = useCloudStore((s) => s.setSaveDialogOpen);
  const user = useCloudStore((s) => s.user);
  const workspace = useCloudStore((s) => s.workspace);
  const components = useCloudStore((s) => s.components);
  const activeComponentId = useCloudStore((s) => s.activeComponentId);
  const activeLocation = useCloudStore((s) => s.activeLocation);
  const activeTags = useCloudStore((s) => s.activeTags);
  const saving = useCloudStore((s) => s.saving);
  const revisions = useCloudStore((s) => s.revisions);
  const revisionsLoading = useCloudStore((s) => s.revisionsLoading);
  const saveActive = useCloudStore((s) => s.saveActive);
  const loadRevisions = useCloudStore((s) => s.loadRevisions);
  const restoreRevision = useCloudStore((s) => s.restoreRevision);

  const doc = useStore((s) => s.doc);
  const def = getComponent(doc.component);
  const existing = activeComponentId ? components.find((c) => c.id === activeComponentId) ?? null : null;

  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(doc.name || def?.name || '');
    setLocation(activeLocation);
    setTagsText(activeTags.join(', '));
    setNote('');
    if (activeComponentId) void loadRevisions(activeComponentId);
  }, [open, doc.name, def?.name, activeLocation, activeTags, activeComponentId, loadRevisions]);

  const parseTags = () =>
    tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

  const handleSave = async (asNew: boolean) => {
    const saved = await saveActive({
      name: name.trim() || def?.name || doc.component,
      location: location.trim(),
      tags: parseTags(),
      note: note.trim(),
      asNew,
    });
    if (saved) setOpen(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-zinc-950/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed inset-2 z-50 flex flex-col overflow-hidden rounded-xl bg-white shadow-2xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[88vh] sm:w-[min(560px,94vw)] sm:-translate-x-1/2 sm:-translate-y-1/2">
          <div className="flex items-center gap-2 border-b border-zinc-200 px-5 py-3.5">
            <Save className="size-4 text-[#cc0633]" aria-hidden="true" />
            <Dialog.Title className="text-base font-semibold text-zinc-900">
              {existing ? 'Update saved component' : 'Save component instance'}
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Name and save this component instance so you can reopen, update, and push changes later.
            </Dialog.Description>
            <Dialog.Close className="ml-auto rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-600" aria-label="Close">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
              <span className="font-semibold text-zinc-800">{def?.name}</span>
              <span aria-hidden="true">·</span>
              <span>
                {user
                  ? workspace.kind === 'personal'
                    ? 'Saving to Personal cloud'
                    : `Saving to ${workspace.teamName}`
                  : 'Saving locally in this browser'}
              </span>
              {existing && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-zinc-800">Currently v{existing.version}</span>
                </>
              )}
            </div>

            <form
              className="space-y-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSave(false);
              }}
            >
              <div>
                <label htmlFor="save-comp-name" className="mb-1 block text-xs font-medium text-zinc-700">
                  Instance name
                </label>
                <input
                  id="save-comp-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Homepage Hero, Fall 2026 Showcase, Grad FAQ"
                  className={inputCls}
                  required
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Create as many saved instances of the same base component as you need for different pages.
                </p>
              </div>

              <div>
                <label htmlFor="save-comp-loc" className="mb-1 flex items-center gap-1 text-xs font-medium text-zinc-700">
                  <MapPin className="size-3.5 text-zinc-500" aria-hidden="true" />
                  Where it&apos;s used <span className="font-normal text-zinc-500">(optional)</span>
                </label>
                <input
                  id="save-comp-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. /siat/undergraduate or Homepage hero band"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="save-comp-tags" className="mb-1 flex items-center gap-1 text-xs font-medium text-zinc-700">
                  <Tag className="size-3.5 text-zinc-500" aria-hidden="true" />
                  Tags <span className="font-normal text-zinc-500">(comma-separated, optional)</span>
                </label>
                <input
                  id="save-comp-tags"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="homepage, fall-2026, admissions"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="save-comp-note" className="mb-1 block text-xs font-medium text-zinc-700">
                  Version note <span className="font-normal text-zinc-500">(optional)</span>
                </label>
                <input
                  id="save-comp-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Updated Fall 2026 application deadline"
                  className={inputCls}
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving || !name.trim()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#cc0633] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#a6192e] disabled:opacity-50"
                >
                  <Save className="size-3.5" aria-hidden="true" />
                  {saving ? 'Saving…' : existing ? `Update v${existing.version + 1}` : 'Save component'}
                </button>
                {existing && (
                  <button
                    type="button"
                    disabled={saving || !name.trim()}
                    onClick={() => void handleSave(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 py-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                  >
                    <CopyPlus className="size-3.5" aria-hidden="true" />
                    Save as new copy
                  </button>
                )}
              </div>
            </form>

            {existing && (
              <section aria-labelledby="rev-history-heading" className="border-t border-zinc-200 pt-4">
                <div className="mb-2 flex items-center gap-1.5">
                  <History className="size-3.5 text-zinc-500" aria-hidden="true" />
                  <h3 id="rev-history-heading" className="text-xs font-semibold tracking-wide text-zinc-600 uppercase">
                    Version history
                  </h3>
                </div>
                {revisionsLoading && <p className="py-3 text-xs text-zinc-500">Loading history…</p>}
                {!revisionsLoading && revisions.length === 0 && (
                  <p className="py-2 text-xs text-zinc-500">No saved revisions yet.</p>
                )}
                <div className="max-h-48 space-y-1.5 overflow-y-auto">
                  {revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="flex items-center gap-2 rounded-lg border border-zinc-100 bg-zinc-50/70 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-zinc-900">v{rev.version}</span>
                          {rev.published && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              <Globe className="size-2.5" aria-hidden="true" />Pushed
                            </span>
                          )}
                          <span className="truncate text-zinc-600">{rev.note}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-zinc-500">
                          {rev.createdByName} · {new Date(rev.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => { restoreRevision(rev); setOpen(false); }}
                        className={cx(
                          'inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100',
                        )}
                      >
                        <RotateCcw className="size-3" aria-hidden="true" />Restore
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
