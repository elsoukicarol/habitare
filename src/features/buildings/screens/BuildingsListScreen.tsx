import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import { EmptyState, ErrorState, Screen } from '@/components/ui';
import { t } from '@/lib/i18n';
import type { MaintainerBuildingsStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme';

import { useBuildingList } from '../api';
import { BuildingCard } from '../components/BuildingCard';

type Nav = NativeStackNavigationProp<MaintainerBuildingsStackParamList, 'MaintainerBuildingsList'>;

export function BuildingsListScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const list = useBuildingList();
  const items = flattenPages(list.data?.pages);

  return (
    <Screen>
      {list.isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={t('buildings.empty')} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ gap: 12, paddingBottom: 40 }}
          onRefresh={() => list.refetch()}
          refreshing={list.isRefetching}
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          onEndReachedThreshold={0.3}
          renderItem={({ item }) => (
            <BuildingCard
              building={item}
              onPress={() => navigation.navigate('MaintainerBuildingDetail', { id: item.id })}
            />
          )}
        />
      )}
    </Screen>
  );
}
