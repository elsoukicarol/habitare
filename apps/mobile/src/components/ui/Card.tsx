import { View, type ViewProps } from 'react-native';

import { radius, shadow, useTheme } from '@/theme';

export type CardProps = ViewProps & {
  padded?: boolean;
  elevated?: boolean;
};

export function Card({ padded = true, elevated = true, style, ...rest }: CardProps) {
  const { colors, isDark } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius['4xl'],
          borderWidth: 1,
          borderColor: colors.hairline,
          padding: padded ? 16 : 0,
        },
        // In dark mode, elevation reads from the lighter surface + hairline
        // border rather than a drop shadow.
        elevated && !isDark ? shadow.card : undefined,
        style,
      ]}
      {...rest}
    />
  );
}
