import { useEffect, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { ChevronDown } from 'lucide-react';
import { PALETTE, colorName } from '../../theme/theme';
import { cx } from '../ui';

const AUTO_BG = 'bg-[linear-gradient(135deg,#fff_45%,#a1a1aa_45%,#a1a1aa_55%,#fff_55%)]';
const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

/**
 * The full palette: SFU core colours, the SIAT colours, then a 50–900 ramp per hue.
 * Shared by colour fields and the rich-text colour button.
 */
export function PaletteGrid({ value, onPick, onAuto, autoLabel = 'Auto' }: {
  value: string; onPick: (v: string) => void; onAuto?: () => void; autoLabel?: string;
}) {
  const v = value.toLowerCase();
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  const named = PALETTE.filter((g) => !g.ramps);
  const ramps = PALETTE.filter((g) => g.ramps);

  const sw = (c: { name: string; value: string }, cls: string) => (
    <button key={c.name} type="button" title={`${c.name} · ${c.value}`} aria-label={c.name} aria-pressed={v === c.value.toLowerCase()}
      onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(c.value)}
      className={cx(cls, 'border border-black/10 transition hover:z-10 hover:scale-110 focus-visible:outline-2 focus-visible:outline-sky-600', v === c.value.toLowerCase() && 'z-10 ring-2 ring-sky-500 ring-offset-1')}
      style={{ background: c.value }} />
  );

  return (
    <div className="w-[17.5rem] space-y-3">
      {onAuto && (
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onAuto} aria-pressed={!value}
          className={cx('flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-xs font-medium', !value ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50')}>
          <span className={cx('size-4 rounded border border-black/10', AUTO_BG)} />{autoLabel}
        </button>
      )}
      {named.map((g) => (
        <div key={g.group}>
          <div className="mb-1 text-[10px] font-semibold tracking-wide text-zinc-400 uppercase">{g.group}</div>
          <div className="flex flex-wrap gap-1">{g.colors.map((c) => sw(c, 'size-6 rounded-md'))}</div>
        </div>
      ))}
      <div>
        <div className="mb-1 text-[10px] font-semibold tracking-wide text-zinc-400 uppercase">Tints &amp; shades</div>
        <div className="space-y-0.5">
          {ramps.map((g) => (
            <div key={g.group} className="flex items-center gap-1.5">
              <span className="w-14 shrink-0 truncate text-[10px] text-zinc-500">{g.group}</span>
              <div className="flex flex-1 overflow-hidden rounded">{g.colors.map((c) => sw(c, 'relative h-5 flex-1 border-0'))}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-t border-zinc-100 pt-3">
        <label className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md border border-black/10 bg-[conic-gradient(red,yellow,lime,aqua,blue,magenta,red)]" title="Any colour">
          <input type="color" value={isHex(value) ? value : '#cc0633'} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
        <input aria-label="Hex colour" value={hex} placeholder="#2b4162" spellCheck={false}
          onChange={(e) => { setHex(e.target.value); const h = e.target.value.trim(); if (isHex(h)) onPick(h.toLowerCase()); else if (isHex(`#${h}`)) onPick(`#${h}`.toLowerCase()); }}
          className="min-w-0 flex-1 rounded-md border border-zinc-200 px-2 py-1 font-mono text-xs outline-none focus:border-sky-500" />
      </div>
    </div>
  );
}

/** Colour field: a compact trigger that opens the palette. */
export function ColorPicker({ id, value, onChange, allowAuto, autoLabel = 'Auto', autoColor }: {
  id?: string; value: string; onChange: (v: string) => void; allowAuto?: boolean; autoLabel?: string;
  /** The colour "Auto" currently resolves to, shown in the trigger. */
  autoColor?: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = value || autoColor || '';
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button id={id} type="button"
          className="flex w-full items-center gap-2 rounded-md border border-zinc-200 bg-white px-1.5 py-1 text-left text-sm text-zinc-800 transition hover:border-zinc-300 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none">
          <span className={cx('size-6 shrink-0 rounded border border-black/10', !shown && AUTO_BG)} style={shown ? { background: shown } : undefined} />
          <span className="min-w-0 flex-1 truncate">{value ? colorName(value) : autoLabel}</span>
          {!value && autoColor && <span className="truncate text-[11px] text-zinc-400">{colorName(autoColor)}</span>}
          <ChevronDown className="size-3.5 shrink-0 text-zinc-400" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="start" sideOffset={4} collisionPadding={12} className="z-50 rounded-lg border border-zinc-200 bg-white p-3 shadow-xl">
          <PaletteGrid value={value} onPick={onChange} onAuto={allowAuto ? () => { onChange(''); setOpen(false); } : undefined} autoLabel={autoLabel} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
