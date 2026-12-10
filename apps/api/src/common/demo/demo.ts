/**
 * Public demo mode (`DEMO_MODE=true`).
 *
 * The demo publishes the credentials below in the README and on the web
 * client's sign-in screen, so anything that lets one visitor break the demo
 * for the next must be switched off for these accounts. `.example` is a
 * reserved TLD (RFC 2606): these addresses can never reach a real inbox.
 */
export const DEMO_PASSWORD = 'habitare-demo';

export const DEMO_ACCOUNTS = {
  tenant: 'tenant@habitare.example',
  maintainer: 'maintainer@habitare.example',
} as const;

const PUBLISHED = new Set<string>(Object.values(DEMO_ACCOUNTS));

export function isDemoMode(get: (key: string) => string | undefined): boolean {
  return get('DEMO_MODE') === 'true';
}

/** One of the accounts whose password is public. */
export function isPublishedDemoAccount(email: string): boolean {
  return PUBLISHED.has(email.trim().toLowerCase());
}
