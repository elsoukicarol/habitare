import { Ionicons } from '@expo/vector-icons';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import { Button, EmptyState, ErrorState, ListRow, Screen, Text } from '@/components/ui';
import { selectRole, useAuthStore } from '@/features/auth/store';
import { timeAgo } from '@/lib/date';
import { t } from '@/lib/i18n';
import type { RootStackParamList } from '@/navigation/types';
import { radius, shadow, space, useTheme } from '@/theme';

import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotificationList } from '../api';
import { resolveDeepLink } from '../deepLinkResolver';
import type { Notification } from '../types';

type Tone = 'accent' | 'info' | 'warn' | 'ok' | 'neutral';

/** Presentational icon + tone for a notification, keyed off its type/deep link. */
function typeVisual(n: Notification): { icon: keyof typeof Ionicons.glyphMap; tone: Tone } {
  const key = (n.type ?? '').toLowerCase();
  const link = n.deepLink ?? undefined;
  if (key.includes('announce') || link?.announcementId) {
    return { icon: 'megaphone-outline', tone: 'info' };
  }
  if (key.includes('proposal') || key.includes('schedule') || link?.proposalId) {
    return { icon: 'calendar-outline', tone: 'accent' };
  }
  if (key.includes('request') || key.includes('maintenance') || link?.requestId) {
    return { icon: 'construct-outline', tone: 'warn' };
  }
  if (key.includes('invit')) {
    return { icon: 'mail-outline', tone: 'accent' };
  }
  if (key.includes('expense') || key.includes('payment')) {
    return { icon: 'cash-outline', tone: 'ok' };
  }
  return { icon: 'notifications-outline', tone: 'neutral' };
}

export function NotificationsScreen() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { colors, isDark } = useTheme();
  const role = useAuthStore(selectRole);
  const list = useNotificationList();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const items = flattenPages(list.data?.pages);
  const unread = items.some((n) => !n.isRead);

  const handlePress = (n: Notification) => {
    if (!n.isRead) {
      markRead.mutate(n.id);
    }
    if (role && role !== 'super_admin') {
      resolveDeepLink(n.deepLink ?? null, navigation, role);
    }
  };

  return (
    <Screen>
      {unread ? (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            alignItems: 'center',
            marginBottom: space[4],
          }}
        >
          <Button
            label={t('notifications.markAllRead')}
            variant="ghost"
            size="md"
            onPress={() => markAll.mutate()}
            loading={markAll.isPending}
          />
        </View>
      ) : null}

      {list.isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.ink} />
        </View>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={t('notifications.empty')} />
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
            contentContainerStyle={{ paddingBottom: space[2] }}
            showsVerticalScrollIndicator={false}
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
              <NotificationRow notification={item} onPress={() => handlePress(item)} />
            )}
          />
        </View>
      )}
    </Screen>
  );
}

function NotificationRow({
  notification,
  onPress,
}: {
  notification: Notification;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { icon, tone } = typeVisual(notification);
  const toneBg: Record<Tone, string> = {
    accent: colors.accentSoft,
    info: colors.infoSoft,
    warn: colors.warnSoft,
    ok: colors.okSoft,
    neutral: colors.lineSoft,
  };
  const toneFg: Record<Tone, string> = {
    accent: colors.accent,
    info: colors.info,
    warn: colors.warn,
    ok: colors.ok,
    neutral: colors.inkSoft,
  };

  return (
    <ListRow
      title={notification.title}
      subtitle={notification.message}
      onPress={onPress}
      leading={
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: radius.input,
            backgroundColor: toneBg[tone],
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={icon} size={18} color={toneFg[tone]} />
        </View>
      }
      trailing={
        <View style={{ alignItems: 'flex-end', gap: 6, minWidth: 40 }}>
          <Text variant="mono/label" style={{ color: colors.faint }}>
            {timeAgo(notification.createdAt)}
          </Text>
          {!notification.isRead ? (
            <View
              style={{
                width: 9,
                height: 9,
                borderRadius: radius.pill,
                backgroundColor: colors.accent,
              }}
            />
          ) : null}
        </View>
      }
    />
  );
}
