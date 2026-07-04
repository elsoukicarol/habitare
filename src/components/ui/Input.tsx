import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useState } from 'react';
import { Pressable, TextInput, type TextInputProps, View } from 'react-native';

import { radius, typography, useTheme, type TypographyToken } from '@/theme';

import { Text } from './Text';

export type InputProps = TextInputProps & {
  label?: string;
  /** Typography for the label; the default eyebrow renders muted uppercase. */
  labelVariant?: TypographyToken;
  error?: string;
  hint?: string;
  /** Renders `icon` when given, otherwise the text label. */
  rightAction?: {
    label: string;
    icon?: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    accessibilityLabel?: string;
  };
};

export const Input = forwardRef<TextInput, InputProps>(function Input(
  {
    label,
    labelVariant = 'eyebrow',
    error,
    hint,
    rightAction,
    style,
    onFocus,
    onBlur,
    multiline,
    ...rest
  },
  ref,
) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = error ? colors.danger : focused ? colors.ink : colors.hairline;

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text
          variant={labelVariant}
          style={{ color: labelVariant === 'eyebrow' ? colors.sub : colors.ink }}
        >
          {label}
        </Text>
      ) : null}

      <View
        style={{
          flexDirection: multiline ? 'column' : 'row',
          alignItems: multiline ? 'stretch' : 'center',
          backgroundColor: colors.surfaceAlt,
          borderWidth: 1,
          borderColor,
          borderRadius: radius['3xl'],
          paddingHorizontal: 16,
          minHeight: 52,
        }}
      >
        <TextInput
          ref={ref}
          multiline={multiline}
          style={[
            typography['body/default'],
            { flex: 1, color: colors.ink, paddingVertical: 12 },
            style,
          ]}
          placeholderTextColor={colors.faint}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {rightAction ? (
          <Pressable
            onPress={rightAction.onPress}
            accessibilityRole="button"
            accessibilityLabel={rightAction.accessibilityLabel ?? rightAction.label}
            hitSlop={8}
            style={{ paddingLeft: 8, minHeight: 44, justifyContent: 'center' }}
          >
            {rightAction.icon ? (
              <Ionicons name={rightAction.icon} size={18} color={colors.sub} />
            ) : (
              <Text variant="ui/label" style={{ color: colors.sub }}>
                {rightAction.label}
              </Text>
            )}
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text variant="ui/caption" style={{ color: colors.danger }}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="ui/caption">{hint}</Text>
      ) : null}
    </View>
  );
});
