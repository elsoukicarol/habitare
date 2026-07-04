import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { typography, useTheme, variantColorRole, type TypographyToken } from '@/theme';

export type TextProps = RNTextProps & {
  variant?: TypographyToken;
};

/**
 * Themed text. Font/size/spacing come from the `typography` token; the color is
 * resolved from the active theme via the variant's semantic role, so any
 * explicit `style={{ color }}` still wins.
 */
export function Text({ variant = 'body/default', style, ...rest }: TextProps) {
  const { colors } = useTheme();
  const color = colors[variantColorRole[variant]];
  return <RNText style={[typography[variant], { color }, style]} {...rest} />;
}
