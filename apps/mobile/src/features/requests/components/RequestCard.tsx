import { Pressable, View } from 'react-native';

import { CategoryBadge, Text } from '@/components/ui';
import { timeAgo } from '@/lib/date';
import { t } from '@/lib/i18n';
import { useTheme } from '@/theme';

import type { RequestListItem } from '../types';

import { StatusPill } from './StatusPill';

/**
 * Single maintenance-request row: a colorful category badge, the title with a
 * mono reference line, and the status pill with contextual meta. Reads as one
 * line in a list rather than a standalone card, per the redesign.
 */
export function RequestCard({
  request,
  onPress,
  locale = 'en',
  showBottomBorder = true,
}: {
  request: RequestListItem;
  onPress: () => void;
  locale?: 'es' | 'en';
  showBottomBorder?: boolean;
}) {
  const { colors } = useTheme();
  // Defensive: never render a card for a malformed/empty record.
  if (!request?.id) return null;

  const footerRight = formatFooterRight(request, locale);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${request.referenceId} — ${request.title}`}
    >
      {({ pressed }) => (
        // Layout on an inner View — NativeWind's interop drops a
        // style-as-function on a Pressable. See components/ui/Button.tsx.
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingVertical: 14,
            minHeight: 44,
            borderBottomWidth: showBottomBorder ? 1 : 0,
            borderBottomColor: colors.hairline,
            opacity: pressed ? 0.6 : 1,
          }}
        >
          <CategoryBadge category={request.category} size={40} />

          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="ui/label-strong" numberOfLines={1}>
              {request.title}
            </Text>
            <Text variant="mono/data" numberOfLines={1}>
              {buildReference(request)}
            </Text>
          </View>

          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <StatusPill status={request.status} />
            <Text variant="ui/tiny" style={{ color: colors.faint }} numberOfLines={1}>
              {footerRight}
            </Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

function buildReference(r: RequestListItem): string {
  const parts = [r.referenceId];
  if (r.building?.name) parts.push(r.building.name);
  if (r.unit?.number) parts.push(r.unit.number);
  return parts.join(' · ');
}

function formatFooterRight(r: RequestListItem, locale: 'es' | 'en'): string {
  if (r.status === 'RESOLVED') {
    return t('requests.awaitingSignOff');
  }
  if (r.status === 'IN_PROGRESS' && r.scheduledDate) {
    const d = new Date(r.scheduledDate);
    if (!isNaN(d.getTime())) {
      const formatted = d.toLocaleDateString(locale === 'es' ? 'es-ES' : 'en-US', {
        month: 'short',
        day: 'numeric',
      });
      return t('requests.scheduledOn', { date: formatted });
    }
  }
  return timeAgo(r.createdAt, locale);
}
