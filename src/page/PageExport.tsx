import { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X, Copy, Check, ExternalLink, AlertCircle } from 'lucide-react';
import { useStore } from '../store';
import { getComponent } from '../components/registry';
import { lintForAEM } from '../export/lint';
import { SFU_CSS_URL } from '../editor/preview/previewDoc';
import { cx, Help, Switch } from '../editor/ui';
import { copyText, includeStatePref, renderSection } from './util';

/** Every section of the page as its own snippet, in order. */
export function PageExport() {
  const open = useStore((s) => s.ui.pageExportOpen);
  const setUi = useStore((s) => s.setUi);
  const page = useStore((s) => s.page);
  const globals = useStore((s) => s.globals);
  const [state, setState] = useState(includeStatePref);
  const [copied, setCopied] = useState<number | null>(null);

  const rows = useMemo(() => (open && page ? page.sections.map((d) => {
    const { html, error } = renderSection(d, globals, false, state);
    const errors = error ? 1 : lintForAEM(html).filter((i) => i.level === 'error').length;
    return { d, html, errors, def: getComponent(d.component) };
  }) : []), [open, page, globals, state]);

  const toggle = (v: boolean) => { setState(v); try { localStorage.setItem('sfub:includeState', v ? '1' : '0'); } catch { /* ignore */ } };
  const copy = async (i: number) => { await copyText(rows[i].html); setCopied(i); setTimeout(() => setCopied((c) => (c === i ? null : c)), 1400); };
  const testPage = () => {
    const body = rows.map((r) => r.html).join('\n');
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${page?.name ?? 'Page'}</title><link rel="stylesheet" href="${SFU_CSS_URL}"><style>body{padding:24px}.page-content__main{max-width:1200px;margin:0 auto}</style></head><body><section class="main"><div class="main__content"><div class="main__content--content"><div class="page-content"><div class="page-content__main">${rows.map((r) => `<div class="html section">${r.html}</div>`).join('\n') || body}</div></div></div></div></section></body></html>`;
    window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => setUi({ pageExportOpen: o })}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-zinc-950/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed inset-2 z-50 flex flex-col overflow-hidden rounded-xl bg-white shadow-2xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[86vh] sm:w-[min(560px,94vw)] sm:-translate-x-1/2 sm:-translate-y-1/2">
          <div className="flex items-center gap-2 border-b border-zinc-200 px-5 py-3">
            <Dialog.Title className="text-base font-semibold text-zinc-900">Export page</Dialog.Title>
            <Help side="bottom">Each section is one AEM HTML component. In AEM, add an HTML component for each, in this order, and paste its HTML.</Help>
            <Dialog.Description className="sr-only">Copy each section's HTML.</Dialog.Description>
            <Dialog.Close className="ml-auto rounded-md p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Close"><X className="size-4" /></Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {!rows.length && <p className="p-6 text-center text-sm text-zinc-500">This page has no sections yet.</p>}
            <div className="space-y-1.5">
              {rows.map((r, i) => {
                const Icon = r.def?.icon;
                return (
                  <div key={r.d.instanceId} className="flex items-center gap-2.5 rounded-lg border border-zinc-200 px-3 py-2">
                    <span className="w-5 text-right text-xs font-semibold text-zinc-400 tabular-nums">{i + 1}</span>
                    {Icon && <span className="flex size-7 items-center justify-center rounded-md bg-zinc-100 text-zinc-600"><Icon className="size-3.5" /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-zinc-800">{r.d.name}</span>
                      <span className="block truncate text-[11px] text-zinc-400">{r.def?.name} · {(r.html.length / 1000).toFixed(1)}k chars</span>
                    </span>
                    {r.errors > 0 && <span title="Has AEM problems: open it in Build → Export for details" className="flex items-center gap-1 text-xs text-red-600"><AlertCircle className="size-3.5" />{r.errors}</span>}
                    <button type="button" onClick={() => copy(i)}
                      className={cx('flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition', copied === i ? 'bg-emerald-600 text-white' : 'bg-zinc-900 text-white hover:bg-zinc-700')}>
                      {copied === i ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied === i ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-3 border-t border-zinc-200 px-5 py-3">
            <label className="flex items-center gap-2 text-xs font-medium text-zinc-600">
              <Switch checked={state} onChange={toggle} />Include edit data
              <Help>Lets you re-open a pasted section later (Open, folder icon).</Help>
            </label>
            <button type="button" onClick={testPage} disabled={!rows.length}
              className="ml-auto flex items-center gap-1.5 rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40">
              <ExternalLink className="size-3.5" />Test page
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
