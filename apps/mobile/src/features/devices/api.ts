import { useMutation } from '@tanstack/react-query';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform as RNPlatform } from 'react-native';

import { api } from '@/api/client';
import { selectToken, useAuthStore } from '@/features/auth/store';
import { secureStore } from '@/lib/secureStore';

type DevicePlatform = 'IOS' | 'ANDROID';

function devicePlatform(): DevicePlatform {
  return RNPlatform.OS === 'ios' ? 'IOS' : 'ANDROID';
}

// Expo Go only ships Expo SDK native modules, so
// @react-native-firebase/messaging isn't available there. A static import
// would crash on load in Expo Go, so it's required lazily and only outside
// Expo Go — push registration becomes a no-op there instead of crashing.
type MessagingModule = typeof import('@react-native-firebase/messaging');
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const fcm: MessagingModule | null = isExpoGo
  ? null
  : // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay a conditional require so Expo Go never evaluates this module
    (require('@react-native-firebase/messaging') as MessagingModule);

/**
 * Returns the raw FCM registration token for this device, or null if we can't
 * get one (simulator, permission denied). The backend delivers via
 * firebase-admin, so it needs an FCM token — NOT an Expo push token and NOT the
 * raw APNs token (which is what expo-notifications hands back on iOS). We ask
 * for permission through expo-notifications to stay consistent with the rest of
 * the app, then pull the token from @react-native-firebase/messaging, which
 * yields a unified FCM token on both platforms.
 */
async function getFcmToken(): Promise<string | null> {
  if (!fcm || !Device.isDevice) return null;

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') {
    const result = await Notifications.requestPermissionsAsync();
    status = result.status;
  }
  if (status !== 'granted') return null;

  const messaging = fcm.getMessaging();

  // iOS must be registered with APNs before Firebase can mint an FCM token.
  if (RNPlatform.OS === 'ios' && !fcm.isDeviceRegisteredForRemoteMessages(messaging)) {
    await fcm.registerDeviceForRemoteMessages(messaging);
  }

  return fcm.getToken(messaging);
}

export async function registerPushToken(): Promise<void> {
  try {
    const pushToken = await getFcmToken();
    if (!pushToken) return;
    await api.post<null>('/devices', {
      token: pushToken,
      platform: devicePlatform(),
    });
    await secureStore.setPushToken(pushToken);
  } catch {
    // Registration is best-effort — we never block sign-in on push.
  }
}

export async function unregisterPushToken(): Promise<void> {
  try {
    const token = await secureStore.getPushToken();
    if (!token) return;
    await api.delete<null>(`/devices/${encodeURIComponent(token)}`);
    await secureStore.clearPushToken();
  } catch {
    // Ignore — token may already be invalid.
  }
}

export function useRegisterPushToken() {
  return useMutation({ mutationFn: registerPushToken });
}

/**
 * FCM rotates the device token periodically (reinstall, restore, Firebase
 * housekeeping). Without this, a rotated token silently stops matching what the
 * backend has and pushes go dark until the next sign-in. We re-sync the fresh
 * token to `/devices`, but only while signed in — the device row is per-user,
 * and an unauthenticated POST would just 401.
 *
 * Call once at app start; returns an unsubscribe fn.
 */
export function attachPushTokenRefresh(): () => void {
  if (!fcm) return () => {};

  return fcm.onTokenRefresh(fcm.getMessaging(), (token: string) => {
    void (async () => {
      try {
        if (!selectToken(useAuthStore.getState())) return;
        await api.post<null>('/devices', { token, platform: devicePlatform() });
        await secureStore.setPushToken(token);
      } catch {
        // Best-effort — the next sign-in re-registers regardless.
      }
    })();
  });
}
