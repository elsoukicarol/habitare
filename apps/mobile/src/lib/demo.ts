/**
 * Public portfolio demo mode, switched on by `EXPO_PUBLIC_DEMO=true` at build
 * time. Off by default; with it off nothing below is rendered or polled.
 *
 * Expo inlines `process.env.EXPO_PUBLIC_*` statically, so the variable must be
 * referenced by its literal name.
 */
export const DEMO_ENABLED = process.env.EXPO_PUBLIC_DEMO === 'true';

export type DemoRole = 'tenant' | 'maintainer';

/** Seeded on the demo API and reset nightly. Not secrets: they are shown on screen. */
export const DEMO_ACCOUNTS: Record<DemoRole, { email: string; password: string }> = {
  tenant: { email: 'tenant@habitare.example', password: 'habitare-demo' },
  maintainer: { email: 'maintainer@habitare.example', password: 'habitare-demo' },
};
