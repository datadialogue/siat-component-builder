// Runs INSIDE the preview iframe (builder only, never exported).
// Renders snippets, reports clicks/edits/drags to the editor via postMessage.
(function () {
  const mount = document.getElementById('sfub-mount');
  const post = (m) => parent.postMessage({ __sfub: 1, ...m }, '*');
  window.SFUB = window.SFUB || {};
  const css = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v);

  // ---- page mode: many sections, one of them active ----
  const PAGE = !!window.SFUB_PAGE;
  let activeSec = null;
  const secEl = (id) => (id ? mount.querySelector(`[data-sfub-section="${css(id)}"]`) : null);
  const sections = () => Array.from(mount.children).filter((el) => el.hasAttribute('data-sfub-section'));
  const secOf = (el) => { const c = el && el.closest && el.closest('[data-sfub-section]'); return c ? c.getAttribute('data-sfub-section') : null; };
  /** Where paths are looked up: the active section on a page, else the whole mount. */
  const scope = () => (PAGE ? secEl(activeSec) || mount : mount);
  /** post() tagged with the section an element belongs to (default: the active one). */
  const send = (m, el) => post(PAGE ? { ...m, section: (el && secOf(el)) || activeSec } : m);
  let editing = null;
  let pending = null;
  let selected = null;
  let selInfo = null;
  let firstRender = true;

  function fill(el, html) {
    el.innerHTML = html;
    el.querySelectorAll('script').forEach((old) => {
      const s = document.createElement('script');
      s.textContent = old.textContent;
      old.replaceWith(s);
    });
    el.querySelectorAll('[data-sfub-item]').forEach((x) => { x.draggable = true; });
  }

  function render(html, replay) {
    if (editing) { pending = { html, replay }; return; }
    const y = window.scrollY;
    window.SFUB.skipAnim = !(replay || firstRender);
    firstRender = false;
    fill(mount, html);
    window.scrollTo(0, y);
    after();
  }

  /** Page mode: keep one container per section; only re-render the ones that changed. */
  function renderSections(list, replay) {
    if (editing) { pending = { list, replay }; return; }
    const y = window.scrollY;
    window.SFUB.skipAnim = !(replay || firstRender);
    firstRender = false;
    const old = new Map(sections().map((el) => [el.getAttribute('data-sfub-section'), el]));
    list.forEach((sec, i) => {
      let el = old.get(sec.id);
      if (!el) { el = document.createElement('div'); el.setAttribute('data-sfub-section', sec.id); }
      old.delete(sec.id);
      const at = mount.children[i];
      if (at !== el) mount.insertBefore(el, at || null);
      if (el._html !== sec.html || replay) { el._html = sec.html; fill(el, sec.html); }
      el._label = sec.label;
    });
    old.forEach((el) => el.remove());
    endz.firstChild.textContent = list.length ? '+  Add section' : '+  Add your first section';
    endz.style.padding = list.length ? '14px' : '64px 14px';
    window.scrollTo(0, y);
    after();
  }

  function after() {
    mark();
    focusItem();
    reportHeight();
    placeToolbar();
    placeSection();
  }

  function reportHeight() {
    requestAnimationFrame(() => post({ type: 'height', height: document.documentElement.scrollHeight }));
  }

  function mark() {
    mount.querySelectorAll('[data-sfub-selected]').forEach((el) => el.removeAttribute('data-sfub-selected'));
    if (PAGE) sections().forEach((el) => { if (el.getAttribute('data-sfub-section') === activeSec) el.setAttribute('data-active', ''); else el.removeAttribute('data-active'); });
    if (!selected) return;
    const root = scope();
    let el = root.querySelector(`[data-sfub-path="${css(selected)}"]`);
    // Otherwise the deepest list item on the path (handles nested lists like rows.0.cards.2).
    const parts = selected.split('.');
    for (let n = parts.length; !el && n > 1; n--) {
      if (/^\d+$/.test(parts[n - 1])) el = root.querySelector(`[data-sfub-item="${css(parts.slice(0, n).join('.'))}"]`);
    }
    if (el) el.setAttribute('data-sfub-selected', '');
  }

  function focusItem() {
    const m = selected && /^([\w]+)\.(\d+)/.exec(selected);
    if (!m) return;
    const root = scope().querySelector('[data-sfub]');
    if (root) root.dispatchEvent(new CustomEvent('sfub:focus', { detail: { key: m[1], index: +m[2], path: selected } }));
  }

  function pathOf(target) {
    const p = target.closest('[data-sfub-path]');
    const it = target.closest('[data-sfub-item]');
    if (p && (!it || it.contains(p))) return p.getAttribute('data-sfub-path');
    if (it) return it.getAttribute('data-sfub-item');
    return null;
  }

  // ---- selection ----
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-sfub-ui]')) return;
    if (editing && editing.contains(e.target)) return;
    const a = e.target.closest('a[href]');
    if (a) e.preventDefault(); // never navigate away inside the preview
    const path = pathOf(e.target);
    // Clicking text that is already selected starts typing in place.
    const txt = e.target.closest('[data-sfub-edit="text"]');
    if (path && path === selected && (!PAGE || secOf(txt) === activeSec) && txt && txt.getAttribute('data-sfub-path') === path && !txt.closest('button, summary')) {
      e.preventDefault();
      startEdit(txt, path, e.clientX, e.clientY);
      return;
    }
    send({ type: 'select', path }, e.target);
  }, true);

  // ---- inline text editing ----
  document.addEventListener('dblclick', (e) => {
    const el = e.target.closest('[data-sfub-edit]');
    if (!el) return;
    const kind = el.getAttribute('data-sfub-edit');
    const path = el.getAttribute('data-sfub-path');
    // Text inside <button>/<summary> can't be safely contentEditable; edit in the panel instead.
    if (kind !== 'text' || el.closest('button, summary')) { send({ type: 'focusField', path }, el); return; }
    e.preventDefault();
    startEdit(el, path);
  });

  function startEdit(el, path, x, y) {
    editing = el;
    hideToolbar();
    let anc = el.closest('[draggable]');
    if (anc) anc.draggable = false;
    try { el.contentEditable = 'plaintext-only'; } catch { el.contentEditable = 'true'; }
    if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    el.focus();
    // Caret where the user clicked; otherwise select everything (double-click, toolbar).
    let r = x != null && document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
    if (!r || !el.contains(r.startContainer)) {
      r = document.createRange();
      r.selectNodeContents(el);
    }
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    const onInput = () => send({ type: 'text', path, value: el.innerText.replace(/\n+$/, '') }, el);
    const onKey = (ev) => {
      if ((ev.key === 'Enter' && !ev.shiftKey) || ev.key === 'Escape') { ev.preventDefault(); el.blur(); }
      ev.stopPropagation();
    };
    const end = () => {
      el.removeEventListener('input', onInput);
      el.removeEventListener('keydown', onKey, true);
      el.removeEventListener('blur', end);
      el.removeAttribute('contenteditable');
      if (anc) anc.draggable = true;
      onInput();
      editing = null;
      if (pending) { const p = pending; pending = null; if (p.list) renderSections(p.list, p.replay); else render(p.html, p.replay); }
      else placeToolbar();
    };
    el.addEventListener('input', onInput);
    el.addEventListener('keydown', onKey, true);
    el.addEventListener('blur', end);
  }

  // ---- drag to reorder list items ----
  let drag = null;
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;z-index:99999;background:#0b78e6;border-radius:2px;pointer-events:none;display:none;box-shadow:0 0 0 2px #fff;';
  document.body.appendChild(bar);

  // "rows.0.cards.3" -> { key: "rows.0.cards", index: 3 }. Keys may be nested list paths.
  function itemId(el) {
    const v = el.getAttribute('data-sfub-item');
    const i = v.lastIndexOf('.');
    return { key: v.slice(0, i), index: +v.slice(i + 1) };
  }
  // Items of exactly this list (not of lists nested inside its items).
  function itemsOf(listKey, root) {
    return Array.from((root || scope()).querySelectorAll(`[data-sfub-item^="${listKey}."]`)).filter((el) => itemId(el).key === listKey);
  }
  // Closest ancestor item that belongs to this list.
  function closestItem(target, listKey) {
    let el = target.closest && target.closest('[data-sfub-item]');
    while (el && itemId(el).key !== listKey) el = el.parentElement && el.parentElement.closest('[data-sfub-item]');
    return el;
  }

  function horizontal(listKey, root) {
    const items = itemsOf(listKey, root);
    if (items.length < 2) return false;
    const a = items[0].getBoundingClientRect(), b = items[1].getBoundingClientRect();
    // Tolerant of hover transforms (e.g. a lifted card sits a few px higher).
    return Math.abs(a.top - b.top) < Math.min(a.height, b.height) / 2;
  }

  document.addEventListener('dragstart', (e) => {
    const grip = e.target.closest && e.target.closest('[data-sfub-grip]');
    if (grip && sbFor) {
      drag = { section: sbFor.getAttribute('data-sfub-section'), el: sbFor };
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('application/x-sfub-section', drag.section);
      e.dataTransfer.setDragImage(sbFor, 20, 20);
      hideToolbar();
      // Keep the bar in place (removing a drag source cancels the drag); just dim the section.
      setTimeout(() => { if (drag && drag.el) drag.el.style.opacity = '.4'; }, 0);
      return;
    }
    const it = e.target.closest && e.target.closest('[data-sfub-item]');
    if (!it || editing) return;
    const { key, index } = itemId(it);
    const box = PAGE ? it.closest('[data-sfub-section]') : mount;
    drag = { key, from: index, el: it, box, horiz: horizontal(key, box) };
    hideToolbar();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'sfub');
    setTimeout(() => { it.style.opacity = '.35'; }, 0);
  });
  document.addEventListener('dragend', () => {
    if (drag) drag.el.style.opacity = '';
    if (drag && drag.section) placeSection();
    drag = null;
    bar.style.display = 'none';
    placeToolbar();
  });

  let fileTarget = null;
  function setFileTarget(el) {
    if (fileTarget === el) return;
    if (fileTarget) fileTarget.removeAttribute('data-sfub-droptarget');
    fileTarget = el;
    if (el) el.setAttribute('data-sfub-droptarget', '');
  }

  document.addEventListener('dragover', (e) => {
    const types = Array.from(e.dataTransfer?.types || []);
    if (types.includes('Files')) {
      e.preventDefault();
      setFileTarget(e.target.closest('[data-sfub-edit="image"]'));
      e.dataTransfer.dropEffect = fileTarget ? 'copy' : 'none';
      return;
    }
    if (PAGE && ((drag && drag.section) || types.includes('application/x-sfub-add'))) {
      e.preventDefault();
      e.dataTransfer.dropEffect = drag ? 'move' : 'copy';
      showInsert(insertIndex(e.clientY));
      return;
    }
    if (!drag) return;
    const t = closestItem(e.target, drag.key);
    if (!t || (drag.box && !drag.box.contains(t))) { bar.style.display = 'none'; return; }
    e.preventDefault();
    const r = t.getBoundingClientRect();
    const after = drag.horiz ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    drag.to = itemId(t).index + (after ? 1 : 0);
    bar.style.display = 'block';
    if (drag.horiz) {
      Object.assign(bar.style, { left: `${(after ? r.right : r.left) - 2}px`, top: `${r.top}px`, width: '4px', height: `${r.height}px` });
    } else {
      Object.assign(bar.style, { left: `${r.left}px`, top: `${(after ? r.bottom : r.top) - 2}px`, width: `${r.width}px`, height: '4px' });
    }
  });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) setFileTarget(null); });

  document.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files && files.length) {
      e.preventDefault();
      const el = fileTarget;
      setFileTarget(null);
      const f = files[0];
      if (el && /^image\//.test(f.type)) send({ type: 'dropImage', path: el.getAttribute('data-sfub-path'), file: f }, el);
      return;
    }
    const add = e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('application/x-sfub-add');
    if (PAGE && ((drag && drag.section) || add)) {
      e.preventDefault();
      const at = insertIndex(e.clientY);
      bar.style.display = 'none';
      if (drag && drag.section) post({ type: 'moveSection', id: drag.section, to: at });
      else post({ type: 'insertSection', at, payload: e.dataTransfer.getData('application/x-sfub-add') });
      return;
    }
    if (!drag || drag.to == null) return;
    e.preventDefault();
    let to = drag.to;
    if (drag.from < to) to--;
    if (to !== drag.from) send({ type: 'move', key: drag.key, from: drag.from, to }, drag.el);
    bar.style.display = 'none';
  });


  // ---- floating toolbar on the selected element ----
  const ICON = {
    up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    type: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
    image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    smaller: '<path d="M3 17 7.5 6 12 17"/><path d="M4.6 13h5.8"/><path d="M15 12h6"/>',
    larger: '<path d="M3 17 7.5 6 12 17"/><path d="M4.6 13h5.8"/><path d="M15 12h6"/><path d="M18 9v6"/>',
    grip: '<circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/>',
    swap: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    panel: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  };
  const tb = document.createElement('div');
  tb.setAttribute('data-sfub-ui', '');
  tb.style.cssText = 'position:fixed;z-index:100000;display:none;align-items:center;gap:1px;padding:2px;background:#18181b;color:#fff;border-radius:7px;box-shadow:0 4px 16px rgba(0,0,0,.25);font:500 11px/1 system-ui,-apple-system,sans-serif;white-space:nowrap;user-select:none;';
  document.body.appendChild(tb);
  const fileIn = document.createElement('input');
  fileIn.type = 'file';
  fileIn.accept = 'image/*';
  fileIn.style.display = 'none';
  document.body.appendChild(fileIn);
  fileIn.addEventListener('change', () => {
    const f = fileIn.files && fileIn.files[0];
    if (f && fileIn._path) send({ type: 'dropImage', path: fileIn._path, file: f });
    fileIn.value = '';
  });
  tb.addEventListener('mousedown', (e) => e.preventDefault());

  function btn(icon, title, onClick, disabled, into) {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.disabled = !!disabled;
    b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON[icon] + '</svg>';
    b.style.cssText = 'all:unset;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:5px;cursor:pointer;color:#fff;' + (disabled ? 'opacity:.3;cursor:default;' : '');
    if (!disabled) {
      b.onmouseenter = () => { b.style.background = 'rgba(255,255,255,.16)'; };
      b.onmouseleave = () => { b.style.background = ''; };
      b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); onClick(); };
    }
    (into || tb).appendChild(b);
    return b;
  }
  function sep(into) {
    const s = document.createElement('span');
    s.style.cssText = 'width:1px;height:14px;background:rgba(255,255,255,.2);margin:0 3px;';
    (into || tb).appendChild(s);
  }

  function selectedEl() {
    if (!selected) return null;
    return scope().querySelector(`[data-sfub-path="${css(selected)}"]`);
  }
  function anchorEl() {
    const it = selInfo && selInfo.item;
    return (it && scope().querySelector(`[data-sfub-item="${css(it.key + '.' + it.index)}"]`)) || selectedEl() || mount.querySelector('[data-sfub-selected]');
  }
  function hideToolbar() { tb.style.display = 'none'; }
  // The editor scales the whole preview down on small screens; keep the toolbar readable.
  let zoom = 1;

  function buildToolbar() {
    tb.innerHTML = '';
    if (!selected || !selInfo) return;
    const label = document.createElement('span');
    label.textContent = selInfo.label;
    label.style.cssText = 'padding:0 6px 0 7px;max-width:180px;overflow:hidden;text-overflow:ellipsis;opacity:.85;';
    tb.appendChild(label);
    const el = selectedEl();
    const kind = el && el.getAttribute('data-sfub-edit');
    const it = selInfo.item;
    if (kind === 'text' && !el.closest('button, summary')) btn('type', 'Edit text (or click it again)', () => startEdit(el, selected));
    const sz = selInfo.size;
    if (sz) {
      sep();
      btn('smaller', 'Smaller text (' + sz.pct + '%)', () => send({ type: 'size', part: sz.part, delta: -10 }), sz.pct <= 50);
      const pct = document.createElement('span');
      pct.textContent = sz.pct + '%';
      pct.title = 'Text size of every ' + selInfo.label.split(' · ').pop() + ' in this component';
      pct.style.cssText = 'min-width:30px;text-align:center;font-variant-numeric:tabular-nums;opacity:' + (sz.pct === 100 ? '.5' : '1') + ';';
      tb.appendChild(pct);
      btn('larger', 'Larger text (' + sz.pct + '%)', () => send({ type: 'size', part: sz.part, delta: 10 }), sz.pct >= 250);
    }
    if (kind === 'image') btn('image', 'Replace image', () => { fileIn._path = selected; fileIn.click(); });
    if (it) {
      const h = horizontal(it.key, scope());
      const act = (action) => send({ type: 'itemAction', action, key: it.key, index: it.index });
      sep();
      btn(h ? 'left' : 'up', 'Move ' + (h ? 'left' : 'up'), () => act('prev'), !it.canPrev);
      btn(h ? 'right' : 'down', 'Move ' + (h ? 'right' : 'down'), () => act('next'), !it.canNext);
      btn('copy', 'Duplicate ' + it.noun, () => act('dup'), !it.canAdd);
      btn('plus', 'Add ' + it.noun + ' after', () => act('add'), !it.canAdd);
      btn('trash', 'Delete ' + it.noun, () => act('del'), !it.canDel);
    }
    sep();
    btn('panel', 'Show in panel', () => send({ type: 'focusField', path: selected }));
  }

  function placeToolbar() {
    if (editing || drag || !selected || !selInfo) { hideToolbar(); return; }
    const a = anchorEl();
    if (!a) { hideToolbar(); return; }
    const r = a.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || (!r.width && !r.height)) { hideToolbar(); return; }
    tb.style.display = 'flex';
    tb.style.transformOrigin = 'left top';
    tb.style.transform = zoom < 1 ? 'scale(' + Math.min(2.5, 1 / zoom) + ')' : '';
    const k = zoom < 1 ? Math.min(2.5, 1 / zoom) : 1;
    const w = tb.offsetWidth * k, h = tb.offsetHeight * k;
    let top = r.top - h - 6;
    if (top < 4) top = Math.min(r.bottom + 6, innerHeight - h - 4);
    if (top < 4) top = 4;
    const left = Math.max(4, Math.min(r.left, innerWidth - w - 4));
    tb.style.top = top + 'px';
    tb.style.left = left + 'px';
  }
  addEventListener('scroll', placeToolbar, true);
  addEventListener('resize', placeToolbar);
  document.addEventListener('transitionend', placeToolbar, true);


  // ---- page mode: section bar, "+" between sections, drop zone at the end ----
  const sb = document.createElement('div');
  sb.setAttribute('data-sfub-ui', '');
  sb.style.cssText = tb.style.cssText;
  let sbFor = null;
  const ins = document.createElement('button');
  ins.type = 'button';
  ins.setAttribute('data-sfub-ui', '');
  ins.title = 'Add a section here';
  ins.textContent = '+';
  ins.style.cssText = 'all:unset;position:fixed;z-index:100001;display:none;width:26px;height:26px;border-radius:50%;background:#0b78e6;color:#fff;font:600 18px/26px system-ui,sans-serif;text-align:center;cursor:pointer;box-shadow:0 0 0 3px #fff,0 4px 12px rgba(0,0,0,.2);';
  const insLine = document.createElement('div');
  insLine.style.cssText = 'position:fixed;z-index:100000;display:none;height:2px;background:#0b78e6;pointer-events:none;';
  const endz = document.createElement('div');
  endz.setAttribute('data-sfub-ui', '');
  endz.innerHTML = '<span></span>';
  endz.style.cssText = 'margin:20px 0 8px;padding:14px;border:2px dashed #c7c7cc;border-radius:12px;text-align:center;font:600 13px system-ui,-apple-system,sans-serif;color:#71717a;cursor:pointer;transition:border-color .15s,color .15s,background .15s;';
  endz.onmouseenter = () => { endz.style.borderColor = '#0b78e6'; endz.style.color = '#0b78e6'; endz.style.background = 'rgba(11,120,230,.04)'; };
  endz.onmouseleave = () => { endz.style.borderColor = '#c7c7cc'; endz.style.color = '#71717a'; endz.style.background = ''; };
  endz.onclick = () => post({ type: 'addAt', at: sections().length });
  if (PAGE) {
    document.body.appendChild(sb);
    document.body.appendChild(ins);
    document.body.appendChild(insLine);
    mount.after(endz);
  }
  let insAt = null;
  ins.addEventListener('mousedown', (e) => e.preventDefault());
  ins.onclick = (e) => { e.stopPropagation(); if (insAt != null) post({ type: 'addAt', at: insAt }); };
  sb.addEventListener('mousedown', (e) => { if (!e.target.closest('[data-sfub-grip]')) e.preventDefault(); });

  function buildSection(el) {
    sbFor = el;
    sb.innerHTML = '';
    if (!el) return;
    const id = el.getAttribute('data-sfub-section');
    const all = sections();
    const i = all.indexOf(el);
    const act = (action) => post({ type: 'sectionAction', action, section: id });
    const g = btn('grip', 'Drag to move', () => {}, false, sb);
    g.setAttribute('data-sfub-grip', '');
    g.draggable = true;
    g.style.cursor = 'grab';
    // The button's inline "all:unset" also resets this, which stops Chrome from dragging it.
    g.style.setProperty('-webkit-user-drag', 'element');
    const label = document.createElement('button');
    label.type = 'button';
    label.textContent = (i + 1) + '  ' + (el._label || 'Section');
    label.title = 'Select this section';
    label.style.cssText = 'all:unset;cursor:pointer;padding:0 8px 0 2px;max-width:160px;overflow:hidden;text-overflow:ellipsis;opacity:.9;';
    label.onclick = (e) => { e.stopPropagation(); post({ type: 'select', path: null, section: id }); };
    sb.appendChild(label);
    sep(sb);
    btn('up', 'Move section up', () => act('up'), i <= 0, sb);
    btn('down', 'Move section down', () => act('down'), i >= all.length - 1, sb);
    btn('swap', 'Switch component', () => act('switch'), false, sb);
    btn('copy', 'Duplicate section', () => act('dup'), false, sb);
    btn('code', 'Copy HTML', () => act('copy'), false, sb);
    btn('trash', 'Delete section', () => act('del'), false, sb);
  }

  let hoverSec = null;
  function placeSection() {
    if (!PAGE) return;
    const el = (hoverSec && hoverSec.isConnected ? hoverSec : null) || secEl(activeSec);
    sections().forEach((x) => { if (x === hoverSec) x.setAttribute('data-hover', ''); else x.removeAttribute('data-hover'); });
    if (drag && drag.section) return;
    if (!el || editing) { sb.style.display = 'none'; return; }
    if (el !== sbFor || el._sbI !== sections().indexOf(el) || el._sbL !== el._label) { buildSection(el); el._sbI = sections().indexOf(el); el._sbL = el._label; }
    const r = el.getBoundingClientRect();
    if (r.bottom < 40 || r.top > innerHeight - 20) { sb.style.display = 'none'; return; }
    const k = zoom < 1 ? Math.min(2.5, 1 / zoom) : 1;
    sb.style.display = 'flex';
    sb.style.transformOrigin = 'right top';
    sb.style.transform = k !== 1 ? 'scale(' + k + ')' : '';
    const w = sb.offsetWidth, h = sb.offsetHeight * k;
    let top = Math.max(r.top + 8, 8);
    if (top + h > r.bottom - 8) top = Math.max(r.top + 8, r.bottom - h - 8);
    sb.style.top = top + 'px';
    sb.style.left = Math.max(4, Math.min(r.right - 8, innerWidth - 4) - w) + 'px';
  }

  /** Index a drop at clientY would insert at. */
  function insertIndex(y) {
    const all = sections();
    for (let i = 0; i < all.length; i++) {
      const r = all[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return all.length;
  }
  function boundaryY(i) {
    const all = sections();
    if (!all.length) return endz.getBoundingClientRect().top;
    if (i < all.length) return all[i].getBoundingClientRect().top;
    return all[all.length - 1].getBoundingClientRect().bottom;
  }
  function showInsert(i) {
    const m = mount.getBoundingClientRect();
    Object.assign(bar.style, { display: 'block', left: m.left + 'px', width: m.width + 'px', top: (boundaryY(i) - 2) + 'px', height: '4px' });
  }

  if (PAGE) {
    document.addEventListener('mousemove', (e) => {
      if (drag || editing) return;
      if (e.target.closest && (e.target === ins || sb.contains(e.target))) return;
      const h = e.target.closest ? e.target.closest('[data-sfub-section]') : null;
      if (h !== hoverSec) { hoverSec = h; placeSection(); }
      // "+" when the pointer is near the line between two sections.
      const all = sections();
      let at = null;
      for (let i = 0; i < all.length; i++) {
        const r = all[i].getBoundingClientRect();
        if (i > 0 && Math.abs(e.clientY - r.top) < 10) { at = i; break; }
      }
      insAt = at;
      if (at == null) { ins.style.display = 'none'; insLine.style.display = 'none'; return; }
      const m = mount.getBoundingClientRect();
      const y = all[at].getBoundingClientRect().top;
      // In the left gutter, so it never covers content near the edge of a section.
      Object.assign(ins.style, { display: 'block', left: Math.max(2, m.left - 13) + 'px', top: (y - 13) + 'px' });
      Object.assign(insLine.style, { display: 'block', left: m.left + 'px', width: m.width + 'px', top: (y - 1) + 'px' });
    }, { passive: true });
    document.addEventListener('mouseleave', () => { hoverSec = null; placeSection(); ins.style.display = 'none'; insLine.style.display = 'none'; });
    addEventListener('scroll', placeSection, true);
    addEventListener('resize', placeSection);
  }

  // ---- keyboard shortcuts forwarded to the editor ----
  document.addEventListener('keydown', (e) => {
    if (editing) return;
    if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z' || e.key === 'y')) {
      e.preventDefault();
      post({ type: 'key', key: e.key.toLowerCase(), shift: e.shiftKey });
    }
  });

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || !m.__sfub) return;
    if (m.type === 'render') render(m.html, m.replay);
    else if (m.type === 'sections') renderSections(m.list, m.replay);
    else if (m.type === 'reveal') {
      const el = secEl(m.section);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top > innerHeight * 0.7 || r.bottom < innerHeight * 0.2) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    }
    else if (m.type === 'zoom') { zoom = m.zoom || 1; placeToolbar(); placeSection(); }
    else if (m.type === 'select') {
      if (PAGE) activeSec = m.section || null;
      selected = m.path;
      selInfo = m.info || null;
      mark();
      focusItem();
      buildToolbar();
      placeToolbar();
      placeSection();
    }
  });
  new ResizeObserver(() => { reportHeight(); placeToolbar(); placeSection(); }).observe(document.body);
  post({ type: 'ready' });
})();
