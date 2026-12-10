import { Ionicons } from '@expo/vector-icons';
import { useNavigation, type NavigationProp, type ParamListBase } from '@react-navigation/native';
import { useMemo } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import {
  Button,
  EmptyState,
  ErrorState,
  ListGroup,
  ListRow,
  Pill,
  Screen,
  Text,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/store';
import { useBuildingList } from '@/features/buildings/api';
import { Alert } from '@/lib/alert';
import { timeAgo } from '@/lib/date';
import { t } from '@/lib/i18n';
import { radius, space, useTheme } from '@/theme';

import { useInvitationList, useResendInvitation, useRevokeInvitation } from '../api';
import type { InvitationListItem, InvitationStatus } from '../types';

type Tone = 'warn' | 'ok' | 'danger' | 'neutral';

const toneByStatus: Record<InvitationStatus, Tone> = {
  pending: 'warn',
  accepted: 'ok',
  revoked: 'danger',
  expired: 'neutral',
};

const iconByStatus: Record<InvitationStatus, keyof typeof Ionicons.glyphMap> = {
  pending: 'time-outline',
  accepted: 'checkmark',
  revoked: 'close',
  expired: 'alert-circle-outline',
};

export function InvitationsScreen() {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const { colors } = useTheme();
  const locale = useAuthStore((s) => s.user?.language) ?? 'en';

  const list = useInvitationList();
  const resend = useResendInvitation();
  const revoke = useRevokeInvitation();
  const buildings = useBuildingList();

  const items = useMemo(() => flattenPages(list.data?.pages), [list.data]);

  const buildingMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const page of buildings.data?.pages ?? []) {
      for (const b of page.data) m.set(b.id, b.name);
    }
    return m;
  }, [buildings.data]);

  const goNew = () => navigation.navigate('MaintainerNewInvitation');

  const confirmRevoke = (inv: InvitationListItem) => {
    Alert.alert(t('invitations.revokeTitle'), t('invitations.revokeBody', { email: inv.email }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('invitations.revokeConfirm'),
        style: 'destructive',
        onPress: () => revoke.mutate(inv.id),
      },
    ]);
  };

  const openActions = (inv: InvitationListItem) => {
    Alert.alert(inv.email, undefined, [
      { text: t('invitations.resend'), onPress: () => resend.mutate(inv.id) },
      { text: t('invitations.revoke'), style: 'destructive', onPress: () => confirmRevoke(inv) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={{ gap: space[6], paddingTop: space[3], paddingBottom: space[10] }}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => list.refetch()}
            tintColor={colors.sub}
          />
        }
      >
        <Button
          variant="accent"
          label={t('invitations.new')}
          leftIcon="add"
          fullWidth
          onPress={goNew}
        />

        {list.isLoading ? (
          <View style={{ paddingVertical: space[12], alignItems: 'center' }}>
            <ActivityIndicator color={colors.ink} />
          </View>
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title={t('invitations.empty')} />
        ) : (
          <View style={{ gap: space[3] }}>
            <Text variant="eyebrow">{t('invitations.heroEyebrow')}</Text>
            <ListGroup>
              {items.map((item) => (
                <InvitationRow
                  key={item.id}
                  item={item}
                  buildingName={item.buildingId ? buildingMap.get(item.buildingId) : undefined}
                  locale={locale}
                  onActions={() => openActions(item)}
                />
              ))}
            </ListGroup>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function InvitationRow({
  item,
  buildingName,
  locale,
  onActions,
}: {
  item: InvitationListItem;
  buildingName?: string;
  locale: 'en' | 'es';
  onActions: () => void;
}) {
  const { colors } = useTheme();
  const tone = toneByStatus[item.status];
  const toneBg: Record<Tone, string> = {
    warn: colors.warnSoft,
    ok: colors.okSoft,
    danger: colors.dangerSoft,
    neutral: colors.lineSoft,
  };
  const toneFg: Record<Tone, string> = {
    warn: colors.warn,
    ok: colors.ok,
    danger: colors.danger,
    neutral: colors.inkSoft,
  };

  const role = capitalize(t(`roles.${item.role}`, { defaultValue: item.role }));
  const subtitle = buildingName ? `${role} · ${buildingName}` : role;

  return (
    <ListRow
      title={item.email}
      subtitle={subtitle}
      onPress={item.status === 'pending' ? onActions : undefined}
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
          <Ionicons name="mail-outline" size={18} color={toneFg[tone]} />
        </View>
      }
      trailing={
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Pill
            tone={tone}
            icon={iconByStatus[item.status]}
            label={t(`invitations.status.${item.status}`, { defaultValue: item.status })}
          />
          <Text variant="mono/label" style={{ color: colors.faint }}>
            {timeAgo(item.sentAt, locale)}
          </Text>
        </View>
      }
    />
  );
}

function capitalize(s: string): string {
  return s.length === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1);
}
