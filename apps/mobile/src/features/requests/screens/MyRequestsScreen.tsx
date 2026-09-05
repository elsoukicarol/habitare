import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import {
  Button,
  Card,
  CategoryBadge,
  Chip,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
} from '@/components/ui';
import { t } from '@/lib/i18n';
import type { TenantRequestsStackParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useRequestList } from '../api';
import { RequestCardSkeletonList } from '../components/RequestCardSkeleton';
import { StatusPill } from '../components/StatusPill';
import { REQUEST_STATUS, type RequestListItem, type RequestStatus } from '../types';

type Nav = NativeStackNavigationProp<TenantRequestsStackParamList, 'TenantRequestsList'>;

export function MyRequestsScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const [statusFilter, setStatusFilter] = useState<RequestStatus | null>(null);

  const list = useRequestList(statusFilter ? { status: statusFilter } : {});
  const items = flattenPages(list.data?.pages);

  const subtitleFor = (r: RequestListItem) =>
    r.building?.name ? `${r.referenceId} · ${r.building.name}` : r.referenceId;

  return (
    <Screen>
      {/* Title comes from the native nav bar. The primary "New request" entry
          point lives in the floating nav "+"; the empty state keeps a
          contextual CTA for first-time users. */}
      <FlatList
        data={REQUEST_STATUS}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s}
        contentContainerStyle={{ gap: 8, paddingVertical: 4, paddingRight: 20 }}
        style={{ marginHorizontal: -20, paddingHorizontal: 20, marginBottom: 16, flexGrow: 0 }}
        ListHeaderComponent={
          <Chip
            label={t('requests.filterAll')}
            selected={statusFilter === null}
            onPress={() => setStatusFilter(null)}
          />
        }
        renderItem={({ item: s }) => (
          <Chip
            label={t(`requests.status.${s}`)}
            selected={statusFilter === s}
            onPress={() => setStatusFilter(s)}
          />
        )}
      />

      {list.isLoading ? (
        <Card padded={false} style={{ paddingHorizontal: 15 }}>
          <RequestCardSkeletonList />
        </Card>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('requests.empty')}
          action={
            <Button
              label={t('requests.new')}
              variant="accent"
              onPress={() => navigation.navigate('TenantSubmitRequest')}
            />
          }
        />
      ) : (
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surface,
            borderRadius: radius.card,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.hairline,
            overflow: 'hidden',
          }}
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
            renderItem={({ item }) => (
              <ListRow
                leading={<CategoryBadge category={item.category} size={38} />}
                title={item.title}
                subtitle={subtitleFor(item)}
                trailing={<StatusPill status={item.status} />}
                onPress={() => navigation.navigate('TenantRequestDetail', { id: item.id })}
              />
            )}
            ListFooterComponent={
              list.isFetchingNextPage ? (
                <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                  <ActivityIndicator color={colors.sub} />
                </View>
              ) : null
            }
          />
        </View>
      )}
    </Screen>
  );
}
