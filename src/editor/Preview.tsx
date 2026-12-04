import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Monitor, PanelLeft, Tablet, Smartphone, Play, AlertCircle, Save, Code2 } from 'lucide-react';
import { useStore, VIEWPORTS, undo, redo } from '../store';
import { useCloudStore } from '../cloudStore';
import { renderDoc } from '../export/render';
import { getIn } from '../lib/path';
import { effectiveCommon } from '../lib/common';
import { newItemFor, walkFields } from '../lib/fieldPath';
import { partKey, partsInMarkup } from '../export/sizes';
import { getComponent } from '../components/registry';
import { previewDocument } from './preview/previewDoc';
import { renderSection, copyText, parsePayload, includeStatePref } from '../page/util';
import { newDoc } from '../store';
import { cx, fileToDataUrl, Help, IconButton, Switch, Tip } from './ui';

const ICONS: Record<string, typeof Monitor> = { full: Monitor, column: PanelLeft, tablet: Tablet, phone: Smartphone };
const BODY_PAD = 32; // preview body padding (16px each side)

/** Selection + what the in-preview toolbar needs to know about it. */
function selectMessage() {
  const st = useStore.getState();
  const path = st.selected;
  const def = getComponent(st.doc.component);
  const section = st.mode === 'page' ? st.active : undefined;
  if (!path || !def) return { type: 'select', path, section };
  const chain = walkFields(def.fields, st.doc.props, path);
  const step = chain.items[chain.items.length - 1];
  const label = [step?.title, chain.leaf && (!step || chain.leaf.label !== step.title) ? chain.leaf.label : null].filter(Boolean).join(' · ');
  const textual = chain.leaf && (chain.leaf.type === 'text' || chain.leaf.type === 'richtext');
  const part = textual ? partKey(path) : null;
  return {
    type: 'select', path, section,
    info: {
      label: label || path,
      size: part ? { part, pct: st.doc.props._sizes?.[part] ?? 100 } : null,
      item: step ? {
        key: step.listPath, index: step.index, noun: step.noun,
        canPrev: step.index > 0, canNext: step.index < step.count - 1,
        canAdd: step.count < step.max, canDel: step.count > step.min,
      } : null,
    },
  };
}

export function Preview({ page = false }: { page?: boolean }) {
  const doc = useStore((s) => s.doc);
  const pageData = useStore((s) => (page ? s.page : null));
  const active = useStore((s) => s.active);
  const selected = useStore((s) => s.selected);
  const ui = useStore((s) => s.ui);
  const setUi = useStore((s) => s.setUi);
  const iframe = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [avail, setAvail] = useState({ w: 800, h: 600 });

  const globals = useStore((s) => s.globals);
  const activeComponentId = useCloudStore((s) => s.activeComponentId);
  const dirty = useCloudStore((s) => s.dirty);
  const saving = useCloudStore((s) => s.saving);
  const setSaveDialogOpen = useCloudStore((s) => s.setSaveDialogOpen);
  const result = useMemo(() => (page ? { html: '' } : renderDoc(doc, { preview: true, globals })), [doc, globals, page]);
  const sections = useMemo(() => (pageData?.sections ?? []).map((d) => {
    const r = renderSection(d, globals, true);
    const html = r.error ? `<div style="padding:16px;border:1px solid #fca5a5;background:#fef2f2;color:#b91c1c;font:14px system-ui,sans-serif;">${r.error.replace(/</g, '&lt;')}</div>` : r.html;
    return { id: d.instanceId, label: d.name || getComponent(d.component)?.name || d.component, html };
  }), [pageData, globals]);
  const activeHtml = page ? sections.find((x) => x.id === active)?.html ?? '' : result.html;
  const srcDoc = useMemo(() => previewDocument(ui.liveCss, page), [ui.liveCss, page]);

  // Which text parts exist, for the Sizes section.
  useEffect(() => {
    const parts = partsInMarkup(activeHtml);
    const cur = useStore.getState().ui.parts;
    if (parts.map((p) => p.key).join('|') !== cur.map((p) => p.key).join('|')) setUi({ parts });
  }, [activeHtml, setUi]);

  // Replay entrance animation when asked, or when animation settings change.
  const c = effectiveCommon(getComponent(doc.component), doc.common, globals);
  const animKey = page ? `${ui.replayNonce}` : `${c.entrance}|${c.duration}|${c.delay}|${c.stagger}|${c.easing}|${doc.component}|${ui.replayNonce}`;
  const lastAnim = useRef('');

  const post = (m: any) => iframe.current?.contentWindow?.postMessage({ __sfub: 1, ...m }, '*');

  useEffect(() => { setReady(false); }, [srcDoc]);

  useEffect(() => {
    if (!ready) return;
    const replay = lastAnim.current !== animKey;
    lastAnim.current = animKey;
    if (page) post({ type: 'sections', list: sections, replay });
    else post({ type: 'render', html: result.html, replay });
    post(selectMessage());
  }, [result.html, sections, ready, animKey]);

  useEffect(() => { if (ready) post(selectMessage()); }, [selected, active, ready]);
  // Bring a newly added / picked section into view.
  useEffect(() => { if (ready && page && active) post({ type: 'reveal', section: active }); }, [active, ready, page]);

  // Messages from the iframe bridge
  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      if (e.source !== iframe.current?.contentWindow) return;
      const m = e.data;
      if (!m?.__sfub) return;
      let st = useStore.getState();
      // Page mode: a message from another section first makes that section active.
      if (st.mode === 'page' && m.section && m.type !== 'sectionAction') {
        if (m.type === 'select') {
          st.activate(m.section, m.path);
          if (m.path) st.setUi({ tab: 'content' });
          return;
        }
        if (m.section !== st.active) st.activate(m.section);
        st = useStore.getState();
      }
      switch (m.type) {
        case 'ready': setReady(true); break;
        case 'select': st.select(m.path); if (m.path) st.setUi({ tab: 'content' }); break;
        case 'sectionAction': {
          const list = st.page?.sections ?? [];
          const i = list.findIndex((x) => x.instanceId === m.section);
          if (i < 0) break;
          if (m.action === 'up') st.moveSection(i, i - 1);
          else if (m.action === 'down') st.moveSection(i, i + 1);
          else if (m.action === 'dup') st.duplicateSection(m.section);
          else if (m.action === 'del') st.removeSection(m.section);
          else if (m.action === 'copy') await copyText(renderSection(list[i], st.globals, false, includeStatePref()).html);
          else if (m.action === 'switch') {
            st.activate(m.section);
            st.setUi({ pageTab: 'switch', panel: window.innerWidth < 1024 ? 'library' : st.ui.panel });
          }
          break;
        }
        case 'addAt': st.setUi({ pageTab: 'add', addAt: m.at, panel: window.innerWidth < 1024 ? 'library' : st.ui.panel }); break;
        case 'insertSection': {
          const p = parsePayload(m.payload);
          if (p && getComponent(p.component)) st.addSection(newDoc(p.component, p.preset), m.at);
          break;
        }
        case 'moveSection': {
          const from = (st.page?.sections ?? []).findIndex((x) => x.instanceId === m.id);
          if (from >= 0) st.moveSection(from, m.to > from ? m.to - 1 : m.to);
          break;
        }
        case 'focusField': st.select(m.path, true); st.setUi({ tab: 'content', panel: window.innerWidth < 1024 ? 'inspector' : st.ui.panel }); break;
        case 'text': if (m.path) st.setValue(`props.${m.path}`, m.value); break;
        case 'move': st.moveItem(`props.${m.key}`, m.from, m.to); break;
        case 'dropImage': {
          if (!m.path || !(m.file instanceof Blob)) break;
          const src = await fileToDataUrl(m.file as File);
          const cur = getIn(st.doc, `props.${m.path}`) ?? {};
          const name = (m.file as File).name?.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') ?? '';
          st.setValue(`props.${m.path}`, { ...cur, src, alt: cur.alt && !/^Describe/.test(cur.alt) ? cur.alt : name });
          st.select(m.path);
          break;
        }
        case 'size': {
          const cur = st.doc.props._sizes?.[m.part] ?? 100;
          st.setSize(m.part, cur + m.delta);
          break;
        }
        case 'itemAction': {
          const lp = `props.${m.key}`;
          const d = getComponent(st.doc.component);
          const step = d && walkFields(d.fields, st.doc.props, `${m.key}.${m.index}`).items.pop();
          if (!step) break;
          if (m.action === 'prev' && m.index > 0) st.moveItem(lp, m.index, m.index - 1);
          else if (m.action === 'next' && m.index < step.count - 1) st.moveItem(lp, m.index, m.index + 1);
          else if (m.action === 'dup' && step.count < step.max) st.duplicateItem(lp, m.index);
          else if (m.action === 'add' && step.count < step.max) { const it = newItemFor(step); if (it) st.addItem(lp, it, m.index + 1); }
          else if (m.action === 'del' && step.count > step.min) {
            st.removeItem(lp, m.index);
            if (step.count > 1) st.select(`${m.key}.${Math.max(0, m.index - 1)}`);
          }
          break;
        }
        case 'key': if (m.key === 'y' || (m.key === 'z' && m.shift)) redo(); else if (m.key === 'z') undo(); break;
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAvail({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const preset = VIEWPORTS.find((v) => v.id === ui.viewport);
  const contentW = preset ? preset.width : ui.customWidth;
  const frameW = contentW + BODY_PAD;
  const scale = Math.min(1, (avail.w - 24) / frameW);
  const frameH = Math.max(200, (avail.h - 8) / scale);

  useEffect(() => { if (ready) post({ type: 'zoom', zoom: scale }); }, [scale, ready]);

  // Drag the frame edge to resize
  const startDrag = (e: React.PointerEvent, dir: 1 | -1) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = contentW;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const shield = document.createElement('div');
    shield.style.cssText = 'position:fixed;inset:0;z-index:9999;cursor:ew-resize';
    document.body.appendChild(shield);
    const move = (ev: PointerEvent) => {
      const w = Math.round(Math.max(300, Math.min(1820, w0 + (dir * (ev.clientX - x0) * 2) / scale)));
      setUi({ viewport: 'custom', customWidth: w });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); shield.remove(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-100">
      <div data-tour="preview-controls" className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-zinc-200 bg-white px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <div className="flex items-center gap-0.5">
            {VIEWPORTS.map((v) => {
              const I = ICONS[v.id];
              return (
                <IconButton key={v.id} label={`${v.label} · ${v.width}px`} active={ui.viewport === v.id} onClick={() => setUi({ viewport: v.id })}>
                  <I className="size-4" aria-hidden="true" />
                </IconButton>
              );
            })}
          </div>
          <div className="flex items-center gap-1 text-xs text-zinc-500 tabular-nums">
            <input aria-label="Preview width" type="number" min={300} max={1820} value={contentW}
              onChange={(e) => setUi({ viewport: 'custom', customWidth: Math.max(300, Math.min(1820, Number(e.target.value) || 300)) })}
              className="w-14 rounded border border-transparent bg-transparent px-1 py-0.5 text-right hover:border-zinc-200 focus:border-sky-500 focus:outline-none" />
            px{scale < 0.999 && <span className="ml-1 rounded bg-zinc-100 px-1 text-[10px]">{Math.round(scale * 100)}%</span>}
            <Help side="bottom">Width of the space the component sits in. Drag the frame&apos;s edges to try any width.</Help>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Tip label="Replay animations">
            <button type="button" onClick={() => useStore.getState().replay()} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100">
              <Play className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Replay</span>
            </button>
          </Tip>
          <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
            <Switch checked={ui.liveCss} onChange={(v) => setUi({ liveCss: v })} />
            <span className="hidden xl:inline">Live SFU CSS</span><span className="xl:hidden">SFU CSS</span>
            <Help side="bottom">On: loads sfu.ca&apos;s real stylesheet (needs internet). Off: a built-in copy of the rules that affect pasted HTML.</Help>
          </label>

          <span className="hidden h-4 w-px bg-zinc-200 sm:block" aria-hidden="true" />

          <div data-tour="preview-actions" className="flex items-center gap-1.5">
            {!page && (
              <button
                type="button"
                onClick={() => setSaveDialogOpen(true)}
                disabled={saving}
                aria-label={activeComponentId ? (dirty ? 'Save updates (unsaved changes)' : 'Saved component details') : 'Save component instance'}
                className={cx(
                  'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600',
                  dirty
                    ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
                )}
              >
                <Save className="size-3.5" aria-hidden="true" />
                <span>{saving ? 'Saving…' : activeComponentId ? (dirty ? 'Save*' : 'Saved') : 'Save'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setUi(page ? { pageExportOpen: true } : { exportOpen: true })}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-[#cc0633] px-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a6192e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              <Code2 className="size-3.5" aria-hidden="true" />
              <span>{page ? 'Export' : 'Export / Push'}</span>
            </button>
          </div>
        </div>
      </div>

      <div ref={box} data-tour="preview-canvas" className="relative min-h-0 flex-1 overflow-hidden">
        {result.error && (
          <div className="absolute inset-x-4 top-4 z-10 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700 shadow">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />{result.error}
          </div>
        )}
        <div className="absolute top-1 left-1/2 -translate-x-1/2" style={{ width: frameW * scale, height: frameH * scale }}>
          <div className="relative origin-top-left" style={{ width: frameW, height: frameH, transform: `scale(${scale})` }}>
            <iframe ref={iframe} title="Component preview" srcDoc={srcDoc}
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
              className={cx('size-full rounded-md bg-white shadow-[0_1px_3px_rgba(0,0,0,.08),0_8px_30px_rgba(0,0,0,.06)] transition-opacity', ready ? 'opacity-100' : 'opacity-0')} />
            {(['left', 'right'] as const).map((side) => (
              <div key={side} role="separator" aria-label="Resize preview" onPointerDown={(e) => startDrag(e, side === 'right' ? 1 : -1)}
                className={cx('group absolute top-0 flex h-full w-4 cursor-ew-resize items-center justify-center', side === 'right' ? '-right-4' : '-left-4')}
                style={{ transform: `scale(${1 / scale}, 1)` }}>
                <span className="h-12 w-1 rounded-full bg-zinc-300 transition group-hover:h-20 group-hover:bg-sky-500" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
