import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { DEMO_ENABLED } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { useTheme } from '@/theme';

/** One-line strip above the app noting it's the public demo. Demo mode only. */
export function DemoBanner() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  if (!DEMO_ENABLED) return null;

  return (
    <View
      style={{
        paddingTop: insets.top + 4,
        paddingBottom: 4,
        paddingHorizontal: 12,
        backgroundColor: colors.accentSoft,
        alignItems: 'center',
      }}
      accessibilityRole="text"
    >
      <Text variant="ui/caption" style={{ color: colors.accent }}>
        {t('demo.banner')}
      </Text>
    </View>
  );
}
