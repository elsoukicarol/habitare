import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { radius, useTheme } from '@/theme';

import { Text } from './Text';

type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' | 'info';

export type PillProps = {
  label: string;
  tone?: Tone;
  icon?: keyof typeof Ionicons.glyphMap;
};

export function Pill({ label, tone = 'neutral', icon }: PillProps) {
  const { colors } = useTheme();
  const toneBg: Record<Tone, string> = {
    neutral: colors.lineSoft,
    accent: colors.accentSoft,
    ok: colors.okSoft,
    warn: colors.warnSoft,
    danger: colors.dangerSoft,
    info: colors.infoSoft,
  };
  const toneFg: Record<Tone, string> = {
    neutral: colors.inkSoft,
    accent: colors.accent,
    ok: colors.ok,
    warn: colors.warn,
    danger: colors.danger,
    info: colors.info,
  };
  const fg = toneFg[tone];

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 3,
        backgroundColor: toneBg[tone],
        borderRadius: radius.pill,
      }}
    >
      {icon ? <Ionicons name={icon} size={10} color={fg} /> : null}
      <Text variant="ui/pill" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}
