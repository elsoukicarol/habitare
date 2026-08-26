import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

export type CreateMenuItem = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
};

/**
 * Bottom-sheet action menu opened by the maintainer's center + button.
 * Presents the "create" actions (announcement / expense / invitation).
 */
export function CreateMenu({
  visible,
  onClose,
  items,
}: {
  visible: boolean;
  onClose: () => void;
  items: CreateMenuItem[];
}) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        accessibilityLabel={t('common.close')}
        style={{ flex: 1, backgroundColor: 'rgba(8, 8, 10, 0.5)', justifyContent: 'flex-end' }}
      >
        {/* Inner press stop: tapping the sheet shouldn't dismiss it. */}
        <Pressable
          onPress={() => {}}
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius['5xl'],
            borderTopRightRadius: radius['5xl'],
            borderTopWidth: isDark ? 1 : 0,
            borderColor: colors.hairline,
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: insets.bottom + 16,
            gap: 6,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 40,
              height: 4,
              borderRadius: radius.pill,
              backgroundColor: colors.line,
              marginBottom: 12,
            }}
          />
          <Text variant="eyebrow" style={{ marginBottom: 4 }}>
            {t('create.title')}
          </Text>
          {items.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => {
                onClose();
                item.onPress();
              }}
            >
              {({ pressed }) => (
                // Row layout lives on this inner View: NativeWind's interop
                // spreads a style-as-function into `{}`, which dropped
                // flexDirection and collapsed the flex:1 label to zero height.
                // See components/ui/Button.tsx for the same pattern.
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 14,
                    paddingVertical: 14,
                    opacity: pressed ? 0.7 : 1,
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: radius.pill,
                      backgroundColor: colors.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name={item.icon} size={18} color={colors.accent} />
                  </View>
                  <Text variant="ui/label-strong" style={{ flex: 1 }}>
                    {item.label}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.sub} />
                </View>
              )}
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
