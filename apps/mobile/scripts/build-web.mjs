#!/usr/bin/env node
/**
 * Builds the web demo for static hosting (GitHub Pages).
 *
 *   EXPO_BASE_URL=/habitare EXPO_PUBLIC_DEMO=true EXPO_PUBLIC_API_URL=... npm run build:web
 *
 * EXPO_BASE_URL is the path the *site* is served from. The output in dist/ is:
 *
 *   index.html   the landing page: the app in a phone frame beside short notes.
 *                Phones and narrow windows are sent straight to app/.
 *   app/         the Expo web export, installable to the home screen
 *                (manifest, icons, iOS meta tags).
 *   404.html     a copy of the app's page. GitHub Pages serves it for unknown
 *                paths, so a hard refresh on a deep link reopens the app there.
 *   .nojekyll    stops Pages from dropping _expo/ and other underscore paths.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const appDir = join(dist, 'app');

const site = (process.env.EXPO_BASE_URL ?? '').trim().replace(/\/+$/, '');
const appBase = `${site}/app`;

rmSync(dist, { recursive: true, force: true });

// --clear: Metro's cache otherwise keeps a previous EXPO_PUBLIC_* value inlined.
execFileSync(
  'npx',
  ['expo', 'export', '--platform', 'web', '--output-dir', 'dist/app', '--clear'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, EXPO_BASE_URL: appBase } },
);

const indexPath = join(appDir, 'index.html');
let html = readFileSync(indexPath, 'utf8');

// viewport-fit=cover lets the safe-area insets reach the app when it runs
// installed and full screen; maximum-scale stops iOS zooming into inputs.
html = html.replace(
  /<meta name="viewport"[^>]*>/,
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />',
);
if (!html.includes('viewport-fit=cover')) {
  throw new Error('build-web: could not find the viewport meta tag to replace');
}

const head = `
    <link rel="manifest" href="${appBase}/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="${appBase}/icons/apple-touch-icon.png" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Habitare" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="theme-color" content="#E7EBF2" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#0B0F16" media="(prefers-color-scheme: dark)" />
    <script>
      // Inside the landing page's phone frame: hide desktop scrollbars so it
      // reads as a phone screen. Scrolling still works.
      if (window.self !== window.top) document.documentElement.classList.add('in-frame');
    </script>
    <style>
      html.in-frame * { scrollbar-width: none; }
      html.in-frame *::-webkit-scrollbar { display: none; }
      html, body { overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }
    </style>
`;
html = html.replace('</head>', `${head}</head>`);
writeFileSync(indexPath, html);

copyFileSync(indexPath, join(dist, '404.html'));
copyFileSync(join(root, 'web', 'frame.html'), join(dist, 'index.html'));
writeFileSync(join(dist, '.nojekyll'), '');

console.log(`build-web: site at ${site || '/'}, app at ${appBase}/`);
