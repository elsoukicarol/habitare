import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FlatList, StyleSheet, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import { Button, EmptyState, ErrorState, Screen } from '@/components/ui';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { t } from '@/lib/i18n';
import type { MaintainerHomeStackParamList } from '@/navigation/types';
import { radius, shadow, useTheme } from '@/theme';

import { useAnnouncementList } from '../api';
import { AnnouncementCard } from '../components/AnnouncementCard';
import { AnnouncementCardSkeletonList } from '../components/AnnouncementCardSkeleton';

type Nav = NativeStackNavigationProp<MaintainerHomeStackParamList, 'MaintainerAnnouncementsList'>;

export function MaintainerAnnouncementsScreen() {
  const navigation = useNavigation<Nav>();
  const { colors, isDark } = useTheme();
  const user = useAuthStore(selectUser);
  const list = useAnnouncementList();
  const items = flattenPages(list.data?.pages);

  const goCreate = () => navigation.navigate('MaintainerCreateAnnouncement');

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 20 }}>
        <Button
          label={t('announcements.new')}
          variant="accent"
          size="md"
          leftIcon={<Ionicons name="add" size={16} color={colors.surface} />}
          onPress={goCreate}
        />
      </View>

      {list.isLoading ? (
        <AnnouncementCardSkeletonList />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('announcements.empty')}
          action={<Button label={t('announcements.new')} variant="accent" onPress={goCreate} />}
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
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 8 }}
            ItemSeparatorComponent={() => (
              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  marginLeft: 15,
                  backgroundColor: colors.hairline,
                }}
              />
            )}
            onRefresh={() => list.refetch()}
            refreshing={list.isRefetching}
            renderItem={({ item }) => (
              <AnnouncementCard
                announcement={item}
                locale={user?.language ?? 'en'}
                onPress={() => navigation.navigate('MaintainerAnnouncementDetail', { id: item.id })}
              />
            )}
          />
        </View>
      )}
    </Screen>
  );
}
