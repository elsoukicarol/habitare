import { Ionicons } from '@expo/vector-icons';
import { FlatList, Modal, Pressable, View } from 'react-native';

import { radius, shadow, useTheme } from '@/theme';

import { Text } from './Text';

export type PickerOption<T extends string> = {
  value: T;
  label: string;
  sublabel?: string;
};

export type PickerSheetProps<T extends string> = {
  visible: boolean;
  title: string;
  options: PickerOption<T>[];
  selectedValue?: T;
  onSelect: (value: T) => void;
  onCancel: () => void;
};

/**
 * Bottom-sheet picker used by the "dropdown" field pattern across the app.
 * Tap a field → sheet slides up → user taps an option → sheet closes.
 */
export function PickerSheet<T extends string>({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onCancel,
}: PickerSheetProps<T>) {
  const { colors, isDark } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable
        onPress={onCancel}
        accessibilityLabel="Close"
        style={{ flex: 1, backgroundColor: 'rgba(8, 8, 10, 0.5)' }}
      />
      <View
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius['3xl'],
            borderTopRightRadius: radius['3xl'],
            borderWidth: isDark ? 1 : 0,
            borderColor: colors.hairline,
            paddingTop: 12,
            paddingBottom: 32,
            maxHeight: '80%',
          },
          isDark ? undefined : shadow.card,
        ]}
      >
        <View
          style={{
            alignSelf: 'center',
            width: 36,
            height: 4,
            borderRadius: radius.pill,
            backgroundColor: colors.line,
            marginBottom: 12,
          }}
        />
        <Text variant="display/card-title" style={{ paddingHorizontal: 20, marginBottom: 8 }}>
          {title}
        </Text>
        <FlatList
          data={options}
          keyExtractor={(item) => item.value}
          renderItem={({ item }) => {
            const isSelected = item.value === selectedValue;
            return (
              <Pressable
                onPress={() => onSelect(item.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                {({ pressed }) => (
                  // Layout on an inner View — NativeWind's interop drops a
                  // style-as-function on a Pressable. See components/ui/Button.tsx.
                  <View
                    style={{
                      paddingVertical: 14,
                      paddingHorizontal: 20,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text variant="body/default" style={{ color: colors.ink }}>
                        {item.label}
                      </Text>
                      {item.sublabel ? <Text variant="ui/tiny">{item.sublabel}</Text> : null}
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark" size={20} color={colors.accent} />
                    ) : null}
                  </View>
                )}
              </Pressable>
            );
          }}
          ItemSeparatorComponent={() => (
            <View style={{ height: 1, backgroundColor: colors.lineSoft }} />
          )}
        />
      </View>
    </Modal>
  );
}

/**
 * The visible "dropdown field" — tapping it opens a PickerSheet.
 * Pass `value` as the rendered string; the caller wires the sheet's state.
 */
export type DropdownFieldProps = {
  label?: string;
  value: string;
  placeholder?: string;
  onPress: () => void;
  disabled?: boolean;
};

export function DropdownField({
  label,
  value,
  placeholder,
  onPress,
  disabled,
}: DropdownFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text variant="eyebrow" style={{ color: colors.sub }}>
          {label}
        </Text>
      ) : null}
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        style={{
          backgroundColor: colors.surfaceAlt,
          borderWidth: 1,
          borderColor: colors.hairline,
          borderRadius: radius.lg,
          paddingHorizontal: 14,
          minHeight: 46,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Text
          variant="body/default"
          style={{
            color: value ? colors.ink : colors.faint,
            flex: 1,
          }}
          numberOfLines={1}
        >
          {value || placeholder || ''}
        </Text>
        <Ionicons name="chevron-down" size={16} color={colors.sub} />
      </Pressable>
    </View>
  );
}
