import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { radius, useTheme } from '@/theme';

import { Sparkline } from './Sparkline';
import { Text } from './Text';

export type StatTone = 'teal' | 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'neutral';

const HUE: Record<StatTone, string> = {
  teal: '#0FB5AC',
  blue: '#2E77F0',
  green: '#21A366',
  amber: '#F0960E',
  red: '#EF4B4B',
  violet: '#7C6BF2',
  neutral: '#6E7A8C',
};

function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export type StatTileProps = {
  value: string;
  label: string;
  tone?: StatTone;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Optional trend data for a corner sparkline. */
  data?: number[];
  onPress?: () => void;
};

/**
 * A tinted KPI tile: gradient-free icon badge, big Clash number, label, and an
 * optional corner sparkline. The building block of the dashboard overview grid.
 */
export function StatTile({ value, label, tone = 'teal', icon, data, onPress }: StatTileProps) {
  const { colors } = useTheme();
  const hue = HUE[tone];
  const body = (
    <View
      style={{
        borderRadius: radius.card,
        backgroundColor: withAlpha(hue, 0.12),
        padding: 13,
        minHeight: 96,
        overflow: 'hidden',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {icon ? (
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: radius.input,
              backgroundColor: hue,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={icon} size={16} color="#FFFFFF" />
          </View>
        ) : (
          <View style={{ width: 30, height: 30 }} />
        )}
        {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.faint} /> : null}
      </View>
      <Text
        variant="display/stat-small"
        numberOfLines={1}
        style={{ fontSize: 23, lineHeight: 26, marginTop: 10 }}
      >
        {value}
      </Text>
      <Text variant="body/small" numberOfLines={1}>
        {label}
      </Text>
      {data && data.length > 1 ? (
        <View style={{ position: 'absolute', right: 11, bottom: 11 }}>
          <Sparkline data={data} color={hue} width={52} height={20} />
        </View>
      ) : null}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
    >
      {({ pressed }) => (
        // Press opacity on an inner View — NativeWind's interop drops a
        // style-as-function on a Pressable. See components/ui/Button.tsx.
        <View style={{ opacity: pressed ? 0.7 : 1 }}>{body}</View>
      )}
    </Pressable>
  );
}
