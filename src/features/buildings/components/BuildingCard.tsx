import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { Card, Pill, Text } from '@/components/ui';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import type { BuildingListItem, Colorway } from '../types';

const colorwayStrip: Record<Colorway, string> = {
  'warm-brown': '#D6A26A',
  'cool-blue': '#6A8FD6',
  'dark-brown': '#6B4A2E',
};

export function BuildingCard({
  building,
  onPress,
}: {
  building: BuildingListItem;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const accent = colorwayStrip[building.colorway ?? 'warm-brown'];
  const fullyOccupied = building.unitCount > 0 && building.occupiedCount >= building.unitCount;

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={building.name}>
      {({ pressed }) => (
        // Press opacity on an inner View — NativeWind's interop drops a
        // style-as-function on a Pressable. See components/ui/Button.tsx.
        <View style={{ opacity: pressed ? 0.85 : 1 }}>
          <Card elevated style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radius.input,
                  backgroundColor: accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="business" size={22} color={colors.onDark} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="display/card-title" numberOfLines={1}>
                  {building.name}
                </Text>
                <Text variant="body/small" numberOfLines={1}>
                  {building.address}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </View>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Pill
                tone={fullyOccupied ? 'ok' : 'neutral'}
                icon="people"
                label={t('buildings.occupancy', {
                  occupied: building.occupiedCount,
                  total: building.unitCount,
                })}
              />
              {building.maintainer ? (
                <Text variant="mono/tag" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {building.maintainer.name}
                </Text>
              ) : null}
            </View>
          </Card>
        </View>
      )}
    </Pressable>
  );
}
