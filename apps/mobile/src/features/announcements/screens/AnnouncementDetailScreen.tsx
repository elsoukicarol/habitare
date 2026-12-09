import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useEffect, useLayoutEffect } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { Card, ErrorState, Pill, Screen, Text } from '@/components/ui';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { t } from '@/lib/i18n';
import type { TenantAnnouncementsStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme';

import { useAnnouncement, useMarkAnnouncementRead } from '../api';
import { announcementTimeLabel } from '../time';
import type { AnnouncementType } from '../types';

type RouteT = RouteProp<TenantAnnouncementsStackParamList, 'TenantAnnouncementDetail'>;

const toneByType: Record<AnnouncementType, 'neutral' | 'info' | 'accent' | 'warn' | 'danger'> = {
  GENERAL: 'neutral',
  MAINTENANCE: 'info',
  RULE_UPDATE: 'info',
  EMERGENCY: 'danger',
};

export function AnnouncementDetailScreen() {
  const route = useRoute<RouteT>();
  const navigation = useNavigation();
  const { id } = route.params;
  const { colors } = useTheme();
  const user = useAuthStore(selectUser);
  const locale = user?.language ?? 'en';

  const detail = useAnnouncement(id);
  const markRead = useMarkAnnouncementRead();

  // Native nav bar shows the announcement title.
  useLayoutEffect(() => {
    const title = detail.data?.title;
    if (title) navigation.setOptions({ title });
  }, [navigation, detail.data?.title]);

  useEffect(() => {
    if (detail.data && detail.data.readAt == null) {
      markRead.mutate(detail.data.id);
    }
    // Intentionally run once per detail fetch; skip markRead identity churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.data?.id, detail.data?.readAt]);

  if (detail.isLoading) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.ink} />
        </View>
      </Screen>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <Screen>
        <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
      </Screen>
    );
  }

  const a = detail.data;

  return (
    <Screen edges={['bottom']} padding={0}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
      >
        <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 20 }}>
          <View style={{ gap: 12 }}>
            <Pill
              tone={toneByType[a.type]}
              label={t(`announcements.type.${a.type}`, { defaultValue: a.type })}
            />
            <Text variant="display/section">{a.title}</Text>
            <Text variant="ui/caption">
              {a.createdBy?.name ? `${a.createdBy.name} · ` : ''}
              {announcementTimeLabel(a, locale)}
            </Text>
          </View>

          <Card style={{ gap: 12 }}>
            <Text variant="eyebrow">{t('announcements.messageLabel')}</Text>
            <Text variant="body/lead">{a.message}</Text>
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}
