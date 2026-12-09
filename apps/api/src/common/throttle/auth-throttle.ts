import { ExecutionContext } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

/**
 * The strict limit for unauthenticated routes that sign in, create accounts or
 * look up secrets: 10 requests a minute per client.
 */
export const AuthThrottle = () => Throttle({ auth: { limit: 10, ttl: 60000 } });

// @Throttle stores per-throttler limits under `THROTTLER:LIMIT<name>`. The
// constant is not exported by @nestjs/throttler, so it is spelled out here.
const AUTH_LIMIT_KEY = 'THROTTLER:LIMITauth';

/** True when the route or its controller opted in with @AuthThrottle(). */
export function declaresAuthThrottle(ctx: ExecutionContext): boolean {
  return [ctx.getHandler(), ctx.getClass()].some((target) =>
    Reflect.hasMetadata(AUTH_LIMIT_KEY, target),
  );
}
