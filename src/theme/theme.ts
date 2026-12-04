import type { Common } from '../lib/types';

/** SFU brand palette (communicators-toolkit + CLF4 CSS variables). */
export const SFU = {
  red: '#cc0633',
  darkRed: '#a6192e',
  black: '#000000',
  white: '#ffffff',
  charcoal: '#414042',
  grey: '#54585a',
  midGrey: '#6d6f71',
  lightGrey: '#e6e7e8',
  paleGrey: '#f5f5f5',
  focus: '#0b78e6',
} as const;

/** SIAT extended palette. Intense Cherry is SFU Red. */
export const SIAT = {
  cherry: '#cc0633',
  sandy: '#fa9f42',
  yale: '#2b4162',
  emerald: '#0b6e4f',
  alabaster: '#e0e0e2',
} as const;

export interface Swatch { name: string; value: string }

/* ---------- colour maths (sRGB hex only) ---------- */
function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Mix two hex colours; t = 0 → a, t = 1 → b. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a), y = rgb(b);
  if (!x || !y) return a;
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

/** WCAG relative luminance (0–1). Non-hex values count as white. */
export function luminance(hex: string): number {
  const c = rgb(hex);
  if (!c) return 1;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** 50…900 ramp around a base colour (500). */
const STEPS: [string, number][] = [['50', 0.92], ['100', 0.8], ['200', 0.62], ['300', 0.4], ['500', 0], ['700', -0.28], ['900', -0.55]];
function ramp(name: string, base: string): Swatch[] {
  return STEPS.map(([step, t]) => ({
    name: `${name} ${step}`,
    value: t === 0 ? base : t > 0 ? mix(base, '#ffffff', t) : mix(base, '#000000', -t),
  }));
}

/** Everything the colour pickers offer, grouped. */
export const PALETTE: { group: string; ramps?: boolean; colors: Swatch[] }[] = [
  {
    group: 'SFU',
    colors: [
      { name: 'SFU Red', value: SFU.red },
      { name: 'Dark Red', value: SFU.darkRed },
      { name: 'Charcoal', value: SFU.charcoal },
      { name: 'Grey', value: SFU.grey },
      { name: 'Mid Grey', value: SFU.midGrey },
      { name: 'Light Grey', value: SFU.lightGrey },
      { name: 'Pale Grey', value: SFU.paleGrey },
      { name: 'Black', value: SFU.black },
      { name: 'White', value: SFU.white },
    ],
  },
  {
    group: 'SIAT',
    colors: [
      { name: 'Sandy Brown', value: SIAT.sandy },
      { name: 'Yale Blue', value: SIAT.yale },
      { name: 'Dark Emerald', value: SIAT.emerald },
      { name: 'Alabaster Grey', value: SIAT.alabaster },
    ],
  },
  ...([['Cherry', SIAT.cherry], ['Sandy', SIAT.sandy], ['Yale', SIAT.yale], ['Emerald', SIAT.emerald], ['Alabaster', SIAT.alabaster], ['Charcoal', SFU.charcoal]] as const)
    .map(([n, v]) => ({ group: n, ramps: true, colors: ramp(n, v) })),
];

/** Flat list of every named swatch. */
export const SWATCHES: Swatch[] = PALETTE.flatMap((g) => g.colors);

export function colorName(value: string): string {
  const v = value.toLowerCase();
  return SWATCHES.find((s) => s.value.toLowerCase() === v)?.name ?? value;
}

export interface Theme {
  /** Page-level background behind the component ('transparent' = inherit page). */
  bg: string;
  /** Cards, panels. */
  surface: string;
  /** Alternate subtle surface (stripes, inactive tabs). */
  surfaceAlt: string;
  text: string;
  heading: string;
  muted: string;
  border: string;
  accent: string;
  /** Text colour on top of the accent colour. */
  onAccent: string;
  link: string;
  font: string;
  radius: number;
  radiusSm: number;
  /** Corner radius for chips, pills and tags: square with SFU corners, fully round at M/L. */
  pill: string;
  shadow: string;
  shadowHover: string;
  dark: boolean;
}

interface ThemePreset {
  name: string;
  bg: string; surface: string; surfaceAlt: string;
  text: string; heading: string; muted: string; border: string;
  accent: string; onAccent: string; link: string; dark: boolean;
}

export const THEMES: Record<string, ThemePreset> = {
  light: {
    name: 'SFU Light', bg: 'transparent', surface: '#ffffff', surfaceAlt: SFU.paleGrey,
    text: '#1a1a1a', heading: SFU.charcoal, muted: SFU.midGrey, border: SFU.lightGrey,
    accent: SFU.red, onAccent: '#ffffff', link: SFU.darkRed, dark: false,
  },
  grey: {
    name: 'Pale Grey', bg: SFU.paleGrey, surface: '#ffffff', surfaceAlt: '#ececec',
    text: '#1a1a1a', heading: SFU.charcoal, muted: SFU.midGrey, border: '#dcdddf',
    accent: SFU.darkRed, onAccent: '#ffffff', link: SFU.darkRed, dark: false,
  },
  red: {
    name: 'SFU Red', bg: SFU.darkRed, surface: '#b51f36', surfaceAlt: '#8f1426',
    text: '#ffffff', heading: '#ffffff', muted: '#f3d3d9', border: 'rgba(255,255,255,.28)',
    accent: '#ffffff', onAccent: SFU.darkRed, link: '#ffffff', dark: true,
  },
  charcoal: {
    name: 'Charcoal', bg: '#2b2a2c', surface: SFU.charcoal, surfaceAlt: '#353436',
    text: '#f2f2f2', heading: '#ffffff', muted: '#b9babc', border: 'rgba(255,255,255,.16)',
    accent: '#ff3d5e', onAccent: '#ffffff', link: '#ff8fa1', dark: true,
  },
  yale: {
    name: 'Yale Blue', bg: SIAT.yale, surface: mix(SIAT.yale, '#ffffff', 0.1), surfaceAlt: mix(SIAT.yale, '#000000', 0.18),
    text: '#f2f4f7', heading: '#ffffff', muted: '#c3cbd7', border: 'rgba(255,255,255,.18)',
    accent: SIAT.sandy, onAccent: '#000000', link: mix(SIAT.sandy, '#ffffff', 0.3), dark: true,
  },
  emerald: {
    name: 'Dark Emerald', bg: SIAT.emerald, surface: mix(SIAT.emerald, '#ffffff', 0.1), surfaceAlt: mix(SIAT.emerald, '#000000', 0.18),
    text: '#f1f7f4', heading: '#ffffff', muted: '#c4ddd3', border: 'rgba(255,255,255,.2)',
    accent: '#ffffff', onAccent: SIAT.emerald, link: '#ffffff', dark: true,
  },
  sandy: {
    name: 'Sandy', bg: SIAT.sandy, surface: '#ffffff', surfaceAlt: mix(SIAT.sandy, '#ffffff', 0.35),
    text: '#1a1a1a', heading: '#000000', muted: '#4d3a26', border: 'rgba(0,0,0,.16)',
    accent: SIAT.yale, onAccent: '#ffffff', link: SIAT.yale, dark: false,
  },
  alabaster: {
    name: 'Alabaster', bg: SIAT.alabaster, surface: '#ffffff', surfaceAlt: mix(SIAT.alabaster, '#000000', 0.06),
    text: '#1a1a1a', heading: SFU.charcoal, muted: SFU.grey, border: '#c9c9cd',
    accent: SFU.red, onAccent: '#ffffff', link: SFU.darkRed, dark: false,
  },
  minimal: {
    name: 'Minimal', bg: 'transparent', surface: 'transparent', surfaceAlt: SFU.paleGrey,
    text: '#000000', heading: '#000000', muted: SFU.grey, border: '#cfd0d2',
    accent: '#000000', onAccent: '#ffffff', link: '#000000', dark: false,
  },
};

const FONTS: Record<Common['font'], string> = {
  sfu: 'November, Arial, sans-serif',
  arial: 'Arial, Helvetica, sans-serif',
  serif: "Georgia, 'Times New Roman', serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
};

const RADII = { none: [0, 0], sm: [4, 2], md: [8, 4], lg: [16, 8] } as const;
const PILLS: Record<string, string> = { none: '0', sm: '4px', md: '999px', lg: '999px' };
const SHADOWS = {
  none: ['none', 'none'],
  sm: ['0 1px 3px rgba(0,0,0,.12)', '0 4px 12px rgba(0,0,0,.16)'],
  md: ['0 4px 14px rgba(0,0,0,.12)', '0 10px 28px rgba(0,0,0,.18)'],
  lg: ['0 12px 32px rgba(0,0,0,.16)', '0 18px 44px rgba(0,0,0,.24)'],
} as const;

/** Pick black or white text for a given background colour. */
export function contrastText(hex: string): string {
  if (!rgb(hex)) return '#ffffff';
  return luminance(hex) > 0.45 ? '#000000' : '#ffffff';
}

/** Theme colours re-derived for a custom background colour. */
function onBackground(p: ThemePreset, bg: string): ThemePreset {
  const dark = luminance(bg) < 0.36;
  const base = dark
    ? {
      surface: mix(bg, '#ffffff', 0.1), surfaceAlt: mix(bg, '#000000', 0.18),
      text: mix(bg, '#ffffff', 0.94), heading: '#ffffff', muted: mix(bg, '#ffffff', 0.74), border: 'rgba(255,255,255,.2)',
    }
    : {
      surface: '#ffffff', surfaceAlt: mix(bg, '#000000', 0.06),
      text: '#1a1a1a', heading: luminance(bg) > 0.6 ? SFU.charcoal : '#000000', muted: mix(bg, '#000000', 0.62), border: 'rgba(0,0,0,.14)',
    };
  // Keep the theme's accent and link colours only if they still read on the new background.
  const pick = (min: number, ...c: string[]) => c.find((x) => rgb(x) && contrastRatio(x, bg) >= min) ?? (dark ? '#ffffff' : '#000000');
  const accent = dark ? pick(3, p.accent, SIAT.sandy, '#ffffff') : pick(3, p.accent, SFU.red, SFU.darkRed, SIAT.yale);
  const link = dark ? pick(4.5, p.link, '#ffffff') : pick(4.5, p.link, SFU.darkRed, SIAT.yale);
  return {
    ...p, ...base, bg, dark,
    accent, onAccent: accent === p.accent ? p.onAccent : contrastText(accent),
    link,
  };
}

export function resolveTheme(common: Common): Theme {
  let p = THEMES[common.theme] ?? THEMES.light;
  if (common.background && rgb(common.background)) p = onBackground(p, common.background);
  const accent = common.accent || p.accent;
  // A custom accent becomes the link colour when it is readable on the background.
  const pageBg = rgb(p.bg) ? p.bg : '#ffffff';
  const accentLinks = !!common.accent && !!rgb(common.accent) && contrastRatio(common.accent, pageBg) >= 4.5;
  const [radius, radiusSm] = RADII[common.radius] ?? RADII.none;
  const [shadow, shadowHover] = SHADOWS[common.shadow] ?? SHADOWS.sm;
  return {
    bg: p.bg, surface: p.surface, surfaceAlt: p.surfaceAlt,
    text: p.text, heading: p.heading, muted: p.muted, border: p.border,
    accent,
    onAccent: common.accent ? contrastText(common.accent) : p.onAccent,
    link: accentLinks ? common.accent : p.link,
    font: FONTS[common.font] ?? FONTS.sfu,
    radius, radiusSm, pill: PILLS[common.radius] ?? '0', shadow, shadowHover, dark: p.dark,
  };
}

/**
 * SFU house defaults. These seed the global settings; each component inherits
 * the globals unless a value is set on the component itself. sfu.ca uses square
 * corners (CLF4 buttons and cards are border-radius:0).
 */
export const DEFAULT_COMMON: Common = {
  theme: 'light',
  accent: '',
  background: '',
  font: 'sfu',
  textSize: 'md',
  radius: 'none',
  shadow: 'sm',
  maxWidth: 'full',
  spaceY: 'sm',
  entrance: 'none',
  duration: 600,
  delay: 0,
  stagger: 80,
  easing: 'smooth',
  hover: 'none',
  ariaLabel: '',
};

/** Defaults before global settings existed (v1 docs stored every value). Used to migrate them. */
export const LEGACY_COMMON: Common = { ...DEFAULT_COMMON, radius: 'md' };
