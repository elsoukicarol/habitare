import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { Text } from '@/components/ui';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import { statusIcon } from '../icons';
import { statusColors } from '../statusColors';
import { REQUEST_STATUS, type RequestStatus } from '../types';

/**
 * Shared status chip: a soft-background, solid-text rounded pill whose colors
 * come from the design-system `status` palette. Each lifecycle status gets its
 * own distinct color (Open amber → Acknowledged blue → In progress teal →
 * Resolved green).
 *
 * Renders nothing when handed a missing/unknown status (partial preview data),
 * so the card never shows a stray "Undefined" chip.
 */
export function StatusPill({ status }: { status: RequestStatus }) {
  const { colors, status: palette } = useTheme();
  if (!status || !REQUEST_STATUS.includes(status)) return null;
  const { solid, soft } = statusColors(status, palette, colors);
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 3,
        backgroundColor: soft,
        borderRadius: radius.pill,
      }}
    >
      <Ionicons name={statusIcon[status]} size={10} color={solid} />
      <Text variant="ui/pill" style={{ color: solid }}>
        {t(`requests.status.${status}`)}
      </Text>
    </View>
  );
}
