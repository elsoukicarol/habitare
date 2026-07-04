import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import {
  AccentItalic,
  Button,
  Card,
  EmptyState,
  ErrorState,
  HeroHeader,
  Screen,
  Text,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/store';
import { useBuildingList } from '@/features/buildings/api';
import { t } from '@/lib/i18n';
import type { MaintainerHomeStackParamList, MaintainerTabParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useRequestList } from '../api';
import { RequestCard } from '../components/RequestCard';
import { RequestCardSkeleton } from '../components/RequestCardSkeleton';

type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<MaintainerHomeStackParamList, 'MaintainerHomeIndex'>,
  BottomTabNavigationProp<MaintainerTabParamList>
>;

export function MaintainerHomeScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const locale = user?.language ?? 'en';

  const open = useRequestList({ status: 'OPEN', limit: 5 });
  const inProgress = useRequestList({ status: 'IN_PROGRESS', limit: 1 });
  const resolved = useRequestList({ status: 'RESOLVED', limit: 1 });
  const buildings = useBuildingList();

  const needsAckCount = open.data?.pages[0]?.pagination?.total ?? 0;
  const inProgressCount = inProgress.data?.pages[0]?.pagination?.total ?? 0;
  const pendingSignOffCount = resolved.data?.pages[0]?.pagination?.total ?? 0;
  const buildingCount = buildings.data?.pages[0]?.pagination?.total ?? 0;

  const firstName = user?.name.split(' ')[0] ?? '';
  const openItems = flattenPages(open.data?.pages).slice(0, 5);

  return (
    <Screen edges={[]} padding={0}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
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
              <AccentItalic>{firstName}</AccentItalic>.
            </Text>
            <Text variant="body/lead" style={{ color: colors.onDarkMuted }}>
              {t('home.maintainerSubtitle', { count: buildingCount })}
            </Text>
          </View>
        </HeroHeader>

        <View style={{ paddingHorizontal: 20, gap: 20, marginTop: -12 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <StatCard label={t('home.needsAck')} value={needsAckCount} accent />
            <StatCard label={t('home.inProgress')} value={inProgressCount} />
            <StatCard label={t('home.pendingSignOff')} value={pendingSignOffCount} />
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
              <Button
                label={t('common.viewAll')}
                variant="ghost"
                size="md"
                onPress={() =>
                  navigation.navigate('MaintainerRequests', {
                    screen: 'MaintainerRequestsList',
                  })
                }
              />
            </View>

            {open.isLoading ? (
              <View style={{ gap: 12 }}>
                <RequestCardSkeleton />
                <RequestCardSkeleton />
              </View>
            ) : open.isError ? (
              <ErrorState compact error={open.error} onRetry={() => open.refetch()} />
            ) : openItems.length === 0 ? (
              <EmptyState title={t('home.allClear')} />
            ) : (
              openItems.map((r) => (
                <RequestCard
                  key={r.id}
                  request={r}
                  locale={locale}
                  onPress={() =>
                    navigation.navigate('MaintainerHome', {
                      screen: 'MaintainerRequestDetail',
                      params: { id: r.id },
                    })
                  }
                />
              ))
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
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: radius.pill,
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name={icon} size={18} color={colors.onDark} />
    </Pressable>
  );
}

function StatCard({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: number;
  accent?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Card
      padded
      style={{
        flex: 1,
        gap: 6,
        backgroundColor: accent ? colors.accentSoft : colors.surface,
        borderColor: accent ? colors.accentSoft : colors.hairline,
      }}
    >
      <Text variant="mono/label" style={{ color: accent ? colors.accent : colors.sub }}>
        {label}
      </Text>
      <Text variant="display/stat-medium" style={{ color: accent ? colors.accent : colors.ink }}>
        {value}
      </Text>
    </Card>
  );
}
