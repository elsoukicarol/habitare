import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

import { useTheme } from '@/theme';

/**
 * Tab navigator options. Visuals are owned entirely by the custom `AppTabBar`
 * (floating pill), so the only meaningful option here is hiding the default
 * header — everything else the default tab bar would use is inert.
 */
export const modernTabOptions: BottomTabNavigationOptions = {
  headerShown: false,
};

/**
 * Themed native-stack header options shared by every role's nested stacks, so
 * stack headers (back button, title, background) follow light/dark. Call from
 * inside a stack component: `screenOptions={useStackOptions()}`.
 */
export function useStackOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  return {
    // No opaque header background → iOS 26 renders the native Liquid Glass nav
    // bar. Consistent minimal back arrow + accent tint everywhere.
    headerShadowVisible: false,
    headerTitleStyle: { color: colors.ink, fontFamily: 'ClashDisplay' },
    headerTintColor: colors.accent,
    headerBackButtonDisplayMode: 'minimal',
    contentStyle: { backgroundColor: colors.canvas },
  };
}
