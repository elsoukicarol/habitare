import { Ionicons } from '@expo/vector-icons';
import { Pressable, type ViewStyle } from 'react-native';

import { radius, shadow, useTheme } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export type FABProps = {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  tone?: 'accent' | 'ink';
  style?: ViewStyle;
};

/**
 * Floating action button. Bottom-right of a screen, above the tab bar.
 * `tone="accent"` uses the brand indigo for primary CTAs (create request,
 * invite, etc.); `tone="ink"` is the subtler high-contrast variant.
 */
export function FAB({ icon, onPress, accessibilityLabel, tone = 'accent', style }: FABProps) {
  const { colors } = useTheme();
  const bg = tone === 'accent' ? colors.accent : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      // Static array style (not a function) — NativeWind can drop a
      // style-as-function on Pressable, which would strip the fill/position.
      style={[
        {
          position: 'absolute',
          right: 20,
          bottom: 20,
          width: 56,
          height: 56,
          borderRadius: radius.pill,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        },
        shadow.fab,
        style,
      ]}
    >
      <Ionicons name={icon} size={26} color={colors.surface} />
    </Pressable>
  );
}
