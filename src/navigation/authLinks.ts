import { endSessionForAuthLink } from '@/features/auth/session';

/**
 * Deep-link paths that only make sense in a signed-out session: `reset/:token`
 * and `invite/:token`. Matched against the URL once the app prefix has been
 * stripped, so `habitare://reset/abc`, `https://habitare.app/reset/abc` and the
 * dev client's `exp://192.168.0.2:8081/--/reset/abc` all resolve the same way.
 */
const AUTH_LINK_PATH = /^(?:reset|invite)\/[^/?#]+/;

/**
 * Strips whichever configured prefix the URL was opened with. Custom schemes
 * put the first path segment where a host would normally sit
 * (`habitare://reset/abc` parses as host `reset`), so plain prefix matching is
 * more reliable here than URL parsing.
 */
export function extractLinkPath(url: string, prefixes: string[]): string | null {
  for (const prefix of prefixes) {
    if (url.startsWith(prefix)) {
      return url.slice(prefix.length).replace(/^\/+/, '');
    }
  }
  return null;
}

export function isAuthDeepLink(url: string, prefixes: string[]): boolean {
  const path = extractLinkPath(url, prefixes);
  return path !== null && AUTH_LINK_PATH.test(path);
}

/**
 * Runs before React Navigation is handed an incoming URL. Ending the session
 * up front means the reset / invitation screen opens on top of the Unauthed
 * stack (so it has somewhere to go back to) and `/auth/me` never fires to pull
 * the user back into a role root mid-flow.
 *
 * The screens repeat this check on mount, so a link that slips past this
 * handler still can't complete under a live session.
 */
export async function prepareSessionForLink(url: string, prefixes: string[]): Promise<void> {
  if (!isAuthDeepLink(url, prefixes)) return;

  try {
    await endSessionForAuthLink();
  } catch {
    // Swallowing the link because the sign-out failed would recreate the very
    // bug this path exists to fix. The screen retries on mount.
  }
}
