import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { WEB_BASE_PATH } from './webBase';

/**
 * Bridge device connectivity into TanStack Query's onlineManager. While
 * offline, queries/mutations pause instead of failing; on reconnect they
 * resume and paused refetches fire automatically.
 *
 * Call once at app start. Returns the NetInfo unsubscribe function.
 */
export function initNetworkMonitoring(): () => void {
  if (Platform.OS === 'web') {
    // NetInfo's web reachability probe is a HEAD request to `/`. Served from a
    // subpath (GitHub Pages project site), `/` is somebody else's page and may
    // 404, which NetInfo reads as "no internet" and pauses every query. Probe
    // our own index.html instead.
    NetInfo.configure({ reachabilityUrl: `${WEB_BASE_PATH}/` });
  }
  return NetInfo.addEventListener((state) => {
    // `isInternetReachable` can be null while NetInfo probes; treat null as
    // "trust isConnected" so we don't flash the offline UI on cold start.
    const online = Boolean(state.isConnected) && state.isInternetReachable !== false;
    onlineManager.setOnline(online);
  });
}

/** Reactive connectivity flag, driven by the same source queries pause on. */
export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
  );
}
