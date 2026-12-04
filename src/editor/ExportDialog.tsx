import { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  X,
  Copy,
  Check,
  Download,
  ExternalLink,
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCircle2,
  CloudUpload,
  Code2,
  Globe,
  LogIn,
} from 'lucide-react';
import { useStore } from '../store';
import { useCloudStore } from '../cloudStore';
import { renderDoc } from '../export/render';
import { buildLiveEmbedSnippet } from '../export/liveEmbed';
import { lintForAEM, SFU_RECOMMENDED_CHARS, LARGE_CHARS, type LintIssue } from '../export/lint';
import { SFU_CSS_URL } from './preview/previewDoc';
import { cx, Help, Switch, useCopy } from './ui';

const LS_STATE = 'sfub:includeState';

export function ExportDialog() {
  const open = useStore((s) => s.ui.exportOpen);
  const setUi = useStore((s) => s.setUi);
  const doc = useStore((s) => s.doc);
  const globals = useStore((s) => s.globals);

  const firebaseConfigured = useCloudStore((s) => s.firebaseConfigured);
  const projectId = useCloudStore((s) => s.projectId);
  const user = useCloudStore((s) => s.user);
  const components = useCloudStore((s) => s.components);
  const activeComponentId = useCloudStore((s) => s.activeComponentId);
  const dirty = useCloudStore((s) => s.dirty);
  const publishing = useCloudStore((s) => s.publishing);
  const publishActive = useCloudStore((s) => s.publishActive);
  const signIn = useCloudStore((s) => s.signIn);

  const activeItem = activeComponentId ? components.find((c) => c.id === activeComponentId) ?? null : null;

  const [mode, setMode] = useState<'aem' | 'live'>('aem');
  const [includeState, setIncludeState] = useState(() => {
    try { return localStorage.getItem(LS_STATE) !== '0'; } catch { return true; }
  });
  const [includeFallback, setIncludeFallback] = useState(true);
  const [pushNote, setPushNote] = useState('');
  const [copied, copy] = useCopy();

  const html = useMemo(() => (open ? renderDoc(doc, { preview: false, includeState, globals }).html : ''), [open, doc, includeState, globals]);
  const liveSnippet = useMemo(() => {
    if (!open || !activeItem || !projectId || activeItem.publishedVersion === null) return '';
    return buildLiveEmbedSnippet({
      componentId: activeItem.id,
      projectId,
      version: activeItem.publishedVersion,
      name: activeItem.name,
      fallbackHtml: html,
      includeFallback,
    });
  }, [open, activeItem, projectId, html, includeFallback]);

  const activeCode = mode === 'live' && liveSnippet ? liveSnippet : html;
  const issues = useMemo(() => (html ? lintForAEM(html) : []), [html]);
  const aemIssues = issues.filter((i) => i.category !== 'a11y');
  const a11yIssues = issues.filter((i) => i.category === 'a11y');
  const len = activeCode.length;
  const errors = issues.filter((i) => i.level === 'error').length;

  const toggleState = (v: boolean) => {
    setIncludeState(v);
    try { localStorage.setItem(LS_STATE, v ? '1' : '0'); } catch { /* ignore */ }
  };

  const fileName = `${(doc.name || doc.component).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.html`;
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([activeCode], { type: 'text/html' }));
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const testPage = () => {
    const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test · ${doc.name}</title><link rel="stylesheet" href="${SFU_CSS_URL}"><style>body{padding:24px}.page-content__main{max-width:980px;margin:0 auto}</style></head><body><section class="main"><div class="main__content"><div class="main__content--content"><div class="page-content"><div class="page-content__main"><div class="html section">\n${activeCode}\n</div></div></div></div></div></section></body></html>`;
    window.open(URL.createObjectURL(new Blob([page], { type: 'text/html' })), '_blank');
  };

  const handlePush = async () => {
    const pushed = await publishActive(pushNote.trim() || undefined);
    if (pushed) {
      setPushNote('');
      setMode('live');
    }
  };

  const pct = Math.min(100, (len / LARGE_CHARS) * 100);
  const meterColor = len <= SFU_RECOMMENDED_CHARS ? 'bg-emerald-500' : len <= 20000 ? 'bg-amber-500' : 'bg-red-500';
  const isPublished = activeItem?.publishedVersion !== null && activeItem?.publishedVersion !== undefined;
  const needsRepush = !isPublished || dirty || (activeItem && activeItem.version > (activeItem.publishedVersion ?? 0));

  return (
    <Dialog.Root open={open} onOpenChange={(o) => setUi({ exportOpen: o })}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-zinc-950/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed inset-2 z-50 flex flex-col overflow-hidden rounded-xl bg-white shadow-2xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:h-[min(780px,92vh)] sm:w-[min(1020px,94vw)] sm:-translate-x-1/2 sm:-translate-y-1/2">
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-5 py-3">
            <Dialog.Title className="text-base font-semibold text-zinc-900">Export &amp; Push for AEM</Dialog.Title>
            <div role="tablist" aria-label="Export mode" className="ml-2 flex rounded-lg bg-zinc-100 p-0.5">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'aem'}
                onClick={() => setMode('aem')}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition',
                  mode === 'aem' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900',
                )}
              >
                <Code2 className="size-3.5" aria-hidden="true" />
                AEM HTML
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'live'}
                onClick={() => setMode('live')}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition',
                  mode === 'live' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900',
                )}
              >
                <Globe className="size-3.5" aria-hidden="true" />
                Live Embed
                {isPublished && (
                  <span className={cx('size-1.5 rounded-full', needsRepush ? 'bg-amber-500' : 'bg-emerald-500')} aria-hidden="true" />
                )}
              </button>
            </div>
            <Help side="bottom">
              <ol className="list-decimal space-y-1 pl-4">
                <li><b>AEM HTML</b>: self-contained inline snippet you paste directly into an AEM HTML component.</li>
                <li><b>Live Embed</b>: paste once into AEM, then click <b>Push update</b> here whenever content changes—Firebase serves the updated HTML automatically.</li>
              </ol>
            </Help>
            <Dialog.Description className="sr-only">
              Copy self-contained HTML or push a live-updating embed snippet to Firebase for SFU AEM.
            </Dialog.Description>
            <Dialog.Close className="ml-auto rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-600" aria-label="Close">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <div className="flex w-full shrink-0 flex-col gap-4 overflow-y-auto border-b border-zinc-200 p-5 md:w-80 md:border-r md:border-b-0">
              {mode === 'live' && (
                <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900">Firebase Live Push</span>
                    {isPublished ? (
                      <span
                        className={cx(
                          'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                          needsRepush ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800',
                        )}
                      >
                        {needsRepush ? `Live v${activeItem!.publishedVersion} (edits pending)` : `Live v${activeItem!.publishedVersion}`}
                      </span>
                    ) : (
                      <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">Not pushed yet</span>
                    )}
                  </div>

                  {!firebaseConfigured ? (
                    <p className="text-xs leading-relaxed text-zinc-600">
                      Run <code className="rounded bg-zinc-200 px-1 py-0.5 text-zinc-800">npm run firebase:setup</code> to connect your Google Cloud / Firebase project and enable live pushing.
                    </p>
                  ) : !user ? (
                    <div className="space-y-2">
                      <p className="text-xs text-zinc-600">Sign in with Google to save &amp; push live updates to Firebase.</p>
                      <button
                        type="button"
                        onClick={() => void signIn()}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                      >
                        <LogIn className="size-3.5" aria-hidden="true" />Sign in with Google
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={pushNote}
                        onChange={(e) => setPushNote(e.target.value)}
                        placeholder="Optional push note (e.g. Updated dates)"
                        aria-label="Push update note"
                        className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={publishing}
                        onClick={() => void handlePush()}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#cc0633] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#a6192e] disabled:opacity-50"
                      >
                        <CloudUpload className="size-4" aria-hidden="true" />
                        {publishing ? 'Pushing…' : isPublished ? 'Push new content' : 'Save & push live'}
                      </button>
                      <label className="flex items-center justify-between gap-2 pt-1 text-xs font-medium text-zinc-600">
                        <span className="flex items-center gap-1">
                          Include static fallback
                          <Help>Embeds the latest rendered HTML inside the loader so the component still displays even if AEM or a visitor blocks external requests. Turn off for a ~1 KB loader.</Help>
                        </span>
                        <Switch checked={includeFallback} onChange={setIncludeFallback} />
                      </label>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-baseline justify-between text-xs">
                  <span className="font-medium text-zinc-600">Snippet size</span>
                  <span className="text-zinc-900 tabular-nums">{len.toLocaleString()} chars</span>
                </div>
                <div className="relative h-1.5 overflow-hidden rounded-full bg-zinc-100">
                  <div className={cx('h-full rounded-full transition-all', meterColor)} style={{ width: `${pct}%` }} />
                  <div className="absolute top-0 h-full w-px bg-zinc-400" style={{ left: `${(SFU_RECOMMENDED_CHARS / LARGE_CHARS) * 100}%` }} title="SFU recommended 4,000" />
                </div>
              </div>

              {mode === 'aem' && (
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-600">
                  <span className="flex items-center gap-1">
                    Include edit data
                    <Help>Adds a hidden comment so you can paste this snippet back into the builder (Import) and keep editing. Turn off for the smallest output.</Help>
                  </span>
                  <Switch checked={includeState} onChange={toggleState} />
                </label>
              )}

              <div className="space-y-2">
                <div className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">AEM checks</div>
                {aemIssues.length === 0 && <IssueRow issue={{ level: 'info', code: 'ok-aem', message: 'AEM checks passed.' }} ok />}
                {aemIssues.map((i) => <IssueRow key={i.code} issue={i} />)}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Accessibility (WCAG / ARIA)</div>
                {a11yIssues.length === 0 && <IssueRow issue={{ level: 'info', code: 'ok-a11y', message: 'Accessibility checks passed.' }} ok />}
                {a11yIssues.map((i) => <IssueRow key={i.code} issue={i} />)}
              </div>

              <div className="mt-auto flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  disabled={mode === 'live' && !liveSnippet}
                  onClick={() => copy(activeCode)}
                  className={cx(
                    'flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-45',
                    copied ? 'bg-emerald-600' : 'bg-[#cc0633] hover:bg-[#a6192e]',
                  )}
                >
                  {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                  {copied ? 'Copied' : mode === 'live' ? 'Copy Live Embed' : errors ? 'Copy anyway' : 'Copy HTML'}
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={mode === 'live' && !liveSnippet}
                    onClick={download}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45"
                  >
                    <Download className="size-3.5" aria-hidden="true" />.html
                  </button>
                  <button
                    type="button"
                    disabled={mode === 'live' && !liveSnippet}
                    onClick={testPage}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />Test page
                  </button>
                </div>
              </div>
            </div>

            <pre className="min-h-0 flex-1 overflow-auto bg-zinc-950 p-4 font-mono text-[11.5px] leading-relaxed break-all whitespace-pre-wrap text-zinc-300 select-all">
              {mode === 'live' && !liveSnippet
                ? '// Click "Save & push live" on the left to generate your Live Embed snippet.\n// Once pasted into AEM, future pushes update the page automatically.'
                : activeCode}
            </pre>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function IssueRow({ issue, ok }: { issue: LintIssue; ok?: boolean }) {
  const I = ok ? CheckCircle2 : issue.level === 'error' ? AlertCircle : issue.level === 'warn' ? AlertTriangle : Info;
  return (
    <div
      className={cx(
        'flex gap-2 rounded-md px-2.5 py-2 text-xs leading-snug',
        ok ? 'bg-emerald-50 text-emerald-900' : issue.level === 'error' ? 'bg-red-50 text-red-900' : issue.level === 'warn' ? 'bg-amber-50 text-amber-950' : 'bg-zinc-100 text-zinc-700',
      )}
    >
      <I className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>
        {issue.wcag && <strong className="mr-1 font-mono text-[10px]">{issue.wcag}</strong>}
        {issue.message}
      </span>
    </div>
  );
}
