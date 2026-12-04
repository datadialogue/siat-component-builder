import type { Common, ComponentDef, Doc } from './types';
import { DEFAULT_COMMON, LEGACY_COMMON } from '../theme/theme';

/*
 * Shared settings resolve in this order (later wins):
 *   SFU defaults → global settings → the component's own defaults → the doc's local overrides.
 * A doc stores only its local overrides, so changing a global setting updates every
 * component that hasn't set that value itself.
 */

let current: Common = { ...DEFAULT_COMMON };

/** Global settings used when a render call doesn't pass its own. The store keeps this in sync. */
export const getGlobals = (): Common => current;
export const setGlobals = (g: Common) => { current = g; };

export function inheritedCommon(def: Pick<ComponentDef, 'commonDefaults'> | undefined, globals: Common = current): Common {
  return { ...DEFAULT_COMMON, ...globals, ...(def?.commonDefaults ?? {}) };
}

export function effectiveCommon(def: Pick<ComponentDef, 'commonDefaults'> | undefined, local: Partial<Common>, globals: Common = current): Common {
  const out = inheritedCommon(def, globals);
  for (const [k, v] of Object.entries(local ?? {})) if (v !== undefined) (out as any)[k] = v;
  return out;
}

/** v1 docs stored every value. Drop the ones that were just the old defaults so they inherit. */
export function migrateCommon(def: Pick<ComponentDef, 'commonDefaults'> | undefined, doc: Pick<Doc, 'common' | 'v'>): Partial<Common> {
  const local = { ...(doc.common ?? {}) } as Record<string, any>;
  if ((doc.v ?? 1) >= 2) return local;
  const base = { ...LEGACY_COMMON, ...(def?.commonDefaults ?? {}) } as Record<string, any>;
  for (const k of Object.keys(local)) if (local[k] === undefined || local[k] === base[k]) delete local[k];
  return local;
}

/**
 * A snippet re-imported under different global settings should still look the
 * way it did when exported: pin those values as local overrides.
 */
export function pinExportedGlobals(def: Pick<ComponentDef, 'commonDefaults'> | undefined, local: Partial<Common>, exported: Partial<Common> | undefined, globals: Common = current): Partial<Common> {
  if (!exported) return local;
  const out: Record<string, any> = { ...local };
  const own = def?.commonDefaults ?? {};
  for (const [k, v] of Object.entries(exported)) {
    if (k in out || k in own || v === undefined) continue;
    if ((globals as any)[k] !== v) out[k] = v;
  }
  return out;
}
