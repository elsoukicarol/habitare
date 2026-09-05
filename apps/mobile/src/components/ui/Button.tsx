import { ActivityIndicator, Pressable, type PressableProps, View } from 'react-native';

import { MIN_TAP_TARGET, radius, typography, useTheme, type ThemeColors } from '@/theme';

import { Text } from './Text';

type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

export type ButtonProps = Omit<PressableProps, 'children'> & {
  label: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
};

const sizePad: Record<Size, { v: number; h: number; font: number }> = {
  md: { v: 12, h: 20, font: 14 },
  lg: { v: 16, h: 26, font: 15 },
};

function variantColors(colors: ThemeColors) {
  return {
    bg: {
      primary: colors.ink,
      accent: colors.accent,
      secondary: colors.surface,
      ghost: 'transparent',
      danger: colors.danger,
    } as Record<Variant, string>,
    border: {
      primary: colors.ink,
      accent: colors.accent,
      secondary: colors.ink,
      ghost: 'transparent',
      danger: colors.danger,
    } as Record<Variant, string>,
    // Secondary is an outline button — without a strong border its surface fill
    // disappears against the canvas background.
    borderWidth: {
      primary: 0,
      accent: 0,
      secondary: 1.5,
      ghost: 0,
      danger: 0,
    } as Record<Variant, number>,
    text: {
      primary: colors.surface,
      accent: colors.surface,
      secondary: colors.ink,
      ghost: colors.accent,
      danger: colors.surface,
    } as Record<Variant, string>,
  };
}

export function Button({
  label,
  variant = 'primary',
  size = 'lg',
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  fullWidth = false,
  style,
  accessibilityLabel,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const v = variantColors(colors);
  const isDisabled = disabled || loading;
  const pad = sizePad[size];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      hitSlop={8}
      style={[
        { alignSelf: fullWidth ? 'stretch' : 'flex-start', opacity: isDisabled ? 0.5 : 1 },
        style as object,
      ]}
      {...rest}
    >
      {({ pressed }) => (
        // The fill/border lives on this inner View (a plain object style) so it
        // always paints — Pressable's style-as-function can drop backgroundColor
        // under NativeWind, which silently made dark buttons blend into the bg.
        <View
          style={{
            minHeight: MIN_TAP_TARGET,
            paddingVertical: pad.v,
            paddingHorizontal: pad.h,
            backgroundColor: v.bg[variant],
            borderRadius: radius.pill,
            borderWidth: v.borderWidth[variant],
            borderColor: v.border[variant],
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 8,
            opacity: pressed ? 0.85 : 1,
          }}
        >
          {loading ? (
            <ActivityIndicator color={v.text[variant]} />
          ) : (
            <>
              {leftIcon ? <View>{leftIcon}</View> : null}
              <Text
                style={[typography['ui/button'], { color: v.text[variant], fontSize: pad.font }]}
              >
                {label}
              </Text>
              {rightIcon ? <View>{rightIcon}</View> : null}
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}
