import { View } from 'react-native';

import { radius, useTheme } from '@/theme';

import { Text } from './Text';

type Tone = 'info' | 'ok' | 'warn' | 'danger' | 'accent';

export type BannerProps = {
  tone: Tone;
  title?: string;
  message: string;
};

export function Banner({ tone, title, message }: BannerProps) {
  const { colors } = useTheme();
  const toneBg: Record<Tone, string> = {
    info: colors.infoSoft,
    ok: colors.okSoft,
    warn: colors.warnSoft,
    danger: colors.dangerSoft,
    accent: colors.accentSoft,
  };
  const toneFg: Record<Tone, string> = {
    info: colors.info,
    ok: colors.ok,
    warn: colors.warn,
    danger: colors.danger,
    accent: colors.accent,
  };

  return (
    <View
      style={{
        backgroundColor: toneBg[tone],
        borderRadius: radius.lg,
        padding: 14,
        gap: 4,
      }}
      accessibilityRole="alert"
    >
      {title ? (
        <Text variant="ui/label-strong" style={{ color: toneFg[tone] }}>
          {title}
        </Text>
      ) : null}
      <Text variant="body/small" style={{ color: toneFg[tone] }}>
        {message}
      </Text>
    </View>
  );
}
