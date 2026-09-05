import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, View } from 'react-native';

import { flattenPages } from '@/api/envelope';
import {
  Button,
  Card,
  CategoryBadge,
  EmptyState,
  ErrorState,
  HeroHeader,
  ListGroup,
  ListRow,
  Screen,
  Stepper,
  Text,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/store';
import { formatDate } from '@/lib/date';
import { t } from '@/lib/i18n';
import type { TenantHomeStackParamList, TenantTabParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useRequestList } from '../api';
import { statusSteps } from '../components/ProgressRail';
import { RequestCardSkeleton } from '../components/RequestCardSkeleton';
import { StatusPill } from '../components/StatusPill';
import type { RequestListItem } from '../types';

type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<TenantHomeStackParamList, 'TenantHomeIndex'>,
  BottomTabNavigationProp<TenantTabParamList>
>;

const ACTIVE_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'];

export function TenantHomeScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const locale = user?.language ?? 'en';

  const recent = useRequestList({ limit: 5 });
  const items = flattenPages(recent.data?.pages);
  const active = items.filter((r) => ACTIVE_STATUSES.includes(r.status));
  const activeRequest = active[0];
  const others = items.filter((r) => r.id !== activeRequest?.id).slice(0, 4);

  const firstName = user?.name.split(' ')[0] ?? '';

  const goSubmit = () => navigation.navigate('TenantRequests', { screen: 'TenantSubmitRequest' });
  const goList = () => navigation.navigate('TenantRequests', { screen: 'TenantRequestsList' });
  const openDetail = (id: string) =>
    navigation.navigate('TenantHome', { screen: 'TenantRequestDetail', params: { id } });

  return (
    <Screen edges={[]} padding={0}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <HeroHeader
          actions={
            <HeaderIconButton
              icon="notifications-outline"
              accessibilityLabel={t('nav.notifications')}
              onPress={() => navigation.navigate('TenantNotificationsList')}
            />
          }
        >
          <View style={{ gap: 6 }}>
            <Text variant="eyebrow" style={{ color: colors.onDarkMuted }}>
              {t('common.appName')}
            </Text>
            <Text variant="display/greeting" style={{ color: colors.onDark }}>
              {t('home.sheetHelloPrefix')}
              {firstName}
            </Text>
            <Text variant="display/section" style={{ color: colors.onDark }}>
              {t('home.sheetTagline')}
            </Text>
          </View>
        </HeroHeader>

        <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 24 }}>
          <Button
            label={t('home.quickReportTitle')}
            variant="accent"
            fullWidth
            leftIcon={<Ionicons name="add" size={18} color={colors.surface} />}
            onPress={goSubmit}
          />

          {recent.isLoading ? (
            <Card padded={false} style={{ paddingHorizontal: 15 }}>
              <RequestCardSkeleton />
              <RequestCardSkeleton />
              <RequestCardSkeleton />
            </Card>
          ) : recent.isError ? (
            <ErrorState compact error={recent.error} onRetry={() => recent.refetch()} />
          ) : !activeRequest && items.length === 0 ? (
            <EmptyState
              title={t('requests.empty')}
              action={<Button label={t('requests.new')} variant="accent" onPress={goSubmit} />}
            />
          ) : (
            <>
              {activeRequest ? (
                <View style={{ gap: 10 }}>
                  <SectionHeader label={t('home.activeRequests')} onSeeAll={goList} />
                  <ActiveRequestCard
                    request={activeRequest}
                    locale={locale}
                    onOpen={() => openDetail(activeRequest.id)}
                  />
                </View>
              ) : null}

              {others.length > 0 ? (
                <View style={{ gap: 10 }}>
                  <SectionHeader label={t('requests.title')} onSeeAll={goList} />
                  <ListGroup>
                    {others.map((r) => (
                      <ListRow
                        key={r.id}
                        leading={<CategoryBadge category={r.category} size={38} />}
                        title={r.title}
                        subtitle={`${r.referenceId} · ${t(`requests.category.${r.category}`)}`}
                        trailing={<StatusPill status={r.status} />}
                        onPress={() => openDetail(r.id)}
                      />
                    ))}
                  </ListGroup>
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function ActiveRequestCard({
  request,
  locale,
  onOpen,
}: {
  request: RequestListItem;
  locale: 'es' | 'en';
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const nextVisit = request.scheduledDate ? formatDate(request.scheduledDate, 'PPP', locale) : null;

  return (
    <Card padded={false} style={{ overflow: 'hidden' }}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={request.title}>
        {({ pressed }) => (
          // Layout on an inner View — NativeWind's interop drops a
          // style-as-function on a Pressable. See components/ui/Button.tsx.
          <View style={{ padding: 18, gap: 16, opacity: pressed ? 0.7 : 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <CategoryBadge category={request.category} size={44} />
              <View style={{ flex: 1 }}>
                <Text variant="ui/label-strong" numberOfLines={1}>
                  {request.title}
                </Text>
                <Text variant="mono/data" style={{ marginTop: 2 }} numberOfLines={1}>
                  {request.referenceId}
                </Text>
              </View>
              <StatusPill status={request.status} />
            </View>

            <Stepper steps={statusSteps(request.status)} />

            {nextVisit ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingTop: 14,
                  borderTopWidth: 1,
                  borderTopColor: colors.hairline,
                }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: radius.input,
                    backgroundColor: colors.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="calendar-outline" size={19} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="eyebrow">{t('requests.schedule')}</Text>
                  <Text variant="ui/label-strong" style={{ marginTop: 3 }} numberOfLines={1}>
                    {nextVisit}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.faint} />
              </View>
            ) : null}
          </View>
        )}
      </Pressable>
    </Card>
  );
}

function SectionHeader({ label, onSeeAll }: { label: string; onSeeAll: () => void }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <Text variant="eyebrow">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.viewAll')}
        onPress={onSeeAll}
        hitSlop={8}
      >
        <Text variant="eyebrow/accent">{t('common.viewAll')}</Text>
      </Pressable>
    </View>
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
