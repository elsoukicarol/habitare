import { Ionicons } from '@expo/vector-icons';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { MIN_TAP_TARGET, radius, shadow, useTheme } from '@/theme';

import { Text } from './Text';

export type ListGroupProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * An iOS-style grouped list: one surface holding rows separated by inset
 * hairlines. Prefer this over one card per item — it's the anti-card-spam
 * container for related rows.
 */
export function ListGroup({ children, style }: ListGroupProps) {
  const { colors, isDark } = useTheme();
  const rows = Children.toArray(children);
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.card,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.hairline,
          overflow: 'hidden',
        },
        !isDark && shadow.card,
        style,
      ]}
    >
      {rows.map((row, i) => (
        <View key={`row-${i}`}>
          {i > 0 ? (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                marginLeft: 15,
                backgroundColor: colors.hairline,
              }}
            />
          ) : null}
          {row}
        </View>
      ))}
    </View>
  );
}

export type ListRowProps = {
  title: string;
  subtitle?: string;
  /** Leading slot — a CategoryBadge, icon tile or avatar. */
  leading?: ReactNode;
  /** Trailing slot — an amount, pill or control. */
  trailing?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
};

/** A single row for `ListGroup`. */
export function ListRow({ title, subtitle, leading, trailing, chevron, onPress }: ListRowProps) {
  const { colors } = useTheme();
  const body = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 15,
        paddingVertical: 12,
        minHeight: MIN_TAP_TARGET,
      }}
    >
      {leading}
      <View style={{ flex: 1 }}>
        <Text variant="ui/label-strong" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="body/small" numberOfLines={1} style={{ marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.faint} /> : null}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}>
      {({ pressed }) => (
        // Press opacity on an inner View — NativeWind's interop drops a
        // style-as-function on a Pressable. See components/ui/Button.tsx.
        <View style={{ opacity: pressed ? 0.6 : 1 }}>{body}</View>
      )}
    </Pressable>
  );
}
