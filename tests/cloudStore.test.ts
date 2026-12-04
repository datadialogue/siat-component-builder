import { describe, it, expect, beforeEach } from 'vitest';
import { useCloudStore } from '../src/cloudStore';
import { useStore } from '../src/store';

describe('Persistent component instances (multi-instance workflow)', () => {
  beforeEach(() => {
    localStorage.clear();
    useCloudStore.setState({
      components: [],
      activeComponentId: null,
      activeLocation: '',
      activeTags: [],
      dirty: false,
      revisions: [],
      error: null,
    });
  });

  it('creates and persists multiple distinct instances of the same base component', async () => {
    const cloud = useCloudStore.getState();

    // Instance 1: Homepage Hero
    cloud.startNewInstance('hero', { name: 'Homepage Hero', location: '/siat/' });
    useStore.getState().setValue('props.slides.0.heading', 'Welcome to SIAT');
    const homeHero = await useCloudStore.getState().saveActive({
      name: 'Homepage Hero',
      location: '/siat/',
      tags: ['homepage'],
    });
    expect(homeHero).not.toBeNull();
    expect(homeHero!.baseComponent).toBe('hero');
    expect(homeHero!.version).toBe(1);

    // Instance 2: Undergraduate Hero (same base component, completely separate data)
    useCloudStore.getState().startNewInstance('hero', { name: 'Undergrad Hero', location: '/siat/undergraduate' });
    useStore.getState().setValue('props.slides.0.heading', 'Undergraduate Programs');
    const undergradHero = await useCloudStore.getState().saveActive({
      name: 'Undergrad Hero',
      location: '/siat/undergraduate',
      tags: ['undergrad'],
    });
    expect(undergradHero).not.toBeNull();
    expect(undergradHero!.id).not.toBe(homeHero!.id);
    expect(useCloudStore.getState().components).toHaveLength(2);

    // Reopen Instance 1 and verify its data was untouched
    useCloudStore.getState().openComponent(homeHero!);
    expect(useStore.getState().doc.props.slides[0].heading).toBe('Welcome to SIAT');
    expect(useCloudStore.getState().activeLocation).toBe('/siat/');

    // Update Instance 1 and verify version increments + revision history works
    useStore.getState().setValue('props.slides.0.heading', 'Welcome to SIAT 2026');
    const updated = await useCloudStore.getState().saveActive({ note: 'Updated headline for 2026' });
    expect(updated!.id).toBe(homeHero!.id);
    expect(updated!.version).toBe(2);

    await useCloudStore.getState().loadRevisions(homeHero!.id);
    const revs = useCloudStore.getState().revisions;
    expect(revs).toHaveLength(2);
    expect(revs[0].version).toBe(2);
    expect(revs[1].version).toBe(1);

    // Restore v1
    useCloudStore.getState().restoreRevision(revs[1]);
    expect(useStore.getState().doc.props.slides[0].heading).toBe('Welcome to SIAT');
    expect(useCloudStore.getState().dirty).toBe(true);
  });

  it('duplicates and deletes saved component instances cleanly', async () => {
    useCloudStore.getState().startNewInstance('card-grid');
    const orig = await useCloudStore.getState().saveActive({ name: 'Faculty Cards', location: '/siat/people' });
    expect(orig).not.toBeNull();

    const copy = await useCloudStore.getState().duplicateComponent(orig!);
    expect(copy).not.toBeNull();
    expect(copy!.id).not.toBe(orig!.id);
    expect(copy!.name).toBe('Faculty Cards (copy)');
    expect(useCloudStore.getState().components).toHaveLength(2);

    await useCloudStore.getState().deleteComponent(copy!.id);
    expect(useCloudStore.getState().components).toHaveLength(1);
    expect(useCloudStore.getState().activeComponentId).toBeNull();
  });
});
