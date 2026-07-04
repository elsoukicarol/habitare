import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { AccentItalic, Banner, Card, ErrorState, HeroHeader, Screen, Text } from '@/components/ui';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { formatCurrency } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { LandlordDashboardStackParamList, LandlordTabParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { usePortfolioDashboard } from '../api';
import type { PortfolioBuilding } from '../types';

type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<LandlordDashboardStackParamList, 'LandlordDashboardIndex'>,
  BottomTabNavigationProp<LandlordTabParamList>
>;

export function LandlordDashboardScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const user = useAuthStore(selectUser);
  const locale = user?.language ?? 'en';

  const dashboard = usePortfolioDashboard();

  if (dashboard.isLoading) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.ink} />
        </View>
      </Screen>
    );
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <Screen>
        <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} />
      </Screen>
    );
  }

  const { buildings, totals } = dashboard.data;
  const firstName = user?.name.split(' ')[0] ?? '';

  return (
    <Screen edges={[]} padding={0}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <HeroHeader
          leading={
            <Text variant="eyebrow" style={{ color: colors.onDarkMuted }}>
              {t('common.appName')}
            </Text>
          }
        >
          <View style={{ gap: 8 }}>
            <Text variant="display/hero" style={{ color: colors.onDark }}>
              {t('portfolio.heroPrefix')}
              <AccentItalic>{firstName}</AccentItalic>.
            </Text>
            <Text variant="body/lead" style={{ color: colors.onDarkMuted }}>
              {t('portfolio.heroSubtitle')}
            </Text>
          </View>
        </HeroHeader>

        <View style={{ paddingHorizontal: 20, gap: 20, marginTop: -12 }}>
          <Card
            padded
            style={{
              gap: 12,
              backgroundColor: colors.accentSoft,
              borderColor: colors.accentSoft,
            }}
          >
            <Text variant="mono/label" style={{ color: colors.accent }}>
              {t('portfolio.netIncome')}
            </Text>
            <Text variant="display/stat-large" style={{ color: colors.accent }}>
              {formatCurrency(totals.netIncome, locale)}
            </Text>
          </Card>

          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
            <StatCard
              label={t('portfolio.monthlyRent')}
              value={formatCurrency(totals.totalMonthlyRent, locale)}
            />
            <StatCard
              label={t('portfolio.monthlyExpenses')}
              value={formatCurrency(totals.totalExpenses, locale)}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <StatCard
              label={t('portfolio.occupied')}
              value={`${totals.occupiedUnits}/${totals.totalUnits}`}
            />
            <StatCard label={t('portfolio.vacant')} value={totals.vacantUnits.toString()} />
          </View>

          <Banner tone="info" message={t('portfolio.expensesPlaceholderNote')} />

          <View style={{ gap: 12 }}>
            <Text variant="eyebrow">{t('portfolio.byBuilding')}</Text>
            {buildings.length === 0 ? (
              <Text variant="body/small">{t('buildings.empty')}</Text>
            ) : (
              buildings.map((b) => (
                <PortfolioBuildingCard
                  key={b.id}
                  building={b}
                  locale={locale}
                  onPress={() =>
                    navigation.navigate('LandlordDashboard', {
                      screen: 'LandlordBuildingDetail',
                      params: { id: b.id },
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

function PortfolioBuildingCard({
  building,
  locale,
  onPress,
}: {
  building: PortfolioBuilding;
  locale: 'es' | 'en';
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const expenses = building.expenses?.totalAmount ?? 0;
  const net = building.totalMonthlyRent - expenses;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={building.name}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card elevated padded={false} style={{ overflow: 'hidden' }}>
        <View style={{ padding: 16, gap: 8 }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <View style={{ gap: 2, flex: 1 }}>
              <Text variant="display/card-title">{building.name}</Text>
              <Text variant="body/small">{building.address}</Text>
            </View>
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
                backgroundColor: colors.lineSoft,
                borderRadius: radius.pill,
              }}
            >
              <Text variant="ui/tiny" style={{ color: colors.sub }}>
                {t('buildings.occupancy', {
                  occupied: building.occupiedUnits,
                  total: building.totalUnits,
                })}
              </Text>
            </View>
          </View>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginTop: 4,
              gap: 12,
            }}
          >
            <Metric
              label={t('portfolio.rent')}
              value={formatCurrency(building.totalMonthlyRent, locale)}
            />
            <Metric label={t('portfolio.exp')} value={formatCurrency(expenses, locale)} />
            <Metric label={t('portfolio.net')} value={formatCurrency(net, locale)} strong />
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

function Metric({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      <Text variant="ui/tiny">{label}</Text>
      <Text variant={strong ? 'display/stat-small' : 'ui/label-strong'}>{value}</Text>
    </View>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <Card padded style={{ flex: 1, minWidth: '45%', gap: 6 }}>
      <Text variant="mono/label">{label}</Text>
      <Text variant="display/stat-medium">{value}</Text>
    </Card>
  );
}
