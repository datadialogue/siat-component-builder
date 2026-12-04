import type { BlocksField, Field, ListField } from './types';
import { plainText } from './rich';

/** One list item on the way to a selected path, e.g. "rows.0" then "rows.0.cards.2". */
export interface ItemStep {
  field: ListField | BlocksField;
  /** props-relative path of the list, e.g. "rows.0.cards" */
  listPath: string;
  index: number;
  count: number;
  item: any;
  itemFields: Field[];
  title: string;
  /** Singular noun, e.g. "card" */
  noun: string;
  min: number;
  max: number;
}

export interface FieldChain {
  items: ItemStep[];
  /** The non-list field the path ends on, if any (e.g. the "title" in cards.2.title). */
  leaf?: Field;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function itemTitle(field: ListField | BlocksField, item: any, index: number): string {
  if (field.type === 'list') {
    const v = field.titleKey ? item?.[field.titleKey] : '';
    const t = typeof v === 'string' ? plainText(v).trim().slice(0, 60) : '';
    return t || `${cap(field.itemLabel)} ${index + 1}`;
  }
  const bt = field.blockTypes[item?.type];
  return blockSummary(item) || bt?.label || `Block ${index + 1}`;
}

export function blockSummary(b: any): string {
  const s = b?.text || b?.label || b?.caption || (b?.html ? plainText(b.html) : '') || b?.url || '';
  return String(s).trim().slice(0, 50);
}

/** Walk a props-relative path through the field schema. */
export function walkFields(fields: Field[], props: any, rel: string | null): FieldChain {
  const chain: FieldChain = { items: [] };
  if (!rel) return chain;
  const parts = rel.split('.');
  let cur = fields;
  let obj = props;
  let base = '';
  for (let i = 0; i < parts.length; i++) {
    const f = cur.find((x) => x.key === parts[i]);
    if (!f) break;
    const path = base ? `${base}.${parts[i]}` : parts[i];
    if ((f.type === 'list' || f.type === 'blocks') && /^\d+$/.test(parts[i + 1] ?? '')) {
      const index = Number(parts[i + 1]);
      const arr: any[] = Array.isArray(obj?.[f.key]) ? obj[f.key] : [];
      const item = arr[index];
      if (item === undefined) break;
      const itemFields = f.type === 'list' ? f.itemFields : f.blockTypes[item?.type]?.fields ?? [];
      chain.items.push({
        field: f, listPath: path, index, count: arr.length, item, itemFields,
        title: itemTitle(f, item, index),
        noun: f.type === 'list' ? f.itemLabel : f.blockTypes[item?.type]?.label.toLowerCase() ?? 'block',
        min: f.type === 'list' ? f.min ?? 0 : 0,
        max: f.type === 'list' ? f.max ?? Infinity : Infinity,
      });
      cur = itemFields;
      obj = item;
      base = `${path}.${index}`;
      i++;
      continue;
    }
    if (f.type !== 'list' && f.type !== 'blocks') chain.leaf = f;
    break;
  }
  return chain;
}

/** A fresh item for the list a step belongs to (blocks: same type as the step's block). */
export function newItemFor(step: ItemStep): Record<string, any> | null {
  const f = step.field;
  if (f.type === 'list') return f.newItem(step.count);
  const bt = f.blockTypes[step.item?.type];
  return bt ? bt.create() : null;
}
