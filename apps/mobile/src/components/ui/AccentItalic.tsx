import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { accentItalicStyle, useTheme } from '@/theme';

/**
 * Renders the single emphasized + accent-colored word/glyph that anchors a
 * hero. Per the Habitare design system: exactly one per hero — never two.
 * The accent color comes from the active theme.
 */
export function AccentItalic({ style, ...rest }: RNTextProps) {
  const { colors } = useTheme();
  return <RNText style={[accentItalicStyle, { color: colors.accent }, style]} {...rest} />;
}
