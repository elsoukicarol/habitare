import { SetMetadata } from '@nestjs/common';

/**
 * Marks a route (or whole controller) as public — bypassing the global
 * JwtAuthGuard/RolesGuard. Everything is authenticated by default; use this
 * only on endpoints that must be reachable without a token (login, health, …).
 */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
