import type { Role } from '@/features/auth/store';

import type { RootStackParamList } from './types';

/**
 * The root route RootNavigator mounts for a given role. Kept in its own module
 * so screens can reach it without importing RootNavigator (and with it the
 * whole tab tree).
 */
export function rootRouteForRole(role: Role | null): keyof RootStackParamList {
  if (role === 'tenant') return 'TenantRoot';
  if (role === 'maintainer') return 'MaintainerRoot';
  return 'Unauthed';
}
