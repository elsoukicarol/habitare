import type { NavigationContainerRef } from '@react-navigation/native';

import type { RootStackParamList } from '@/navigation/types';

/**
 * Web build: no push notifications, so no response listeners. Same export as
 * ./pushHandler.ts; keeps expo-notifications out of the web bundle.
 */
export function attachPushHandlers(
  _navigationRef: NavigationContainerRef<RootStackParamList>,
): () => void {
  return () => {};
}
