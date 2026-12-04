/**
 * Page builder: switching a section's component keeps its content, and the store
 * keeps the active section and the page in sync (including undo).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { components, getComponent } from '../src/components/registry';
import { newDoc, useStore, undo } from '../src/store';
import { switchContent } from '../src/page/switch';
import { TEMPLATES } from '../src/page/templates';
import { renderDoc } from '../src/export/render';
import { lintForAEM } from '../src/export/lint';
import { plainText } from '../src/lib/rich';

describe('switchContent', () => {
  const src = newDoc('card-grid');
  src.props.sectionTitle = 'Latest from SIAT';
  src.props.cards[0].title = 'Robots that draw';
  src.props.cards[1].text = 'A second card body';

  it.each(components.map((c) => [c.id] as const))('card-grid → %s renders lint-clean', (id) => {
    const d = switchContent(src, id);
    expect(d.component).toBe(id);
    expect(d.instanceId).toBe(src.instanceId);
    const out = renderDoc(d, { preview: false });
    expect(out.error).toBeUndefined();
    expect(lintForAEM(out.html).filter((i) => i.level === 'error')).toEqual([]);
  });

  it('carries items, titles and images into a similar component', () => {
    const d = switchContent(src, 'rail');
    expect(d.props.heading).toBe('Latest from SIAT');
    expect(d.props.items.length).toBe(src.props.cards.length);
    expect(d.props.items[0].title).toBe('Robots that draw');
    expect(d.props.items[0].image.src).toBe(src.props.cards[0].image.src);
  });

  it('converts plain text into rich text and nests into rows', () => {
    const acc = switchContent(src, 'accordion');
    expect(acc.props.items[0].title).toBe('Robots that draw');
    expect(plainText(acc.props.items[1].body)).toBe('A second card body');
    const rows = switchContent(src, 'card-rows');
    expect(rows.props.rows).toHaveLength(1);
    expect(rows.props.rows[0].cards[0].title).toBe('Robots that draw');
  });

  it('a variant of the same component keeps all content', () => {
    const def = getComponent('card-grid')!;
    const d = switchContent(src, 'card-grid', 1);
    expect(d.props.cards).toEqual(src.props.cards);
    expect(d.props).toMatchObject(def.presets![1].props ?? {});
  });
});

describe('page store', () => {
  beforeEach(() => {
    const st = useStore.getState();
    st.exitPage();
    st.enterPage();
    useStore.getState().createPage('Test', [newDoc('card-grid'), newDoc('stats')]);
  });

  it('loads the first section into doc', () => {
    const s = useStore.getState();
    expect(s.mode).toBe('page');
    expect(s.active).toBe(s.page!.sections[0].instanceId);
    expect(s.doc).toBe(s.page!.sections[0]);
  });

  it('writes edits through to the section, and undo reverts both', () => {
    const st = useStore.getState();
    st.activate(st.page!.sections[1].instanceId);
    useStore.getState().setValue('props.heading', 'Numbers');
    let s = useStore.getState();
    expect(s.page!.sections[1].props.heading).toBe('Numbers');
    expect(s.doc.props.heading).toBe('Numbers');
    undo();
    s = useStore.getState();
    expect(s.page!.sections[1].props.heading).not.toBe('Numbers');
    expect(s.doc).toBe(s.page!.sections[1]);
  });

  it('adds, moves, duplicates, switches and removes sections', () => {
    const st = useStore.getState();
    st.addSection(newDoc('hero'), 0);
    let s = useStore.getState();
    expect(s.page!.sections.map((d) => d.component)).toEqual(['hero', 'card-grid', 'stats']);
    expect(s.doc.component).toBe('hero');
    s.moveSection(0, 2);
    s = useStore.getState();
    expect(s.page!.sections.map((d) => d.component)).toEqual(['card-grid', 'stats', 'hero']);
    s.duplicateSection(s.page!.sections[0].instanceId);
    s = useStore.getState();
    const ids = s.page!.sections.map((d) => d.instanceId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(s.page!.sections[1].component).toBe('card-grid');
    const id = s.page!.sections[0].instanceId;
    s.replaceSection(id, switchContent(s.page!.sections[0], 'rail'));
    s = useStore.getState();
    expect(s.page!.sections[0].component).toBe('rail');
    expect(s.doc.component).toBe('rail');
    s.removeSection(id);
    expect(useStore.getState().page!.sections).toHaveLength(3);
  });

  it('leaving page mode restores the builder doc', () => {
    useStore.getState().exitPage();
    const s = useStore.getState();
    expect(s.mode).toBe('doc');
    expect(s.pages.some((p) => p.name === 'Test')).toBe(true);
  });
});

describe('templates', () => {
  it.each(TEMPLATES.map((t) => [t.name, t] as const))('%s has unique section ids', (_, t) => {
    const ids = t.sections().map((d) => d.instanceId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
