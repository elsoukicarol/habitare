import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { CategoryBadge, Text } from '@/components/ui';
import { formatDate } from '@/lib/date';
import { formatCurrency } from '@/lib/format';
import { MIN_TAP_TARGET, useTheme } from '@/theme';

import type { ExpenseListItem } from '../types';

export function ExpenseRow({
  expense,
  onPress,
  locale = 'en',
}: {
  expense: ExpenseListItem;
  onPress?: () => void;
  locale?: 'es' | 'en';
}) {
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
      <CategoryBadge category={expense.category} size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="ui/label-strong" numberOfLines={1}>
          {expense.description}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
          <Text variant="mono/label">{formatDate(expense.date, 'PP', locale)}</Text>
          {expense.building ? (
            <Text variant="ui/tiny" numberOfLines={1} style={{ flexShrink: 1 }}>
              {expense.building.name}
            </Text>
          ) : null}
        </View>
      </View>
      <Text variant="mono/data" style={{ color: colors.danger, fontSize: 14, lineHeight: 18 }}>
        -{formatCurrency(expense.amount, locale)}
      </Text>
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.faint} /> : null}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={expense.description}
    >
      {({ pressed }) => (
        // Press opacity on an inner View — NativeWind's interop drops a
        // style-as-function on a Pressable. See components/ui/Button.tsx.
        <View style={{ opacity: pressed ? 0.6 : 1 }}>{body}</View>
      )}
    </Pressable>
  );
}
