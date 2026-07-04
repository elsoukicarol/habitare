import { Pressable, type PressableProps } from 'react-native';

import { MIN_TAP_TARGET, radius, useTheme } from '@/theme';

import { Text } from './Text';

export type ChipProps = Omit<PressableProps, 'children'> & {
  label: string;
  selected?: boolean;
  count?: number;
};

/**
 * Filter pill:
 *   selected   → ink background, surface text, no border
 *   unselected → surface background, hairline border, muted text
 */
export function Chip({ label, selected = false, count, style, ...rest }: ChipProps) {
  const { colors } = useTheme();
  const bg = selected ? colors.ink : colors.surface;
  const border = selected ? colors.ink : colors.hairline;
  const fg = selected ? colors.surface : colors.sub;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={4}
      // Static array style (not a function): NativeWind can drop a
      // style-as-function on Pressable, which would strip the fill/border.
      style={[
        {
          minHeight: MIN_TAP_TARGET - 8,
          paddingHorizontal: 12,
          paddingVertical: 6,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: border,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style as object,
      ]}
      {...rest}
    >
      <Text variant="ui/chip" style={{ color: fg, fontSize: 11 }}>
        {label}
        {count !== undefined ? ` · ${count}` : ''}
      </Text>
    </Pressable>
  );
}
