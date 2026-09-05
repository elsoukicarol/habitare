import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import {
  AccentItalic,
  Card,
  CategoryBadge,
  EmptyState,
  ErrorState,
  HeroHeader,
  ListGroup,
  ListRow,
  Screen,
  StatTile,
  Text,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/store';
import { useBuildingList } from '@/features/buildings/api';
import { t } from '@/lib/i18n';
import type { MaintainerHomeStackParamList, MaintainerTabParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useRequestList } from '../api';
import { RequestCardSkeleton } from '../components/RequestCardSkeleton';
import { StatusPill } from '../components/StatusPill';

type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<MaintainerHomeStackParamList, 'MaintainerHomeIndex'>,
  BottomTabNavigationProp<MaintainerTabParamList>
>;

export function MaintainerHomeScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);

  const open = useRequestList({ status: 'OPEN', limit: 5 });
  const inProgress = useRequestList({ status: 'IN_PROGRESS', limit: 1 });
  const resolved = useRequestList({ status: 'RESOLVED', limit: 1 });
  const buildings = useBuildingList();

  const needsAckCount = open.data?.pages[0]?.pagination?.total ?? 0;
  const inProgressCount = inProgress.data?.pages[0]?.pagination?.total ?? 0;
  const pendingSignOffCount = resolved.data?.pages[0]?.pagination?.total ?? 0;
  // GET /buildings answers with a bare array (no pagination envelope), so `total` is
  // undefined and the fetched items are the only reliable count.
  const buildingList = flattenPages(buildings.data?.pages);
  const buildingCount = buildings.data?.pages[0]?.pagination?.total ?? buildingList.length;

  const firstName = user?.name.split(' ')[0] ?? '';
  const openItems = flattenPages(open.data?.pages).slice(0, 5);

  const goRequests = () =>
    navigation.navigate('MaintainerRequests', { screen: 'MaintainerRequestsList' });
  const openDetail = (id: string) =>
    navigation.navigate('MaintainerHome', {
      screen: 'MaintainerRequestDetail',
      params: { id },
    });

  return (
    <Screen edges={[]} padding={0}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <HeroHeader
          leading={
            <Text variant="eyebrow" style={{ color: colors.onDarkMuted }}>
              {t('common.appName')}
            </Text>
          }
          actions={
            <>
              <HeaderIconButton
                icon="megaphone-outline"
                accessibilityLabel={t('nav.announcements')}
                onPress={() =>
                  navigation.navigate('MaintainerHome', {
                    screen: 'MaintainerAnnouncementsList',
                  })
                }
              />
              <HeaderIconButton
                icon="notifications-outline"
                accessibilityLabel={t('nav.notifications')}
                onPress={() =>
                  navigation.navigate('MaintainerHome', {
                    screen: 'MaintainerNotificationsList',
                  })
                }
              />
            </>
          }
        >
          <View style={{ gap: 8 }}>
            <Text variant="display/hero" style={{ color: colors.onDark }}>
              {t('home.greetingPrefix')}
              <AccentItalic style={{ color: colors.onDark }}>{firstName}</AccentItalic>.
            </Text>
            <Text variant="body/lead" style={{ color: colors.onDarkMuted }}>
              {t('home.maintainerSubtitle', { count: buildingCount })}
            </Text>
          </View>
        </HeroHeader>

        <View style={{ paddingHorizontal: 20, gap: 24, marginTop: 20 }}>
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <StatTile
                  value={String(needsAckCount)}
                  label={t('home.needsAck')}
                  tone="amber"
                  icon="alert-circle-outline"
                  onPress={goRequests}
                />
              </View>
              <View style={{ flex: 1 }}>
                <StatTile
                  value={String(inProgressCount)}
                  label={t('home.inProgress')}
                  tone="blue"
                  icon="construct-outline"
                  onPress={goRequests}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <StatTile
                  value={String(pendingSignOffCount)}
                  label={t('home.pendingSignOff')}
                  tone="green"
                  icon="checkmark-done"
                  onPress={goRequests}
                />
              </View>
              <View style={{ flex: 1 }}>
                <StatTile
                  value={String(buildingCount)}
                  label={t('buildings.title')}
                  tone="teal"
                  icon="business-outline"
                />
              </View>
            </View>
          </View>

          <View style={{ gap: 12 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text variant="eyebrow">{t('home.recentOpen')}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.viewAll')}
                onPress={goRequests}
                hitSlop={8}
              >
                <Text variant="eyebrow/accent">{t('common.viewAll')}</Text>
              </Pressable>
            </View>

            {open.isLoading ? (
              <Card padded={false} style={{ paddingHorizontal: 15 }}>
                <RequestCardSkeleton />
                <RequestCardSkeleton />
                <RequestCardSkeleton />
              </Card>
            ) : open.isError ? (
              <ErrorState compact error={open.error} onRetry={() => open.refetch()} />
            ) : openItems.length === 0 ? (
              <EmptyState title={t('home.allClear')} />
            ) : (
              <ListGroup>
                {openItems.map((r) => (
                  <ListRow
                    key={r.id}
                    leading={<CategoryBadge category={r.category} size={38} />}
                    title={r.title}
                    subtitle={
                      r.building?.name ? `${r.referenceId} · ${r.building.name}` : r.referenceId
                    }
                    trailing={<StatusPill status={r.status} />}
                    onPress={() => openDetail(r.id)}
                  />
                ))}
              </ListGroup>
            )}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

function HeaderIconButton({
  icon,
  onPress,
  accessibilityLabel,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
    >
      {({ pressed }) => (
        // Layout on an inner View — NativeWind's interop drops a
        // style-as-function on a Pressable. See components/ui/Button.tsx.
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: radius.pill,
            backgroundColor: 'rgba(255, 255, 255, 0.16)',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          }}
        >
          <Ionicons name={icon} size={18} color={colors.onDark} />
        </View>
      )}
    </Pressable>
  );
}
