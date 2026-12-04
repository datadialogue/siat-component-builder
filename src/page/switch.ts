import type { BlocksField, Doc, Field, ListField } from '../lib/types';
import { getComponent } from '../components/registry';
import { ensureIds } from '../lib/path';
import { plainText } from '../lib/rich';

/*
 * "Switch component": carry a section's content into another component.
 * Fields are matched by role (heading, intro, item title, image, link…) using their
 * keys, so it works for any component without per-component code.
 */

type Role = string;

/** Top-level text roles, by field key. */
const TOP: Record<string, Role> = {
  eyebrow: 'eyebrow', heading: 'heading', sectionTitle: 'heading', lead: 'heading',
  intro: 'intro', question: 'intro',
  linkLabel: 'linkLabel', viewAllLabel: 'linkLabel', linkUrl: 'linkUrl', viewAllUrl: 'linkUrl',
};

/** Item roles in priority order; each item field gets at most one role. */
const ITEM_ROLES: [Role, string[]][] = [
  ['title', ['title', 'heading', 'name', 'label', 'caption', 'text']],
  ['text', ['text', 'blurb', 'body', 'quote', 'note', 'caption']],
  ['tag', ['tag', 'eyebrow', 'topic', 'group']],
  ['meta', ['date', 'role', 'meta', 'term', 'by', 'course']],
  ['url', ['url', 'ctaUrl', 'link1Url', 'linkUrl']],
  ['linkLabel', ['linkLabel', 'ctaLabel', 'link1Label']],
];
const TEXTY = new Set(['text', 'richtext', 'url']);

function itemRoles(fields: Field[], titleKey?: string): Map<Role, Field> {
  const out = new Map<Role, Field>();
  const used = new Set<string>();
  const img = fields.find((f) => f.type === 'image');
  if (img) { out.set('image', img); used.add(img.key); }
  for (const [role, keys] of ITEM_ROLES) {
    const order = role === 'title' && titleKey ? [titleKey, ...keys] : keys;
    const f = order.map((k) => fields.find((x) => x.key === k && !used.has(x.key) && TEXTY.has(x.type))).find(Boolean);
    if (f) { out.set(role, f); used.add(f.key); }
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function convert(v: any, from: Field, to: Field): any {
  if (v == null) return v;
  if (to.type === from.type) return structuredClone(v);
  if (to.type === 'richtext') return v ? `<p>${esc(String(v))}</p>` : '';
  if (from.type === 'richtext') return plainText(String(v));
  if (to.type === 'text' || to.type === 'url') return typeof v === 'string' ? v : '';
  return undefined;
}
const filled = (v: any) => v != null && v !== '' && !(typeof v === 'object' && 'src' in v && !v.src);

interface Content {
  top: Record<Role, { v: any; f: Field }>;
  items: { values: Map<Role, { v: any; f: Field }>; raw: Record<string, any>; fields: Field[] }[];
}

/** First list (or blocks) field: the component's repeating content. */
const mainList = (fields: Field[]) => fields.find((f) => f.type === 'list' && (f.tab ?? 'content') === 'content') as ListField | undefined;

function extract(doc: Doc): Content {
  const def = getComponent(doc.component)!;
  const p = doc.props;
  const top: Content['top'] = {};
  for (const f of def.fields) {
    const role = TOP[f.key] ?? (f.key === 'text' && f.type === 'text' ? 'heading' : undefined);
    if (role && TEXTY.has(f.type) && filled(p[f.key]) && !top[role]) top[role] = { v: p[f.key], f };
  }
  const items: Content['items'] = [];
  const blocks = def.fields.find((f) => f.type === 'blocks') as BlocksField | undefined;
  if (blocks) {
    // Composer: first heading → heading, first text → intro, button → link.
    for (const b of p[blocks.key] ?? []) {
      const bt = blocks.blockTypes[b.type];
      if (!bt) continue;
      const fld = (k: string) => bt.fields.find((x) => x.key === k)!;
      if (b.type === 'heading' && !top.heading && b.text) top.heading = { v: b.text, f: fld('text') };
      if (b.type === 'heading' && !top.eyebrow && b.eyebrow) top.eyebrow = { v: b.eyebrow, f: fld('eyebrow') };
      if (b.type === 'text' && !top.intro && b.html) top.intro = { v: b.html, f: fld('html') };
      if (b.type === 'button' && !top.linkLabel && b.label) { top.linkLabel = { v: b.label, f: fld('label') }; top.linkUrl = { v: b.url, f: fld('url') }; }
    }
  }
  const list = mainList(def.fields);
  if (list) {
    const nested = list.itemFields.find((f) => f.type === 'list') as ListField | undefined;
    const add = (it: any, lf: ListField) => {
      const roles = itemRoles(lf.itemFields, lf.titleKey);
      const values = new Map<Role, { v: any; f: Field }>();
      for (const [role, f] of roles) if (filled(it[f.key])) values.set(role, { v: it[f.key], f });
      items.push({ values, raw: it, fields: lf.itemFields });
    };
    for (const it of p[list.key] ?? []) {
      if (nested) for (const c of it[nested.key] ?? []) add(c, nested);
      else add(it, list);
    }
  }
  return { top, items };
}

function fillItem(base: Record<string, any>, lf: ListField, src: Content['items'][number]) {
  const roles = itemRoles(lf.itemFields, lf.titleKey);
  const out = { ...base };
  for (const f of lf.itemFields) {
    if (f.type === 'list') continue;
    // Same key and type (e.g. switching between similar cards): copy as is.
    const same = src.fields.find((x) => x.key === f.key && x.type === f.type);
    if (same && filled(src.raw[f.key])) { out[f.key] = structuredClone(src.raw[f.key]); continue; }
    const role = [...roles].find(([, x]) => x === f)?.[0];
    if (!role) continue;
    const s = src.values.get(role);
    if (s) {
      const v = convert(s.v, s.f, f);
      if (v !== undefined) out[f.key] = v;
    } else if (role !== 'url' && role !== 'image' && role !== 'title' && (f.type === 'text' || f.type === 'richtext')) {
      out[f.key] = ''; // the source had nothing like this: don't leave placeholder copy behind
    }
  }
  return out;
}

/**
 * A new doc for `toId` (optionally a preset) carrying `src`'s content, look overrides
 * and instance id. Fields with no match keep the target's defaults.
 */
export function switchContent(src: Doc, toId: string, presetIndex = -1): Doc {
  const def = getComponent(toId)!;
  const preset = presetIndex >= 0 ? def.presets?.[presetIndex] : undefined;
  if (toId === src.component) {
    // Same component, different variant: keep everything, apply the look.
    return { ...src, props: { ...src.props, ...structuredClone(preset?.props ?? {}) }, common: { ...src.common, ...(preset?.common ?? {}) } };
  }
  const c = extract(src);
  const props: Record<string, any> = structuredClone({ ...def.defaults, ...(preset?.props ?? {}) });

  for (const f of def.fields) {
    const role = TOP[f.key] ?? (f.key === 'text' && f.type === 'text' ? 'heading' : undefined);
    if (!role || !TEXTY.has(f.type)) continue;
    const s = c.top[role];
    if (s) props[f.key] = convert(s.v, s.f, f) ?? props[f.key];
    else if (f.type !== 'url' && role !== 'heading') props[f.key] = '';
  }

  const blocks = def.fields.find((f) => f.type === 'blocks') as BlocksField | undefined;
  if (blocks) {
    const out: any[] = [];
    const bt = blocks.blockTypes;
    if (c.top.heading || c.top.eyebrow) out.push({ ...bt.heading.create(), text: c.top.heading ? plainText(String(c.top.heading.v)) || String(c.top.heading.v) : '', eyebrow: c.top.eyebrow ? String(c.top.eyebrow.v) : '' });
    if (c.top.intro) out.push({ ...bt.text.create(), html: c.top.intro.f.type === 'richtext' ? c.top.intro.v : `<p>${esc(String(c.top.intro.v))}</p>` });
    for (const it of c.items.slice(0, 6)) {
      const t = it.values.get('title'), x = it.values.get('text'), im = it.values.get('image');
      if (im) out.push({ ...bt.image.create(), image: structuredClone(im.v), caption: t ? plainText(String(t.v)) : '' });
      if (t || x) out.push({ ...bt.text.create(), html: `${t ? `<h3>${esc(plainText(String(t.v)))}</h3>` : ''}${x ? (x.f.type === 'richtext' ? x.v : `<p>${esc(String(x.v))}</p>`) : ''}` });
    }
    if (c.top.linkLabel) out.push({ ...bt.button.create(), label: String(c.top.linkLabel.v), url: c.top.linkUrl ? String(c.top.linkUrl.v) : bt.button.create().url });
    if (out.length) props[blocks.key] = out;
  }

  const list = mainList(def.fields);
  if (list && c.items.length) {
    const nested = list.itemFields.find((f) => f.type === 'list') as ListField | undefined;
    const target = nested ?? list;
    const max = target.max ?? Infinity;
    const min = target.min ?? 0;
    const n = Math.max(min, Math.min(max, c.items.length));
    const items = Array.from({ length: n }, (_, i) => (c.items[i] ? fillItem(target.newItem(i), target, c.items[i]) : target.newItem(i)));
    if (nested) {
      const row = { ...list.newItem(0), [nested.key]: items };
      if (list.titleKey) row[list.titleKey] = c.top.heading ? plainText(String(c.top.heading.v)) || String(c.top.heading.v) : row[list.titleKey];
      props[list.key] = [row];
    } else {
      props[list.key] = items;
    }
  }

  return {
    component: def.id,
    props: ensureIds(props),
    common: { ...src.common, ...(preset?.common ?? {}) },
    instanceId: src.instanceId,
    name: src.name && src.name !== getComponent(src.component)?.name ? src.name : def.name,
    v: 2,
  };
}
