import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Bookmark, Trash2, FileJson, Copy, Globe, MapPin } from 'lucide-react';
import { useCloudStore } from '../cloudStore';
import { useStore } from '../store';
import { getComponent } from '../components/registry';
import type { CloudComponent } from '../firebase/types';
import { inputCls, Tip } from './ui';

export function SavedMenu() {
  const doc = useStore((s) => s.doc);
  const items = useCloudStore((s) => s.components);
  const openComponent = useCloudStore((s) => s.openComponent);
  const saveActive = useCloudStore((s) => s.saveActive);
  const duplicateComponent = useCloudStore((s) => s.duplicateComponent);
  const deleteComponent = useCloudStore((s) => s.deleteComponent);
  const setSaveDialogOpen = useCloudStore((s) => s.setSaveDialogOpen);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  const downloadJson = (it: CloudComponent) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ doc: it.doc, location: it.location, tags: it.tags }, null, 2)], { type: 'application/json' }));
    a.download = `${it.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
  };

  return (
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) setName(doc.name); }}>
      <Tip label="Saved components">
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="Saved components"
            className="inline-flex size-8 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <Bookmark className="size-4" aria-hidden="true" />
          </button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} collisionPadding={8} className="z-50 w-80 rounded-xl border border-zinc-200 bg-white p-3 shadow-xl">
          <form
            className="flex gap-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (name.trim()) await saveActive({ name: name.trim() });
            }}
          >
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Component name" className={inputCls} aria-label="Component name" />
            <button type="submit" className="rounded-md bg-zinc-900 px-3 text-xs font-semibold text-white hover:bg-zinc-800">Save</button>
          </form>
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-zinc-500">{items.length} saved instance{items.length === 1 ? '' : 's'}</span>
            <button
              type="button"
              onClick={() => { setOpen(false); setSaveDialogOpen(true); }}
              className="font-semibold text-[#cc0633] hover:underline"
            >
              Details &amp; history…
            </button>
          </div>
          <div className="mt-2 max-h-72 space-y-1 overflow-y-auto" role="list" aria-label="Saved components">
            {items.length === 0 && <p className="py-4 text-center text-xs text-zinc-500">Nothing saved yet</p>}
            {items.map((it) => {
              const def = getComponent(it.baseComponent);
              const Icon = def?.icon;
              return (
                <div key={it.id} role="listitem" className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-zinc-50">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    onClick={() => { openComponent(it); setOpen(false); }}
                  >
                    {Icon && <Icon className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate text-sm text-zinc-800">
                        <span className="truncate">{it.name}</span>
                        {it.publishedVersion !== null && <Globe className="size-3 shrink-0 text-emerald-600" aria-label="Published" />}
                      </span>
                      <span className="block truncate text-[11px] text-zinc-500">
                        {def?.name} · v{it.version} · {new Date(it.updatedAt).toLocaleDateString()}
                      </span>
                      {it.location && (
                        <span className="flex items-center gap-1 truncate text-[10.5px] text-zinc-500">
                          <MapPin className="size-2.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{it.location}</span>
                        </span>
                      )}
                    </span>
                  </button>
                  <button type="button" aria-label={`Duplicate ${it.name}`} title="Duplicate" onClick={() => void duplicateComponent(it)} className="rounded p-1 text-zinc-500 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-zinc-800"><Copy className="size-3.5" /></button>
                  <button type="button" aria-label={`Download ${it.name} JSON`} title="Download .json" onClick={() => downloadJson(it)} className="rounded p-1 text-zinc-500 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-zinc-800"><FileJson className="size-3.5" /></button>
                  <button type="button" aria-label={`Delete ${it.name}`} title="Delete" onClick={() => { if (confirm(`Delete "${it.name}"?`)) void deleteComponent(it.id); }} className="rounded p-1 text-zinc-500 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-red-600"><Trash2 className="size-3.5" /></button>
                </div>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
