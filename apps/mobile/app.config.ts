import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Layers web-only build settings over the static `app.json`, which stays the
 * source of truth for everything native.
 *
 * `EXPO_BASE_URL` is the path the web export is served from, e.g. `/habitare`
 * for a GitHub Pages project site. It is read at build time and unset for
 * native builds, so iOS / Android see exactly the `app.json` config.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const baseUrl = (process.env.EXPO_BASE_URL ?? '').trim().replace(/\/+$/, '');

  return {
    ...(config as ExpoConfig),
    web: {
      ...config.web,
      bundler: 'metro',
      // One index.html for every route; client-side routing does the rest.
      output: 'single',
    },
    ...(baseUrl ? { experiments: { ...config.experiments, baseUrl } } : {}),
  };
};
