/**
 * Light and dark theme token sets.
 *
 * Both sets share an identical key structure — same color keys, same status
 * keys, same priority keys — so components can read `useTheme()` and stay
 * completely theme-agnostic. The light set reuses the canonical palette from
 * `tokens.ts` (design-system section 1); the dark set mirrors it structurally.
 *
 * In dark mode, elevation is expressed by lighter surfaces + hairline borders
 * (and Liquid Glass), rather than shadows — consumers should prefer
 * `colors.surface` / `surfaceAlt` steps and `colors.hairline` over drop shadows
 * when `scheme === 'dark'`.
 */
import { color as lightColors, priority as lightPriority, status as lightStatus } from './tokens';

export type ThemeColors = Record<keyof typeof lightColors, string>;
export type ThemeStatus = Record<keyof typeof lightStatus, { solid: string; soft: string }>;
export type ThemePriority = Record<keyof typeof lightPriority, string>;

const darkPalette = {
  accent: '#2AD3C8',
  accentSoft: '#123A36',
  ink: '#F4F6FA',
  dark: '#05070B',
  sub: '#B7C1D0',
  faint: '#808D9F',
  canvas: '#0B0F16',
  surface: '#161C27',
  surfaceAlt: '#1D2430',
  hairline: '#28303C',
} as const;

export const darkStatus: ThemeStatus = {
  open: { solid: '#5B9BFF', soft: '#12233B' },
  acknowledged: { solid: '#9A8CFF', soft: '#221E3C' },
  inProgress: { solid: '#FFB020', soft: '#3A2A0C' },
  resolved: { solid: '#35C98A', soft: '#0E3325' },
};

export const darkPriority: ThemePriority = {
  low: '#8B98AB',
  medium: '#5B9BFF',
  high: '#FFB020',
  urgent: '#FF6B6B',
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
  lineSoft: '#222A36',

  // Content on an always-dark band — near-white in the dark theme too.
  onDark: '#F4F6FA',
  onDarkMuted: '#B7C1D0',

  // Semantic status tones (ok/warn/danger/info) — explicit, brighter for dark.
  ok: '#35C98A',
  okSoft: '#0E3325',
  warn: '#FFB020',
  warnSoft: '#3A2A0C',
  danger: darkPriority.urgent,
  dangerSoft: '#3A1616',
  info: '#5B9BFF',
  infoSoft: '#12233B',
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
