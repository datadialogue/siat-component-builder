/**
 * Global settings, local overrides, the extended palette and selection paths.
 */
import { describe, it, expect } from 'vitest';
import { components, getComponent } from '../src/components/registry';
import { renderDoc } from '../src/export/render';
import { decodeState } from '../src/export/state';
import { lintForAEM } from '../src/export/lint';
import { effectiveCommon, migrateCommon, pinExportedGlobals } from '../src/lib/common';
import { walkFields, newItemFor } from '../src/lib/fieldPath';
import { DEFAULT_COMMON, THEMES, PALETTE, SIAT, contrastRatio, resolveTheme } from '../src/theme/theme';
import type { Doc } from '../src/lib/types';

const doc = (component: string, common: Doc['common'] = {}): Doc => ({
  component, props: structuredClone(getComponent(component)!.defaults), common, instanceId: 'g1', name: component, v: 2,
});

describe('shared settings precedence', () => {
  const cardGrid = getComponent('card-grid');
  const hero = getComponent('hero');

  it('defaults to SFU square corners', () => {
    expect(DEFAULT_COMMON.radius).toBe('none');
    expect(effectiveCommon(cardGrid, {}).radius).toBe('none');
  });

  it('globals apply unless the component sets its own value', () => {
    const g = { ...DEFAULT_COMMON, radius: 'lg' as const, theme: 'yale' };
    expect(effectiveCommon(cardGrid, {}, g).radius).toBe('lg');
    expect(effectiveCommon(cardGrid, {}, g).theme).toBe('yale');
    // hero's own default (square) beats the global
    expect(effectiveCommon(hero, {}, g).radius).toBe('none');
    // local override beats everything
    expect(effectiveCommon(hero, { radius: 'sm' }, g).radius).toBe('sm');
  });

  it('render uses the globals passed in', () => {
    const d = doc('card-grid');
    const square = renderDoc(d, { preview: false, globals: DEFAULT_COMMON }).html;
    const round = renderDoc(d, { preview: false, globals: { ...DEFAULT_COMMON, radius: 'lg' } }).html;
    expect(square).not.toBe(round);
    expect(round).toMatch(/border-radius:16px/);
  });
});

describe('v1 migration', () => {
  it('drops values that were just the old defaults, keeps real choices', () => {
    const def = getComponent('card-grid');
    const v1 = { ...DEFAULT_COMMON, radius: 'md', hover: 'lift', theme: 'charcoal' } as any;
    const local = migrateCommon(def, { common: v1 });
    expect(local).toEqual({ theme: 'charcoal' });
  });

  it('leaves v2 docs alone', () => {
    expect(migrateCommon(undefined, { common: { radius: 'md' }, v: 2 })).toEqual({ radius: 'md' });
  });
});

describe('export state keeps the look on re-import', () => {
  it('pins globals that differ at import time', () => {
    const d = doc('card-grid', { shadow: 'lg' });
    const exported = { ...DEFAULT_COMMON, radius: 'lg' as const, accent: SIAT.yale };
    const html = renderDoc(d, { preview: false, includeState: true, globals: exported }).html;
    const back = decodeState(html)!;
    expect(back.common).toEqual({ shadow: 'lg' });
    const pinned = pinExportedGlobals(getComponent('card-grid'), back.common, back.globals, DEFAULT_COMMON);
    expect(pinned).toEqual({ shadow: 'lg', radius: 'lg', accent: SIAT.yale });
    // Same globals on both sides: nothing to pin.
    expect(pinExportedGlobals(getComponent('card-grid'), back.common, back.globals, exported)).toEqual({ shadow: 'lg' });
  });
});

describe('palette and themes', () => {
  it('includes the SIAT colours and their ramps', () => {
    const all = PALETTE.flatMap((g) => g.colors.map((c) => c.value.toLowerCase()));
    for (const c of Object.values(SIAT)) expect(all).toContain(c);
    expect(PALETTE.filter((g) => g.ramps).length).toBeGreaterThanOrEqual(5);
    for (const v of all) expect(v).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(Object.keys(THEMES))('theme %s renders lint-clean', (theme) => {
    const out = renderDoc(doc('card-grid', { theme }), { preview: false });
    expect(lintForAEM(out.html).filter((i) => i.level === 'error')).toEqual([]);
  });

  it.each([SIAT.yale, SIAT.emerald, SIAT.sandy, SIAT.alabaster, '#000000', '#ffffff'])('background %s keeps text readable', (bg) => {
    const t = resolveTheme({ ...DEFAULT_COMMON, background: bg });
    expect(t.bg).toBe(bg);
    expect(contrastRatio(t.text, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t.accent, bg)).toBeGreaterThanOrEqual(3);
  });
});

describe('selection paths', () => {
  it('walks nested lists to the leaf field', () => {
    const def = getComponent('card-rows')!;
    const props = structuredClone(def.defaults) as any;
    const row = props.rows.findIndex((r: any) => r.cards?.length > 1);
    const chain = walkFields(def.fields, props, `rows.${row}.cards.1.title`);
    expect(chain.items.map((s) => s.listPath)).toEqual(['rows', `rows.${row}.cards`]);
    expect(chain.items[1].index).toBe(1);
    expect(chain.leaf?.key).toBe('title');
    expect(newItemFor(chain.items[1])).toBeTypeOf('object');
  });

  it('every list in every component can make a new item from a selection', () => {
    for (const def of components) {
      for (const f of def.fields) {
        if ((f.type !== 'list' && f.type !== 'blocks') || !def.defaults[f.key]?.length) continue;
        const step = walkFields(def.fields, def.defaults, `${f.key}.0`).items[0];
        expect(step, `${def.id}.${f.key}`).toBeTruthy();
        expect(newItemFor(step), `${def.id}.${f.key}`).toBeTypeOf('object');
      }
    }
  });
});
