/**
 * Habitare design tokens.
 *
 * `palette` holds the canonical named colors of the design system. `color`
 * re-exports them and keeps a set of back-compat aliases (the old cream-era
 * token names) pointing at the new values, so every existing consumer picks
 * up the new palette without a rename. New code should prefer the canonical
 * names (canvas/surface/ink/sub/…) and the `status` / `priority` maps.
 *
 * v2 direction: modern + professional, iOS 26 Liquid Glass. Aqua-teal accent
 * used sparingly, cool-slate neutrals, generous rounding. Light + dark are
 * both first-class.
 */
const palette = {
  // Brand — Aqua teal (used sparingly: primary action / active / hero gradient)
  accent: '#0FB5AC',
  accentSoft: '#DCFAF6',
  // Text — cool slate
  ink: '#131924',
  dark: '#0B0F16',
  sub: '#4B586B',
  faint: '#7A8698',
  // Surfaces — cool slate
  canvas: '#E7EBF2',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F6FA',
  hairline: '#E5E9F0',
} as const;

/**
 * Request lifecycle colors — each a solid (text/fill) + soft (background) pair.
 * Distinct from the Aqua accent: with teal as the brand, the whole blue→green
 * range stays free for status. open=info-blue, acknowledged=violet,
 * inProgress=amber, resolved=green.
 */
export const status = {
  open: { solid: '#2E77F0', soft: '#E4EEFF' },
  acknowledged: { solid: '#7C6BF2', soft: '#EBE8FE' },
  inProgress: { solid: '#F0960E', soft: '#FDEFD8' },
  resolved: { solid: '#21A366', soft: '#DCF3E7' },
} as const;

export type StatusKey = keyof typeof status;

/** Priority accent colors — calm escalation from neutral to red. */
export const priority = {
  low: '#6E7A8C',
  medium: '#2E77F0',
  high: '#F0960E',
  urgent: '#EF4B4B',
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
  lineSoft: '#EEF1F6',

  // Content sitting on an always-dark band (headers/heroes). White-on-dark in
  // light mode; the dark theme supplies its near-white equivalents.
  onDark: '#FFFFFF',
  onDarkMuted: '#B7C1D0',

  // Semantic status tones (ok/warn/danger/info) — set explicitly so they keep
  // their meaning (green/amber/red/blue) independent of the lifecycle hues above.
  ok: '#21A366',
  okSoft: '#DCF3E7',
  warn: '#F0960E',
  warnSoft: '#FDEFD8',
  danger: priority.urgent,
  dangerSoft: '#FBE0E0',
  info: '#2E77F0',
  infoSoft: '#E4EEFF',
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

/**
 * Radius scale. The design system uses four working values: surfaces 20,
 * inner elements 14, hero blocks 28, and full pills. The named scale
 * (xs…5xl) maps onto that; the semantic keys (card/input/button/pill) are
 * what components should prefer.
 */
export const radius = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 12,
  xl: 14,
  '2xl': 16,
  '3xl': 18,
  '4xl': 20,
  '5xl': 28,
  // Semantic radii (design system)
  card: 20,
  input: 14,
  button: 999,
  pill: 999,
} as const;

export type RadiusToken = keyof typeof radius;

export const shadow = {
  // Soft, cool, low-contrast — depth comes from Liquid Glass, not heavy shadow.
  card: {
    shadowColor: '#0B0F16',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 3,
  },
  fab: {
    shadowColor: color.accent,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 16,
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
