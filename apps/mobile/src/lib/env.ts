import Constants from 'expo-constants';

// Expo statically inlines `process.env.EXPO_PUBLIC_*` at build time, so each
// variable must be referenced by literal name — no dynamic key access.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';
const ENVIRONMENT = process.env.EXPO_PUBLIC_ENVIRONMENT ?? 'development';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

/** scheme, host (bare or bracketed IPv6), optional `:port`, optional `/path`. */
const URL_PARTS = /^(https?:\/\/)(\[[^\]]+\]|[^/:]+)(:\d+)?(\/.*)?$/;

function isLoopback(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.replace(/^\[|\]$/g, '').toLowerCase());
}

/** Host of an Expo `hostUri` ("192.168.1.10:8081", "abc.exp.direct"). */
function hostOf(hostUri: string): string {
  const authority = hostUri.split('/')[0] ?? '';
  return authority.startsWith('[')
    ? authority.slice(0, authority.indexOf(']') + 1)
    : (authority.split(':')[0] ?? '');
}

/**
 * `localhost` is baked into the bundle, and on a device it means *that device*.
 * In Expo Go on a phone every request then fails at the transport layer, while
 * a simulator — which shares the Mac's network stack — succeeds, so the same
 * build looks like a device-specific bug rather than a wrong address.
 *
 * Expo already knows the dev machine: `hostUri` is the address the client used
 * to reach Metro. Borrow its host and keep the configured port and path, so a
 * loopback URL follows the machine onto whatever network it is on.
 *
 * Only loopback URLs are rewritten. An explicit staging or production host is
 * left exactly as configured, and `hostUri` is absent in release builds anyway.
 */
export function resolveApiUrl(configured: string, hostUri: string | undefined): string {
  const parts = URL_PARTS.exec(configured);
  if (!parts) return configured;

  const [, scheme = '', host = '', port = '', path = ''] = parts;
  if (!isLoopback(host)) return configured;

  const devHost = hostUri ? hostOf(hostUri) : '';
  if (!devHost || isLoopback(devHost)) return configured;

  return `${scheme}${devHost}${port}${path}`;
}

export const env = {
  apiUrl: resolveApiUrl(API_URL, Constants.expoConfig?.hostUri),
  environment: ENVIRONMENT,
} as const;

export const isProduction = env.environment === 'production';
