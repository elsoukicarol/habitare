import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import { Button, EmptyState, ErrorState, Screen, Text } from '@/components/ui';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { formatCurrency } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { MaintainerExpensesStackParamList } from '@/navigation/types';
import { radius, shadow, useTheme } from '@/theme';

import { useExpenseList, useExpenseSummary } from '../api';
import { CategoryBreakdown } from '../components/CategoryBreakdown';
import { ExpenseRow } from '../components/ExpenseRow';

type Nav = NativeStackNavigationProp<MaintainerExpensesStackParamList, 'MaintainerExpensesList'>;

export function ExpensesListScreen() {
  const navigation = useNavigation<Nav>();
  const { colors, isDark } = useTheme();
  const user = useAuthStore(selectUser);
  const locale = user?.language ?? 'en';

  const { from, to } = useMemo(() => monthRange(), []);

  const list = useExpenseList();
  const summary = useExpenseSummary(from, to);

  const items = flattenPages(list.data?.pages);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 20 }}>
        <Button
          label={t('expenses.new')}
          size="md"
          leftIcon={<Ionicons name="add" size={18} color={colors.surface} />}
          onPress={() => navigation.navigate('MaintainerCreateExpense')}
        />
      </View>

      <View style={{ gap: 8, marginBottom: 20 }}>
        <Text variant="eyebrow">{t('expenses.thisMonth')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <Text variant="display/stat-large">
            {summary.isLoading ? '…' : formatCurrency(summary.data?.totalAmount ?? 0, locale)}
          </Text>
          {summary.data?.entryCount !== undefined ? (
            <Text variant="ui/caption">
              {t('expenses.entriesCount', { count: summary.data.entryCount })}
            </Text>
          ) : null}
        </View>
        {summary.data ? (
          <View style={{ marginTop: 6 }}>
            <CategoryBreakdown summary={summary.data} locale={locale} />
          </View>
        ) : null}
      </View>

      <Text variant="eyebrow" style={{ marginBottom: 10 }}>
        {t('expenses.title')}
      </Text>

      {list.isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('expenses.empty')}
          action={
            <Button
              label={t('expenses.new')}
              onPress={() => navigation.navigate('MaintainerCreateExpense')}
            />
          }
        />
      ) : (
        <View
          style={[
            {
              flex: 1,
              backgroundColor: colors.surface,
              borderRadius: radius.card,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.hairline,
              overflow: 'hidden',
            },
            !isDark && shadow.card,
          ]}
        >
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingBottom: 8 }}
            onEndReached={() => list.hasNextPage && list.fetchNextPage()}
            onEndReachedThreshold={0.3}
            onRefresh={() => list.refetch()}
            refreshing={list.isRefetching && !list.isFetchingNextPage}
            ItemSeparatorComponent={() => (
              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  marginLeft: 15,
                  backgroundColor: colors.hairline,
                }}
              />
            )}
            renderItem={({ item }) => <ExpenseRow expense={item} locale={locale} />}
          />
        </View>
      )}
    </Screen>
  );
}

function monthRange(): { from: string; to: string } {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { from: ymd(from), to: ymd(to) };
}

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
