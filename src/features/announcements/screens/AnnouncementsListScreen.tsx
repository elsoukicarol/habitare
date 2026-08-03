import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import { EmptyState, ErrorState, Screen } from '@/components/ui';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { t } from '@/lib/i18n';
import type { TenantAnnouncementsStackParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useAnnouncementList } from '../api';
import { AnnouncementCard } from '../components/AnnouncementCard';
import { AnnouncementCardSkeletonList } from '../components/AnnouncementCardSkeleton';

type Nav = NativeStackNavigationProp<TenantAnnouncementsStackParamList, 'TenantAnnouncementsList'>;

export function AnnouncementsListScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const user = useAuthStore(selectUser);
  const list = useAnnouncementList();
  const items = flattenPages(list.data?.pages);

  return (
    <Screen>
      {list.isLoading ? (
        <AnnouncementCardSkeletonList />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={t('announcements.empty')} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          style={{ flex: 1 }}
          contentContainerStyle={{
            backgroundColor: colors.surface,
            borderRadius: radius.card,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.hairline,
            overflow: 'hidden',
          }}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                marginLeft: 15,
                backgroundColor: colors.hairline,
              }}
            />
          )}
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          onEndReachedThreshold={0.3}
          onRefresh={() => list.refetch()}
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          renderItem={({ item }) => (
            <AnnouncementCard
              announcement={item}
              locale={user?.language ?? 'en'}
              onPress={() => navigation.navigate('TenantAnnouncementDetail', { id: item.id })}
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
      )}
    </Screen>
  );
}
