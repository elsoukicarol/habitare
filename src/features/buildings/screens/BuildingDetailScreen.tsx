import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useLayoutEffect } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { ErrorState, ListGroup, ListRow, Pill, Screen, StatTile, Text } from '@/components/ui';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { formatCurrency, PLACEHOLDER } from '@/lib/format';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import { useBuilding, useBuildingUnits } from '../api';
import type { UnitSummary } from '../types';

type DetailRoute = RouteProp<{ Detail: { id: string } }, 'Detail'>;

export function BuildingDetailScreen() {
  const route = useRoute<DetailRoute>();
  const navigation = useNavigation();
  const { id } = route.params;
  const { colors } = useTheme();
  const user = useAuthStore(selectUser);
  const locale = user?.language ?? 'en';

  const building = useBuilding(id);
  const units = useBuildingUnits(id);

  // Native nav bar shows the building name.
  useLayoutEffect(() => {
    const name = building.data?.name;
    if (name) navigation.setOptions({ title: name });
  }, [navigation, building.data?.name]);

  if (building.isLoading) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </Screen>
    );
  }

  if (building.isError || !building.data) {
    return (
      <Screen>
        <ErrorState error={building.error} onRetry={() => building.refetch()} />
      </Screen>
    );
  }

  const b = building.data;
  const unitList = units.data ?? b.units ?? [];
  const rentValue =
    b.stats?.monthlyRent !== undefined ? formatCurrency(b.stats.monthlyRent, locale) : PLACEHOLDER;

  return (
    <Screen edges={[]} padding={0}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
      >
        <View style={{ paddingHorizontal: 20, gap: 24, paddingTop: 12 }}>
          <View style={{ gap: 6 }}>
            <Text variant="display/section" numberOfLines={2}>
              {b.name}
            </Text>
            <Text variant="body/small">{b.address}</Text>
            {b.maintainer ? (
              <Text variant="ui/caption">
                {t('buildings.assignedTo', { name: b.maintainer.name })}
              </Text>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <StatTile
                value={`${b.occupiedCount}/${b.unitCount}`}
                label={t('buildings.occupiedUnits')}
                tone="teal"
                icon="people-outline"
              />
            </View>
            <View style={{ flex: 1 }}>
              <StatTile
                value={rentValue}
                label={t('buildings.monthlyRent')}
                tone="green"
                icon="cash-outline"
              />
            </View>
          </View>

          <View style={{ gap: 12 }}>
            <Text variant="eyebrow">{t('buildings.unitsHeader')}</Text>
            {unitList.length === 0 ? (
              units.isError ? (
                <ErrorState compact error={units.error} onRetry={() => units.refetch()} />
              ) : (
                <Text variant="body/small">{t('buildings.noUnits')}</Text>
              )
            ) : (
              <ListGroup>
                {unitList.map((u) => (
                  <UnitRow key={u.id} unit={u} locale={locale} />
                ))}
              </ListGroup>
            )}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

function UnitRow({ unit, locale }: { unit: UnitSummary; locale: 'es' | 'en' }) {
  const { colors } = useTheme();
  const occupied = unit.status === 'occupied';
  const statusWord = occupied ? t('buildings.occupied') : t('buildings.vacant');
  const who = occupied ? (unit.tenant?.name ?? statusWord) : statusWord;
  const rentStr = unit.rentAmount != null ? formatCurrency(unit.rentAmount, locale) : null;

  return (
    <ListRow
      leading={
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: radius.input,
            backgroundColor: occupied ? colors.okSoft : colors.lineSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={occupied ? 'person' : 'home-outline'}
            size={18}
            color={occupied ? colors.ok : colors.faint}
          />
        </View>
      }
      title={t('buildings.unitNumber', { number: unit.label })}
      subtitle={rentStr ? `${who} · ${rentStr}` : who}
      trailing={<Pill tone={occupied ? 'ok' : 'neutral'} label={statusWord} />}
    />
  );
}
