/**
 * Light and dark theme token sets.
 *
 * Both sets share an identical key structure — same color keys, same status
 * keys, same priority keys — so components can read `useTheme()` and stay
 * completely theme-agnostic. The light set reuses the canonical palette from
 * `tokens.ts` (design-system section 1); the dark set mirrors it structurally
 * with the section-9 values.
 *
 * In dark mode, elevation is expressed by lighter surfaces + hairline borders
 * rather than shadows — consumers should prefer `colors.surface` / `surfaceAlt`
 * steps and `colors.hairline` over drop shadows when `scheme === 'dark'`.
 */
import { color as lightColors, priority as lightPriority, status as lightStatus } from './tokens';

export type ThemeColors = Record<keyof typeof lightColors, string>;
export type ThemeStatus = Record<keyof typeof lightStatus, { solid: string; soft: string }>;
export type ThemePriority = Record<keyof typeof lightPriority, string>;

const darkPalette = {
  accent: '#7A73FF',
  accentSoft: '#211F3A',
  ink: '#F3F2EE',
  dark: '#0B0A0E',
  sub: '#9E9DA6',
  faint: '#6E6D77',
  canvas: '#100F14',
  surface: '#1A1920',
  surfaceAlt: '#232230',
  hairline: '#2C2B35',
} as const;

export const darkStatus: ThemeStatus = {
  open: { solid: '#E6B24D', soft: '#39300F' },
  acknowledged: { solid: '#5BA6E8', soft: '#152F45' },
  inProgress: { solid: '#2FC7BC', soft: '#0E322F' },
  resolved: { solid: '#4FC57E', soft: '#123626' },
};

export const darkPriority: ThemePriority = {
  low: '#9BAAA1',
  medium: '#8B84FF',
  high: '#E89A4A',
  urgent: '#F0605A',
};

export const darkColors: ThemeColors = {
  ...darkPalette,

  // Back-compat aliases: old token names → dark palette (mirrors tokens.ts)
  bg: darkPalette.canvas,
  paper: darkPalette.surface,
  paperWarm: darkPalette.surfaceAlt,
  inkSoft: darkPalette.ink,
  inkMute: darkPalette.sub,
  inkFaint: darkPalette.faint,
  line: darkPalette.hairline,
  lineSoft: '#26252F',

  // Content on an always-dark band — near-white in the dark theme too.
  onDark: '#F3F2EE',
  onDarkMuted: '#9E9DA6',

  // Semantic status aliases, sourced from the dark status palette
  ok: darkStatus.resolved.solid,
  okSoft: darkStatus.resolved.soft,
  warn: darkStatus.open.solid,
  warnSoft: darkStatus.open.soft,
  danger: darkPriority.urgent,
  dangerSoft: '#3A1614',
  info: darkStatus.acknowledged.solid,
  infoSoft: darkStatus.acknowledged.soft,
};

export const lightTheme = {
  colors: lightColors as ThemeColors,
  status: lightStatus as ThemeStatus,
  priority: lightPriority as ThemePriority,
};

export const darkTheme = {
  colors: darkColors,
  status: darkStatus,
  priority: darkPriority,
};
