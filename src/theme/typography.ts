import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Platform, type TextStyle } from 'react-native';

import ClashDisplayBold from '../../assets/fonts/ClashDisplay-Bold.ttf';
import ClashDisplaySemibold from '../../assets/fonts/ClashDisplay-Semibold.ttf';

// Display face: Clash Display (600 semibold / 700 bold), bundled locally in assets/fonts.
const DISPLAY = 'ClashDisplay';
const DISPLAY_BOLD = 'ClashDisplay-Bold';
// Body / UI face: Inter (400 / 500 / 600).
const INTER = 'Inter';
const INTER_MEDIUM = 'Inter-Medium';
const INTER_SEMIBOLD = 'Inter-SemiBold';
// IDs / timestamps use the platform monospace face (no bundled font needed).
const MONO = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
}) as string;

// Headings share a tight tracking per the design system.
const DISPLAY_TRACKING = -0.5;

export const FONT_ASSETS = {
  [DISPLAY]: ClashDisplaySemibold,
  [DISPLAY_BOLD]: ClashDisplayBold,
  [INTER]: Inter_400Regular,
  [INTER_MEDIUM]: Inter_500Medium,
  [INTER_SEMIBOLD]: Inter_600SemiBold,
} as const;

/**
 * Typography tokens carry font, size, spacing and transform — but NOT color.
 * Color is resolved at render time from the active theme by the `Text`
 * component, using each variant's semantic role (see `variantColorRole`), so
 * type stays theme-agnostic and dark mode "just works".
 */
export const typography = {
  'display/hero': {
    fontFamily: DISPLAY,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: DISPLAY_TRACKING,
  },
  'display/section': {
    fontFamily: DISPLAY,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: DISPLAY_TRACKING,
  },
  'display/greeting': {
    fontFamily: DISPLAY,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: DISPLAY_TRACKING,
  },
  'display/screen-title': {
    fontFamily: DISPLAY,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: DISPLAY_TRACKING,
  },
  'display/card-title': {
    fontFamily: DISPLAY,
    fontSize: 18,
    lineHeight: 20,
    letterSpacing: DISPLAY_TRACKING,
  },
  'display/stat-large': {
    fontFamily: DISPLAY,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: DISPLAY_TRACKING,
  },
  'display/stat-medium': {
    fontFamily: DISPLAY,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: DISPLAY_TRACKING,
  },
  'display/stat-small': {
    fontFamily: DISPLAY,
    fontSize: 20,
    lineHeight: 22,
    letterSpacing: DISPLAY_TRACKING,
  },
  'title/app': {
    fontFamily: DISPLAY,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: DISPLAY_TRACKING,
  },
  'body/lead': {
    fontFamily: INTER,
    fontSize: 18,
    lineHeight: 26,
  },
  'body/default': {
    fontFamily: INTER,
    fontSize: 15,
    lineHeight: 20,
  },
  'body/small': {
    fontFamily: INTER,
    fontSize: 13,
    lineHeight: 17,
  },
  'ui/label-strong': {
    fontFamily: INTER_SEMIBOLD,
    fontSize: 14,
    lineHeight: 18,
  },
  'ui/label': {
    fontFamily: INTER_MEDIUM,
    fontSize: 13,
    lineHeight: 17,
  },
  'ui/button': {
    fontFamily: INTER_SEMIBOLD,
    fontSize: 15,
    lineHeight: 18,
    letterSpacing: 0.1,
  },
  'ui/chip': {
    fontFamily: INTER_MEDIUM,
    fontSize: 13,
    lineHeight: 14,
  },
  'ui/pill': {
    fontFamily: INTER_MEDIUM,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.2,
  },
  'ui/tab': {
    fontFamily: INTER_MEDIUM,
    fontSize: 11,
    lineHeight: 14,
  },
  'ui/caption': {
    fontFamily: INTER_MEDIUM,
    fontSize: 12,
    lineHeight: 16,
  },
  'ui/tiny': {
    fontFamily: INTER_MEDIUM,
    fontSize: 11,
    lineHeight: 14,
  },
  eyebrow: {
    fontFamily: INTER_SEMIBOLD,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  'eyebrow/accent': {
    fontFamily: INTER_SEMIBOLD,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  'mono/data': {
    fontFamily: MONO,
    fontSize: 11,
    lineHeight: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  'mono/label': {
    fontFamily: MONO,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  'mono/tag': {
    fontFamily: MONO,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
} satisfies Record<string, TextStyle>;

export type TypographyToken = keyof typeof typography;

/** Semantic text-color role each variant resolves to against the active theme. */
export type TextColorRole = 'ink' | 'sub' | 'faint' | 'accent';

export const variantColorRole: Record<TypographyToken, TextColorRole> = {
  'display/hero': 'ink',
  'display/section': 'ink',
  'display/greeting': 'ink',
  'display/screen-title': 'ink',
  'display/card-title': 'ink',
  'display/stat-large': 'ink',
  'display/stat-medium': 'ink',
  'display/stat-small': 'ink',
  'title/app': 'ink',
  'body/lead': 'ink',
  'body/default': 'ink',
  'body/small': 'sub',
  'ui/label-strong': 'ink',
  'ui/label': 'ink',
  'ui/button': 'ink',
  'ui/chip': 'ink',
  'ui/pill': 'ink',
  'ui/tab': 'sub',
  'ui/caption': 'sub',
  'ui/tiny': 'faint',
  eyebrow: 'sub',
  'eyebrow/accent': 'accent',
  'mono/data': 'sub',
  'mono/label': 'sub',
  'mono/tag': 'faint',
};

// Emphasis token used inside display headings — font only; the accent color is
// applied by the `AccentItalic` component from the active theme.
export const accentItalicStyle: TextStyle = {
  fontFamily: DISPLAY_BOLD,
  letterSpacing: DISPLAY_TRACKING,
};
