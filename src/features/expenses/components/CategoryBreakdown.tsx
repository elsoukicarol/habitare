import { View } from 'react-native';

import { CategoryBadge, Text } from '@/components/ui';
import { formatCurrency } from '@/lib/format';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import type { ExpenseSummary } from '../types';

export function CategoryBreakdown({
  summary,
  locale = 'en',
}: {
  summary: ExpenseSummary;
  locale?: 'es' | 'en';
}) {
  const { colors } = useTheme();
  const entries = [...summary.byCategory].sort((a, b) => b.amount - a.amount);
  const max = Math.max(...entries.map((e) => e.amount), 1);

  if (entries.length === 0) return null;

  return (
    <View style={{ gap: 14 }}>
      <Text variant="eyebrow">{t('expenses.byCategory')}</Text>
      {entries.map((entry) => (
        <View key={entry.category} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <CategoryBadge category={entry.category} size={30} />
          <View style={{ flex: 1, gap: 6 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text variant="ui/label">{t(`requests.category.${entry.category}`)}</Text>
              <Text variant="mono/data" style={{ color: colors.ink }}>
                {formatCurrency(entry.amount, locale)}
              </Text>
            </View>
            <View
              style={{
                height: 6,
                backgroundColor: colors.lineSoft,
                borderRadius: radius.pill,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${(entry.amount / max) * 100}%`,
                  height: '100%',
                  backgroundColor: colors.accent,
                  borderRadius: radius.pill,
                }}
              />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
