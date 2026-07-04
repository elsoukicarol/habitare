/**
 * Habitare design tokens.
 *
 * `palette` holds the canonical named colors of the design system. `color`
 * re-exports them and keeps a set of back-compat aliases (the old cream-era
 * token names) pointing at the new values, so every existing consumer picks
 * up the new palette without a rename. New code should prefer the canonical
 * names (canvas/surface/ink/sub/…) and the `status` / `priority` maps.
 */
const palette = {
  // Brand
  accent: '#4B45E0',
  accentSoft: '#ECEBFC',
  // Text
  ink: '#15141A',
  dark: '#100F14',
  sub: '#8B8A83',
  faint: '#B6B4AC',
  // Surfaces
  canvas: '#ECEBE6',
  surface: '#FFFFFF',
  surfaceAlt: '#F5F4F0',
  hairline: '#E7E5DE',
} as const;

/** Request lifecycle colors — each a solid (text/fill) + soft (background) pair. */
export const status = {
  open: { solid: '#C98A18', soft: '#F8EDD2' },
  acknowledged: { solid: '#2A7BC8', soft: '#DFECFA' },
  inProgress: { solid: '#0E9C93', soft: '#D5F0ED' },
  resolved: { solid: '#2E9E5B', soft: '#DCF0E2' },
} as const;

export type StatusKey = keyof typeof status;

/** Priority accent colors. */
export const priority = {
  low: '#8A9A90',
  medium: '#4B45E0',
  high: '#D97A1E',
  urgent: '#E23B3B',
} as const;

export type PriorityKey = keyof typeof priority;

export const color = {
  ...palette,

  // --- Back-compat aliases: old token names → new palette ---
  bg: palette.canvas,
  paper: palette.surface,
  paperWarm: palette.surfaceAlt,
  inkSoft: palette.ink,
  inkMute: palette.sub,
  inkFaint: palette.faint,
  line: palette.hairline,
  lineSoft: '#EFEDE7',

  // Content sitting on an always-dark band (headers/heroes). White-on-dark in
  // light mode; the dark theme supplies its near-white equivalents.
  onDark: '#FFFFFF',
  onDarkMuted: '#B6B4AC',

  // Semantic status aliases, now sourced from the status palette
  ok: status.resolved.solid,
  okSoft: status.resolved.soft,
  warn: status.open.solid,
  warnSoft: status.open.soft,
  danger: priority.urgent,
  dangerSoft: '#FBDDDD',
  info: status.acknowledged.solid,
  infoSoft: status.acknowledged.soft,
} as const;

export type ColorToken = keyof typeof color;

export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export type SpaceToken = keyof typeof space;

export const radius = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 10,
  xl: 12,
  '2xl': 14,
  '3xl': 16,
  '4xl': 20,
  '5xl': 28,
  // Semantic radii (design system)
  card: 22,
  input: 15,
  button: 16,
  pill: 999,
} as const;

export type RadiusToken = keyof typeof radius;

export const shadow = {
  // 0 8px 24px rgba(20,20,26,.06)
  card: {
    shadowColor: '#14141A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 3,
  },
  fab: {
    shadowColor: color.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 8,
  },
  phone: {
    shadowColor: color.ink,
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.18,
    shadowRadius: 40,
    elevation: 16,
  },
} as const;

export const MIN_TAP_TARGET = 44;
