import * as Dialog from '@radix-ui/react-dialog';
import { X, RotateCcw, Globe } from 'lucide-react';
import { useStore } from '../store';
import { COMMON_MOTION_FIELDS, COMMON_STYLE_FIELDS } from '../lib/commonFields';
import { DEFAULT_COMMON } from '../theme/theme';
import { CommonFieldGroup } from './inspector/Fields';
import { Help } from './ui';

/** Global settings: what every component uses unless it sets its own value. Non-modal so the preview stays live. */
export function GlobalSettings() {
  const open = useStore((s) => s.ui.globalsOpen);
  const setUi = useStore((s) => s.setUi);
  const globals = useStore((s) => s.globals);
  const resetGlobals = useStore((s) => s.resetGlobals);
  const changed = Object.keys(DEFAULT_COMMON).filter((k) => (globals as any)[k] !== (DEFAULT_COMMON as any)[k]).length;

  return (
    <Dialog.Root open={open} onOpenChange={(o) => setUi({ globalsOpen: o })} modal={false}>
      <Dialog.Portal>
        <Dialog.Content onInteractOutside={(e) => e.preventDefault()}
          className="fixed inset-x-2 bottom-2 z-50 flex max-h-[80dvh] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl sm:inset-x-auto sm:top-14 sm:right-3 sm:bottom-auto sm:max-h-[calc(100dvh-4.5rem)] sm:w-80">
          <div className="flex items-center gap-2 border-b border-zinc-200 px-4 py-3">
            <Globe className="size-4 text-zinc-500" />
            <Dialog.Title className="text-sm font-semibold text-zinc-900">Global settings</Dialog.Title>
            <Help side="bottom">Every component uses these unless it sets its own value. Values set on a component show in blue, with a "Global" button to undo them. Exports include the values in effect when you export.</Help>
            <Dialog.Description className="sr-only">Shared theme and motion settings for all components.</Dialog.Description>
            <Dialog.Close className="ml-auto rounded-md p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Close"><X className="size-4" /></Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4">
            <section>
              <div className="mb-3 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">Style</div>
              <CommonFieldGroup fields={COMMON_STYLE_FIELDS} scope="global" />
            </section>
            <section>
              <div className="mb-3 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">Motion</div>
              <CommonFieldGroup fields={COMMON_MOTION_FIELDS} scope="global" />
            </section>
          </div>
          <div className="flex items-center border-t border-zinc-200 px-4 py-2.5">
            <button type="button" disabled={!changed} onClick={resetGlobals}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:hover:bg-transparent">
              <RotateCcw className="size-3.5" />SFU defaults
            </button>
            {changed > 0 && <span className="ml-auto text-[11px] text-zinc-400">{changed} changed</span>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
