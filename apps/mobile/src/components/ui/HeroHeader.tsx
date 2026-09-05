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
 * Immersive Aqua-teal gradient screen header with rounded bottom corners — the
 * signature Habitare hero. Children render on the teal gradient, so use
 * `onDark` / light-colored text. The gradient deepens slightly in dark mode.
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
  const { isDark } = useTheme();
  const gradient: readonly [string, string, string] = isDark
    ? ['#0D5C84', '#0F97A6', '#12BEB6']
    : ['#0A7A8B', '#0FB5AC', '#3FD6C0'];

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
