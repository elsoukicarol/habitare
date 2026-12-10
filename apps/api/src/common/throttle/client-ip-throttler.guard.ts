import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

type RequestLike = {
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
};

/**
 * The address rate limits are counted against.
 *
 * `headerName` names a header that the edge in front of the app sets to the
 * visitor's address and overwrites on every request, so clients cannot forge
 * it: `cf-connecting-ip` behind Cloudflare, which is how Render serves
 * *.onrender.com. Render's own proxies append to X-Forwarded-For an
 * undocumented, varying number of times, so `trust proxy` cannot pick the
 * visitor out reliably there.
 *
 * Without a header name, or when the header is missing, this is Express's
 * `req.ip` (shaped by TRUST_PROXY), which is the right answer locally.
 */
export function clientIp(req: RequestLike, headerName?: string): string {
  if (headerName) {
    const raw = req.headers?.[headerName.toLowerCase()];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.split(',')[0]?.trim();
    if (value) return value;
  }
  return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
}

/** ThrottlerGuard that counts requests per {@link clientIp}. */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, unknown>): Promise<string> {
    return Promise.resolve(
      clientIp(req as RequestLike, process.env.CLIENT_IP_HEADER),
    );
  }
}
