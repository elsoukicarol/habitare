import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import { MIN_TAP_TARGET, radius, useTheme, type ThemeColors } from '@/theme';

import { announcementTimeLabel } from '../time';
import type { AnnouncementListItem, AnnouncementType } from '../types';

type TypeVisual = { icon: keyof typeof Ionicons.glyphMap; fg: string; bg: string };

function typeVisual(colors: ThemeColors): Record<AnnouncementType, TypeVisual> {
  return {
    GENERAL: { icon: 'megaphone', fg: colors.sub, bg: colors.lineSoft },
    MAINTENANCE: { icon: 'construct', fg: colors.info, bg: colors.infoSoft },
    RULE_UPDATE: { icon: 'document-text', fg: colors.accent, bg: colors.accentSoft },
    EMERGENCY: { icon: 'warning', fg: colors.danger, bg: colors.dangerSoft },
  };
}

/**
 * A single announcement rendered as a grouped-list row: a tone-colored type
 * icon tile, the title with a mono `timeAgo` subtitle, an unread dot (tenant
 * view only) and a chevron. Designed to sit inside the list screens' grouped
 * surface with hairline separators — no per-item card.
 */
export function AnnouncementCard({
  announcement,
  onPress,
  locale = 'en',
}: {
  announcement: AnnouncementListItem;
  onPress: () => void;
  locale?: 'es' | 'en';
}) {
  const { colors } = useTheme();
  const vis = typeVisual(colors)[announcement.type];
  // `readAt` is only present in the tenant view; `null` means unread. Maintainer
  // rows omit the key entirely, so a strict null check keeps their dot hidden.
  const unread = announcement.readAt === null;

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={announcement.title}>
      {({ pressed }) => (
        // Layout on an inner View — NativeWind's interop drops a
        // style-as-function on a Pressable. See components/ui/Button.tsx.
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 15,
            paddingVertical: 12,
            minHeight: MIN_TAP_TARGET,
            opacity: pressed ? 0.6 : 1,
          }}
        >
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: radius.input,
              backgroundColor: vis.bg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={vis.icon} size={19} color={vis.fg} />
          </View>

          <View style={{ flex: 1 }}>
            <Text variant="ui/label-strong" numberOfLines={1}>
              {announcement.title}
            </Text>
            <Text variant="mono/label" numberOfLines={1} style={{ marginTop: 3 }}>
              {announcementTimeLabel(announcement, locale)}
            </Text>
          </View>

          {unread ? (
            <View
              accessibilityLabel="Unread"
              style={{
                width: 8,
                height: 8,
                borderRadius: radius.pill,
                backgroundColor: colors.accent,
              }}
            />
          ) : null}
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </View>
      )}
    </Pressable>
  );
}
