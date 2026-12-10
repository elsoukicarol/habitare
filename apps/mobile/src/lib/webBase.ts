import { Platform } from 'react-native';

/**
 * The path the web build is served under (`/habitare` on GitHub Pages), with
 * no trailing slash; `''` at the domain root and always `''` on native.
 *
 * `process.env.EXPO_BASE_URL` is inlined by babel-preset-expo from
 * `experiments.baseUrl` (see app.config.ts), so it must be referenced by its
 * literal name.
 */
export function normalizeBasePath(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export const WEB_BASE_PATH =
  Platform.OS === 'web' ? normalizeBasePath(process.env.EXPO_BASE_URL) : '';
