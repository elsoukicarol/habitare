import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import {
  AccentItalic,
  Card,
  CategoryBadge,
  Chip,
  EmptyState,
  ErrorState,
  ListRow,
  PickerSheet,
  Screen,
  Text,
} from '@/components/ui';
import { useBuildingList } from '@/features/buildings/api';
import { t } from '@/lib/i18n';
import type { MaintainerRequestsStackParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useRequestList } from '../api';
import { RequestCardSkeletonList } from '../components/RequestCardSkeleton';
import { StatusPill } from '../components/StatusPill';
import type { RequestListItem, RequestStatus } from '../types';

type Nav = NativeStackNavigationProp<MaintainerRequestsStackParamList, 'MaintainerRequestsList'>;

type StatusFilter = 'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
const STATUS_FILTERS: StatusFilter[] = ['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'];

export function MaintainerRequestsScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [buildingId, setBuildingId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const buildings = useBuildingList();
  const buildingList = useMemo(() => flattenPages(buildings.data?.pages), [buildings.data]);

  const apiStatus: RequestStatus | undefined = statusFilter === 'ALL' ? undefined : statusFilter;

  const list = useRequestList({
    ...(apiStatus ? { status: apiStatus } : {}),
    ...(buildingId ? { buildingId } : {}),
  });
  const items = flattenPages(list.data?.pages);

  const allCount = useAllCount(buildingId);
  const { openCount, inProgressCount } = useHeroCounts(buildingId);
  const buildingCount = buildings.data?.pages[0]?.pagination?.total ?? buildingList.length;

  const selectedBuilding = buildingList.find((b) => b.id === buildingId);
  const buildingOptions = useMemo(
    () => [
      { value: 'ALL', label: t('requests.allBuildings') },
      ...buildingList.map((b) => ({ value: b.id, label: b.name })),
    ],
    [buildingList],
  );

  const subtitleFor = (r: RequestListItem) =>
    r.building?.name ? `${r.referenceId} · ${r.building.name}` : r.referenceId;

  return (
    <Screen edges={['top']} padding={0}>
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, gap: 8 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 8 }}>
            <Text variant="eyebrow">
              {selectedBuilding
                ? t('requests.heroEyebrowBuilding', {
                    building: selectedBuilding.name.toUpperCase(),
                  })
                : t('requests.heroEyebrow', { count: buildingCount })}
            </Text>
            <Text variant="display/section">
              <AccentItalic>{pad(openCount)}</AccentItalic>
              {t('requests.heroCounts', { inProgress: pad(inProgressCount) })}
            </Text>
          </View>
          <FilterButton onPress={() => setSheetOpen(true)} filterActive={buildingId !== null} />
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: 16,
        }}
      >
        {STATUS_FILTERS.map((s) => (
          <Chip
            key={s}
            label={s === 'ALL' ? t('requests.filterAll') : t(`requests.status.${s}`)}
            count={s === 'ALL' ? allCount : undefined}
            selected={statusFilter === s}
            onPress={() => setStatusFilter(s)}
          />
        ))}
      </View>

      {list.isLoading ? (
        <Card padded={false} style={{ marginHorizontal: 20, paddingHorizontal: 15 }}>
          <RequestCardSkeletonList />
        </Card>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={t('requests.emptyMaintainer')} />
      ) : (
        <View
          style={{
            flex: 1,
            marginHorizontal: 20,
            marginBottom: 12,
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
                onPress={() => navigation.navigate('MaintainerRequestDetail', { id: item.id })}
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

      <PickerSheet
        visible={sheetOpen}
        title={t('requests.filterByBuilding')}
        options={buildingOptions}
        selectedValue={buildingId ?? 'ALL'}
        onSelect={(v) => {
          setBuildingId(v === 'ALL' ? null : v);
          setSheetOpen(false);
        }}
        onCancel={() => setSheetOpen(false)}
      />
    </Screen>
  );
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

function FilterButton({ onPress, filterActive }: { onPress: () => void; filterActive: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('requests.filter')}
      hitSlop={8}
      style={{
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: filterActive ? colors.accent : colors.surfaceAlt,
        borderRadius: radius.pill,
      }}
    >
      <Ionicons
        name="options-outline"
        size={18}
        color={filterActive ? colors.surface : colors.ink}
      />
    </Pressable>
  );
}

function useHeroCounts(buildingId: string | null) {
  const openList = useRequestList({
    status: 'OPEN',
    limit: 1,
    ...(buildingId ? { buildingId } : {}),
  });
  const inProgressList = useRequestList({
    status: 'IN_PROGRESS',
    limit: 1,
    ...(buildingId ? { buildingId } : {}),
  });

  return {
    openCount: openList.data?.pages[0]?.pagination?.total ?? 0,
    inProgressCount: inProgressList.data?.pages[0]?.pagination?.total ?? 0,
  };
}

function useAllCount(buildingId: string | null) {
  const all = useRequestList({
    limit: 1,
    ...(buildingId ? { buildingId } : {}),
  });
  return all.data?.pages[0]?.pagination?.total ?? 0;
}
