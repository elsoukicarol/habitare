import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Fragment } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface, Text } from '@/components/ui';
import { radius, shadow, useTheme } from '@/theme';

export type TabCenterAction = {
  icon: keyof typeof Ionicons.glyphMap;
  accessibilityLabel: string;
  onPress: () => void;
};

const CENTER_SLOT = 72;
const PILL_HEIGHT = 62;
const ROOT_PAD_TOP = 14;
const CENTER_BUTTON = 58;

/**
 * Floating rounded pill tab bar: a capsule surface detached from the screen
 * edges, sitting on the canvas with a soft drop shadow and an accent-tinted
 * active tab. When a `centerAction` is given, a fixed-width gap is reserved at
 * the midpoint so the tabs split evenly on either side, and a raised circular
 * "+" button floats centered over that gap.
 */
export function AppTabBar({
  state,
  descriptors,
  navigation,
  centerAction,
}: BottomTabBarProps & { centerAction?: TabCenterAction }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const mid = state.routes.length / 2;

  return (
    <View
      style={{
        backgroundColor: colors.canvas,
        paddingHorizontal: 16,
        paddingTop: ROOT_PAD_TOP,
        paddingBottom: Math.max(insets.bottom, 12),
      }}
    >
      <View
        style={
          isDark
            ? { borderRadius: radius.pill }
            : { borderRadius: radius.pill, ...shadow.card, shadowOpacity: 0.14, elevation: 12 }
        }
      >
        <GlassSurface
          interactive
          radius={radius.pill}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            height: PILL_HEIGHT,
            paddingHorizontal: 8,
          }}
        >
          {state.routes.map((route, index) => {
            const options = descriptors[route.key]?.options ?? {};
            const label = options.title ?? route.name;
            const isFocused = state.index === index;
            const tint = isFocused ? colors.accent : colors.sub;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            };

            return (
              <Fragment key={route.key}>
                {centerAction && index === mid ? <View style={{ width: CENTER_SLOT }} /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={isFocused ? { selected: true } : {}}
                  accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                  onPress={onPress}
                  onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
                  style={{ flex: 1, alignItems: 'center', gap: 3, minHeight: 44 }}
                >
                  {options.tabBarIcon?.({ focused: isFocused, color: tint, size: 22 })}
                  <Text variant="ui/tab" style={{ color: tint, fontSize: 10 }} numberOfLines={1}>
                    {label}
                  </Text>
                </Pressable>
              </Fragment>
            );
          })}
        </GlassSurface>
      </View>

      {centerAction ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: ROOT_PAD_TOP,
            left: 0,
            right: 0,
            alignItems: 'center',
          }}
        >
          <CenterButton action={centerAction} />
        </View>
      ) : null}
    </View>
  );
}

function CenterButton({ action }: { action: TabCenterAction }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={action.onPress}
      accessibilityRole="button"
      accessibilityLabel={action.accessibilityLabel}
      hitSlop={6}
      // Static array style (not a function) so NativeWind can't drop the fill.
      // Raised so it straddles the top edge of the pill.
      style={[
        {
          width: CENTER_BUTTON,
          height: CENTER_BUTTON,
          marginTop: -(CENTER_BUTTON - PILL_HEIGHT) / 2 - 16,
          borderRadius: radius.pill,
          backgroundColor: colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 4,
          borderColor: colors.canvas,
        },
        shadow.fab,
      ]}
    >
      <Ionicons name={action.icon} size={28} color={colors.surface} />
    </Pressable>
  );
}
