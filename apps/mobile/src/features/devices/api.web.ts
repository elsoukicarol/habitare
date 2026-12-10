import { useMutation } from '@tanstack/react-query';

/**
 * Web build: there is no FCM token in a browser, and nothing here may import
 * Firebase or expo-notifications. Same exports as ./api.ts, all no-ops.
 */
export async function registerPushToken(): Promise<void> {}

export async function unregisterPushToken(): Promise<void> {}

export function useRegisterPushToken() {
  return useMutation({ mutationFn: registerPushToken });
}

export function attachPushTokenRefresh(): () => void {
  return () => {};
}
