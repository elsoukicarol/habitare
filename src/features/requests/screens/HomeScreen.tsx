import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { flattenPages } from '@/api/envelope';
import { AccentItalic, Button, Card, EmptyState, ErrorState, Text } from '@/components/ui';
import { useAuthStore } from '@/features/auth/store';
import { timeAgo } from '@/lib/date';
import { t } from '@/lib/i18n';
import type { TenantHomeStackParamList, TenantTabParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useRequestList } from '../api';
import { ProgressRail } from '../components/ProgressRail';
import { RequestCard } from '../components/RequestCard';
import { RequestCardSkeleton } from '../components/RequestCardSkeleton';
import { StatusPill } from '../components/StatusPill';

type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<TenantHomeStackParamList, 'TenantHomeIndex'>,
  BottomTabNavigationProp<TenantTabParamList>
>;

const ACTIVE_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'];

export function TenantHomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const locale = user?.language ?? 'en';

  const recent = useRequestList({ limit: 5 });
  const items = flattenPages(recent.data?.pages);
  const active = items.filter((r) => ACTIVE_STATUSES.includes(r.status));
  const activeRequest = active[0];

  const firstName = user?.name.split(' ')[0] ?? '';

  const openDetail = (id: string) =>
    navigation.navigate('TenantHome', {
      screen: 'TenantRequestDetail',
      params: { id },
    });

  return (
    <View style={{ flex: 1, backgroundColor: colors.dark }}>
      {/* Compact dark header: brand + actions, like the reference nav strip. */}
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingBottom: 20,
          paddingHorizontal: 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: radius.md,
              backgroundColor: colors.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="home" size={14} color={colors.onDark} />
          </View>
          <Text variant="title/app" style={{ color: colors.onDark }}>
            {t('common.appName')}
          </Text>
        </View>
        <HeaderIconButton
          icon="notifications-outline"
          accessibilityLabel={t('nav.notifications')}
          onPress={() => navigation.navigate('TenantNotificationsList')}
        />
      </View>

      {/* Light sheet rising over the dark header. */}
      <ScrollView
        style={{
          flex: 1,
          backgroundColor: colors.canvas,
          borderTopLeftRadius: radius['5xl'],
          borderTopRightRadius: radius['5xl'],
        }}
        contentContainerStyle={{ padding: 20, paddingTop: 24, paddingBottom: 32, gap: 22 }}
      >
        <View>
          <Text variant="display/hero">
            {t('home.sheetHelloPrefix')}
            {firstName}, <AccentItalic>{t('home.sheetHelloItalic')}</AccentItalic>
          </Text>
          <Text variant="display/hero" style={{ color: colors.sub }}>
            {t('home.sheetTagline')}
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12 }}
          style={{ marginHorizontal: -20, paddingHorizontal: 20 }}
        >
          <QuickActionCard
            badge={t('home.quickReportBadge')}
            badgeBg={colors.accentSoft}
            badgeFg={colors.accent}
            title={t('home.quickReportTitle')}
            onPress={() => navigation.navigate('TenantRequests', { screen: 'TenantSubmitRequest' })}
          />
          <QuickActionCard
            badge={t('home.quickUpdatesBadge')}
            badgeBg={colors.okSoft}
            badgeFg={colors.ok}
            title={t('home.quickUpdatesTitle')}
            onPress={() =>
              navigation.navigate('TenantAnnouncements', {
                screen: 'TenantAnnouncementsList',
              })
            }
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.viewAll')}
            onPress={() => navigation.navigate('TenantRequests', { screen: 'TenantRequestsList' })}
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
          >
            <Card
              style={{
                width: 72,
                minHeight: 118,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="arrow-forward" size={22} color={colors.ink} />
            </Card>
          </Pressable>
        </ScrollView>

        <View style={{ gap: 12 }}>
          <SectionHeader
            title={t('home.activeRequests')}
            onSeeAll={() => navigation.navigate('TenantRequests', { screen: 'TenantRequestsList' })}
          />

          {recent.isLoading ? (
            <View style={{ gap: 12 }}>
              <RequestCardSkeleton />
              <RequestCardSkeleton />
            </View>
          ) : recent.isError ? (
            <ErrorState compact error={recent.error} onRetry={() => recent.refetch()} />
          ) : !activeRequest ? (
            <EmptyState
              title={t('requests.empty')}
              action={
                <Button
                  label={t('requests.new')}
                  onPress={() =>
                    navigation.navigate('TenantRequests', { screen: 'TenantSubmitRequest' })
                  }
                />
              }
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => openDetail(activeRequest.id)}
              style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
            >
              <Card style={{ gap: 12, padding: 18 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <Text variant="display/card-title" numberOfLines={1} style={{ flex: 1 }}>
                    {activeRequest.title}
                  </Text>
                  <StatusPill status={activeRequest.status} />
                </View>
                <Text variant="ui/caption" style={{ color: colors.sub }}>
                  {activeRequest.referenceId} · {t(`requests.category.${activeRequest.category}`)} ·{' '}
                  {timeAgo(activeRequest.createdAt, locale)}
                </Text>
                <ProgressRail status={activeRequest.status} />
              </Card>
            </Pressable>
          )}
        </View>

        {items.length > 0 ? (
          <View style={{ gap: 4 }}>
            <SectionHeader
              title={t('requests.title')}
              onSeeAll={() =>
                navigation.navigate('TenantRequests', { screen: 'TenantRequestsList' })
              }
            />
            <Card padded={false} style={{ paddingHorizontal: 16 }}>
              {items.slice(0, 3).map((item, i, arr) => (
                <RequestCard
                  key={item.id}
                  request={item}
                  locale={locale}
                  showBottomBorder={i < arr.length - 1}
                  onPress={() => openDetail(item.id)}
                />
              ))}
            </Card>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function SectionHeader({ title, onSeeAll }: { title: string; onSeeAll: () => void }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <Text variant="display/card-title">{title}</Text>
      <Pressable accessibilityRole="button" onPress={onSeeAll} hitSlop={8}>
        <Text variant="ui/label" style={{ color: colors.accent }}>
          {t('common.viewAll')}
        </Text>
      </Pressable>
    </View>
  );
}

function QuickActionCard({
  badge,
  badgeBg,
  badgeFg,
  title,
  onPress,
}: {
  badge: string;
  badgeBg: string;
  badgeFg: string;
  title: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card style={{ width: 168, minHeight: 118, gap: 8, padding: 16 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <View
            style={{
              backgroundColor: badgeBg,
              borderRadius: radius.pill,
              paddingHorizontal: 8,
              paddingVertical: 3,
            }}
          >
            <Text variant="ui/pill" style={{ color: badgeFg }}>
              {badge}
            </Text>
          </View>
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: radius.pill,
              backgroundColor: colors.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name="arrow-up-outline"
              size={13}
              color={colors.ink}
              style={{ transform: [{ rotate: '45deg' }] }}
            />
          </View>
        </View>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Text variant="ui/label-strong">{title}</Text>
        </View>
      </Card>
    </Pressable>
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
