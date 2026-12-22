/**
 * Design tokens as a typed object, for code that needs the values outside CSS
 * (canvas, charts, inline styles). Mirrors theme.css, which is the source of
 * truth for styling; tokens.test.ts fails if the two drift apart.
 */

export const colors = {
  'bg-top': '#050b1a',
  'bg-bottom': '#0a1a3a',
  'bg-glow-1': 'rgb(45 120 230 / 0.55)',
  'bg-glow-2': 'rgb(59 130 246 / 0.38)',
  'bg-glow-3': 'rgb(30 90 200 / 0.42)',
  'bg-blob-1': 'rgb(45 120 230 / 0.62)',
  'bg-blob-2': 'rgb(59 130 246 / 0.48)',
  'bg-blob-3': 'rgb(37 99 235 / 0.46)',
  'bg-blob-4': 'rgb(20 70 170 / 0.55)',
  'text-primary': '#f2f5fa',
  'text-secondary': '#9fb0c8',
  'text-soft': '#c9d6ea',
  'text-chip': '#bbd3f7',
  'text-nav': '#a9bad2',
  'text-accent': '#6aa7ff',
  'text-on-accent': '#ffffff',
  'text-on-white': '#0a1a3a',
  accent: '#4f93ff',
  'accent-blue': '#3b82f6',
  'accent-fill-primary': 'rgb(59 130 246 / 0.42)',
  'accent-fill-nav': 'rgb(59 130 246 / 0.38)',
  'hero-from': 'rgb(63 127 240 / 0.92)',
  'hero-to': 'rgb(30 79 207 / 0.88)',
  star: '#f4d58a',
  warn: '#f0b35f',
  'warn-fill': 'rgb(240 179 95 / 0.14)',
  'warn-border': 'rgb(240 179 95 / 0.3)',
  'warn-icon': '#f5c47a',
  danger: '#ff7a7a',
  'danger-text': '#ffc0c0',
  'danger-text-soft': '#ffd0d0',
  'danger-icon': '#ffb0b0',
  'danger-fill-14': 'rgb(255 122 122 / 0.14)',
  'danger-fill-16': 'rgb(255 122 122 / 0.16)',
  'danger-fill-18': 'rgb(255 122 122 / 0.18)',
  'danger-fill-20': 'rgb(255 122 122 / 0.2)',
  'danger-border-28': 'rgb(255 140 140 / 0.28)',
  'danger-border-30': 'rgb(255 140 140 / 0.3)',
  'danger-border-32': 'rgb(255 140 140 / 0.32)',
  success: '#5ee0a0',
  'success-text': '#a8f0cb',
  'success-icon': '#7ce8b4',
  'success-fill-12': 'rgb(94 224 160 / 0.12)',
  'success-fill-16': 'rgb(94 224 160 / 0.16)',
  'success-border-30': 'rgb(94 224 160 / 0.3)',
  'success-border-35': 'rgb(94 224 160 / 0.35)',
  'muted-dot': '#7c8fad',
  'info-icon': '#8db8ff',
  'cat-work': '#8fb8e8',
  'cat-health': '#f0b35f',
  'cat-personal': '#6fd3c2',
  'cat-family': '#f29bc4',
  'swatch-1': '#f2d9a4',
  'swatch-2': '#e6eef2',
  'swatch-3': '#9dbce3',
  'swatch-4': '#a58be0',
  'swatch-5': '#d99a97',
  'swatch-ring-gap': '#0b1a36',
  'swatch-ring': '#f2f5fa',
  'spotify-green': '#1ed760',
  'cover-sky': '#f6b48f',
  'cover-sky-2': '#c9637a',
  'cover-sea': '#3e8c9a',
  'cover-sea-2': '#1f4e6b',
  'cover-sun': '#ffe9b8',
  'white-a025': 'rgb(255 255 255 / 0.025)',
  'white-a05': 'rgb(255 255 255 / 0.05)',
  'white-a06': 'rgb(255 255 255 / 0.06)',
  'white-a07': 'rgb(255 255 255 / 0.07)',
  'white-a08': 'rgb(255 255 255 / 0.08)',
  'white-a10': 'rgb(255 255 255 / 0.1)',
  'white-a12': 'rgb(255 255 255 / 0.12)',
  'white-a14': 'rgb(255 255 255 / 0.14)',
  'white-a16': 'rgb(255 255 255 / 0.16)',
  'white-a18': 'rgb(255 255 255 / 0.18)',
  'white-a20': 'rgb(255 255 255 / 0.2)',
  'white-a25': 'rgb(255 255 255 / 0.25)',
  'white-a28': 'rgb(255 255 255 / 0.28)',
  'white-a30': 'rgb(255 255 255 / 0.3)',
  'white-a75': 'rgb(255 255 255 / 0.75)',
  'white-a85': 'rgb(255 255 255 / 0.85)',
  'white-a88': 'rgb(255 255 255 / 0.88)',
  'white-a90': 'rgb(255 255 255 / 0.9)',
  'ink-a50': 'rgb(5 11 26 / 0.5)',
  'ink-a55': 'rgb(5 11 26 / 0.55)',
  'weather-sun': '#ffd25a',
  'weather-sun-hot': '#ff9f43',
  'weather-moon': '#f4e7b8',
  'weather-cloud': '#d5deec',
  'weather-cloud-2': '#c5d3e6',
  'weather-cloud-storm': '#8e9cb8',
  'weather-drop': '#6ab0ff',
  'weather-fog-1': '#c9d3e2',
  'weather-fog-2': '#d5deea',
  'weather-night-cloud': '#9fb0cc',
  'weather-bolt': '#ffd25a',
} as const;

export const fonts = {
  sans: "'Geist Variable', Inter, sans-serif",
  mono: "'Geist Mono Variable', ui-monospace, Menlo, monospace",
} as const;

/** Type scale. `lineHeight` and `letterSpacing` are CSS values; `normal` means the font default. */
export const text = {
  'display-clock': {
    size: '64px',
    lineHeight: '64px',
    letterSpacing: '-1.92px',
    fontWeight: '500',
  },
  'display-temp': {
    size: '64px',
    lineHeight: '64px',
    letterSpacing: '-1.92px',
    fontWeight: '300',
  },
  'heading-greeting': {
    size: '36px',
    lineHeight: '39.6px',
    letterSpacing: '-0.72px',
    fontWeight: '600',
  },
  'title-card': {
    size: '22px',
    lineHeight: '28px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'title-track': {
    size: '22px',
    lineHeight: '25.3px',
    letterSpacing: '-0.44px',
    fontWeight: '600',
  },
  'title-state-xl': {
    size: '20px',
    lineHeight: '26px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'hero-title': {
    size: '20px',
    lineHeight: '24px',
    letterSpacing: '-0.08px',
    fontWeight: '700',
  },
  'title-state': {
    size: '19px',
    lineHeight: '25px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'title-state-sm': {
    size: '18px',
    lineHeight: '23px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'subtitle-strong': {
    size: '16px',
    lineHeight: '21px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'value-hour': {
    size: '16px',
    lineHeight: '21px',
    letterSpacing: '-0.08px',
    fontWeight: '500',
  },
  'body-lg-strong': {
    size: '15px',
    lineHeight: '19px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'body-lg-medium': {
    size: '15px',
    lineHeight: '19px',
    letterSpacing: '-0.08px',
    fontWeight: '500',
  },
  'event-name': {
    size: '15px',
    lineHeight: '18.75px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'task-text': {
    size: '15px',
    lineHeight: '18px',
    letterSpacing: '-0.08px',
    fontWeight: '500',
  },
  body: {
    size: '14px',
    lineHeight: '18px',
    letterSpacing: '-0.08px',
    fontWeight: '400',
  },
  'body-strong': {
    size: '14px',
    lineHeight: '18px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'body-state': {
    size: '14px',
    lineHeight: '19.6px',
    letterSpacing: '-0.08px',
    fontWeight: '400',
  },
  'nav-label': {
    size: '14px',
    lineHeight: 'normal',
    letterSpacing: 'normal',
    fontWeight: '500',
  },
  caption: {
    size: '13px',
    lineHeight: '17px',
    letterSpacing: '-0.08px',
    fontWeight: '400',
  },
  'caption-strong': {
    size: '13px',
    lineHeight: '17px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  'caption-state': {
    size: '13px',
    lineHeight: '18.2px',
    letterSpacing: '-0.08px',
    fontWeight: '400',
  },
  button: {
    size: '13px',
    lineHeight: '36px',
    letterSpacing: 'normal',
    fontWeight: '600',
  },
  'meta-sm': {
    size: '12px',
    lineHeight: '16px',
    letterSpacing: '-0.08px',
    fontWeight: '400',
  },
  'hour-label': {
    size: '12px',
    lineHeight: '16px',
    letterSpacing: '-0.08px',
    fontWeight: '500',
  },
  chip: {
    size: '12px',
    lineHeight: '26px',
    letterSpacing: '-0.08px',
    fontWeight: '500',
  },
  badge: {
    size: '12px',
    lineHeight: '26px',
    letterSpacing: '-0.08px',
    fontWeight: '600',
  },
  eyebrow: {
    size: '11px',
    lineHeight: '14px',
    letterSpacing: '1.54px',
    fontWeight: '600',
  },
  'eyebrow-hero': {
    size: '11px',
    lineHeight: '14px',
    letterSpacing: '1.32px',
    fontWeight: '700',
  },
} as const;

export const radius = {
  pill: '999px',
  circle: '50%',
  nav: '30px',
  card: '28px',
  hero: '22px',
  'nav-item': '20px',
  button: '18px',
  'toggle-lg': '16px',
  tile: '14px',
  'toggle-sm': '13px',
  highlight: '12px',
  checkbox: '8px',
  track: '3px',
  bar: '2px',
} as const;

/** No external shadows (no elevation): only inner rings and selection rings. */
export const shadow = {
  'ring-inset': 'inset 0 0 0 1px rgb(255 255 255 / 0.18)',
  'swatch-ring-default': 'inset 0 0 0 1px rgb(255 255 255 / 0.2)',
  'swatch-ring-selected': '0 0 0 2px #0b1a36, 0 0 0 4px #f2f5fa',
} as const;

/** Spacing scale in px (1 Tailwind unit = 1px). */
export const spacing = [2, 4, 6, 7, 8, 10, 12, 14, 16, 18, 20, 22, 28, 32] as const;

export const screen = { width: 1280, height: 800 } as const;

/** Minimum touch target in px (CONTRIBUTING). */
export const touchTarget = 56;

export const tokens = {
  colors,
  fonts,
  text,
  radius,
  shadow,
  spacing,
  screen,
  touchTarget,
} as const;

export type ColorToken = keyof typeof colors;
export type TextToken = keyof typeof text;
export type RadiusToken = keyof typeof radius;
