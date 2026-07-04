import './global.css';

import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type NavigationContainerRef,
} from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { isApiError } from '@/api/errors';
import { OfflineBanner } from '@/components/ui';
import { SessionBootstrapper } from '@/features/auth/SessionBootstrapper';
import { useAuthStore } from '@/features/auth/store';
import { attachPushHandlers } from '@/features/notifications/pushHandler';
import { initNetworkMonitoring } from '@/lib/network';
import { linking } from '@/navigation/linking';
import { RootNavigator } from '@/navigation/RootNavigator';
import type { RootStackParamList } from '@/navigation/types';
import { FONT_ASSETS, ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  /* ignore — splash already hidden */
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // 4xx responses are deterministic — retrying only delays the error UI.
      // Network drops and 5xx are transient, so give them two more attempts.
      retry: (failureCount, error) => {
        if (isApiError(error) && !error.isNetwork && !error.isServer) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
  },
});

export default function App() {
  const hydrate = useAuthStore((s) => s.hydrate);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const navigationRef = useRef<NavigationContainerRef<RootStackParamList>>(null);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => initNetworkMonitoring(), []);

  const isReady = isHydrated && (fontsLoaded || fontError !== null);

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync().catch(() => {
        /* ignore */
      });
    }
  }, [isReady]);

  if (!isReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <SessionBootstrapper />
            <ThemedNavigation navigationRef={navigationRef} />
            <OfflineBanner />
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Navigation chrome that reacts to the active theme: the React Navigation
 * container colors and the status-bar content style both follow light/dark.
 */
function ThemedNavigation({
  navigationRef,
}: {
  navigationRef: React.RefObject<NavigationContainerRef<RootStackParamList> | null>;
}) {
  const { colors, isDark } = useTheme();
  const base = isDark ? DarkTheme : DefaultTheme;

  return (
    <>
      <NavigationContainer
        ref={navigationRef}
        linking={linking}
        theme={{
          ...base,
          colors: {
            ...base.colors,
            background: colors.canvas,
            card: colors.surface,
            primary: colors.accent,
            text: colors.ink,
            border: colors.hairline,
          },
        }}
        onReady={() => {
          if (navigationRef.current) {
            attachPushHandlers(navigationRef.current);
          }
        }}
      >
        <RootNavigator />
      </NavigationContainer>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </>
  );
}
