import { LinearGradient } from 'expo-linear-gradient';
import { View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, useTheme } from '@/theme';

export type HeroHeaderProps = ViewProps & {
  /** Right-aligned actions row (bell, avatar, settings…). */
  actions?: React.ReactNode;
  /** Left slot of the top row; defaults to nothing. */
  leading?: React.ReactNode;
  /** Extra content below the main children (stats row, search bar…). */
  footer?: React.ReactNode;
};

/**
 * Dark gradient screen header with rounded bottom corners. It stays dark in
 * both themes: in light mode the ink/near-black gradient pops against the
 * canvas; in dark mode an elevated surface gradient reads as a raised header.
 * Children render on the dark header, so use `surface`/light-colored text.
 */
export function HeroHeader({
  actions,
  leading,
  footer,
  children,
  style,
  ...rest
}: HeroHeaderProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const gradient: [string, string] = isDark
    ? [colors.surfaceAlt, colors.surface]
    : [colors.ink, colors.dark];

  return (
    <LinearGradient
      colors={gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.9, y: 1.2 }}
      style={[
        {
          paddingTop: insets.top + 8,
          paddingBottom: 24,
          paddingHorizontal: 20,
          borderBottomLeftRadius: radius['5xl'],
          borderBottomRightRadius: radius['5xl'],
          gap: 16,
        },
        style,
      ]}
      {...rest}
    >
      {leading || actions ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 36,
          }}
        >
          <View>{leading}</View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>{actions}</View>
        </View>
      ) : null}
      {children}
      {footer}
    </LinearGradient>
  );
}
