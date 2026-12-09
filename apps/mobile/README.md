# Habitare Mobile

Expo + React Native client for Habitare. One app with a role-dispatched root
navigator: tenants and maintainers each get their own tab shell. See the
[root README](../../README.md) for the product and how the two apps fit together.

- Backend: [`apps/api`](../api) (NestJS, REST at `/api/v1`)
- **Developer guide** (architecture, patterns, recipes): [DEVELOPING.md](DEVELOPING.md)

## Stack

- **Expo SDK 57** with dev client · React Native 0.86 · React 19 · TypeScript strict
- **Navigation:** React Navigation 7 (native-stack + bottom-tabs), role-dispatched root navigator
- **Server state:** TanStack Query 5 (`useInfiniteQuery` for paginated lists)
- **Client state:** Zustand (auth only: token, user, hydrate, signOut)
- **Forms:** React Hook Form + Zod (i18n-keyed error messages)
- **Styling:** theme tokens from `useTheme()` (light and dark sets in `src/theme`), glass surfaces via `expo-glass-effect`
- **Secure storage:** `expo-secure-store` for the JWT (never `AsyncStorage`)
- **Push:** `expo-notifications` + FCM; payload `data.deepLink` routes to the right screen
- **i18n:** `i18n-js`; strings live in `src/locales/en.json`
- **Types:** request types generated from `apps/api/openapi.generated.json` via `openapi-typescript`

## Prerequisites

- Node 22.12+
- Xcode (iOS simulator) and/or Android Studio with an emulator
- The API running locally: `npm run api` from the repo root, or `npm run dev` to start both

## Getting started

```bash
npm install                 # or `npm run setup` from the repo root for both apps
cp .env.example .env
npm run api:types           # build src/api/types.generated.ts (gitignored) from the committed contract
npm start                   # Metro; open iOS / Android from the menu
```

A loopback `EXPO_PUBLIC_API_URL` (`localhost`, `127.0.0.1`) is rewritten at
runtime to the machine serving Metro, so the same `.env` works on a simulator and
on a physical device. See `resolveApiUrl` in `src/lib/env.ts`.

**Push notifications** need `GoogleService-Info.plist` and
`google-services.json` from your own Firebase project; they are gitignored. In
Expo Go the Firebase native module is absent and push registration is skipped;
everything else works.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Metro dev server |
| `npm run ios` / `npm run android` | Build and launch on a simulator/emulator |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` / `lint:fix` | ESLint (flat config, Expo + TanStack Query rules) |
| `npm run format` / `format:check` | Prettier |
| `npm test` | Jest (unit + hook tests) |
| `npm run test:ci` | Jest with coverage |
| `npm run api:types` | Regenerate `src/api/types.generated.ts` from `../api/openapi.generated.json` |

To regenerate the contract itself after an API change, run `npm run contract`
from the repo root.

## Project layout

```
src/
├── api/           # axios client, envelope unwrap, ApiError, generated types
├── components/ui/ # Button, Input, Card, GlassSurface, StatTile, Sparkline, Skeleton…
├── features/
│   ├── auth/          # sign-in, /auth/me, forgot/reset password, invitation accept, store
│   ├── requests/      # list, detail, submit, schedule proposals, sign-off, resolve
│   ├── announcements/ # feed, detail, create (now or scheduled)
│   ├── expenses/      # list, create with receipt
│   ├── buildings/
│   ├── invitations/
│   ├── notifications/ # feed + deep-link resolver + push handler
│   ├── devices/       # push token registration
│   └── profile/
├── lib/           # i18n, secureStore, date, format, env
├── locales/       # en.json
├── navigation/    # RootNavigator, TenantTabs, MaintainerTabs, typed param lists
├── theme/         # tokens + typography
└── types/
```

**Rules:**

- Every API call is typed end-to-end. No `any` at the network boundary.
- Every touchable has `accessibilityLabel`/`accessibilityRole`; minimum tap target
  44×44 (or `hitSlop` when the visual target is smaller).
- Every user-visible string comes from `src/locales/*.json` via `t('key')`.
- Server state lives in TanStack Query; `authStore` is the only place that
  mirrors server data (the user is cached locally so the root navigator can
  dispatch before `/auth/me` responds).
- Never pass `style` as a function to `Pressable`: NativeWind turns it into `{}`.
  Use children-as-function for pressed state. An ESLint rule enforces this.

## Auth flow

1. Boot → `authStore.hydrate()` reads the token from SecureStore.
2. If present → `<SessionBootstrapper />` fetches `/auth/me`. A 401 anywhere signs out globally.
3. On login → store the JWT in SecureStore → best-effort `POST /devices` with the push token.
4. On logout → `DELETE /devices/:token` → `POST /auth/logout` → clear the store.
5. On 423 → `LockoutBanner` reads `details.lockout_until` from `ApiError` and
   counts down in `mm:ss`.

## Deep links

Scheme: `habitare://` (also `https://habitare.app`).

| URL | Target |
|---|---|
| `habitare://sign-in` | SignInScreen |
| `habitare://forgot-password` | ForgotPasswordScreen |
| `habitare://reset/:token` | ResetPasswordScreen |
| `habitare://invite/:token` | InvitationAcceptScreen (signs in on accept) |

Push notifications carry a `data.deepLink` object; `pushHandler.ts` parses it and
routes via `resolveDeepLink`. Taps are handled in all three app states
(foreground, background, cold launch).

## Testing

Jest with the `jest-expo` preset: state-machine derivers, envelope unwrap,
`ApiError` classification, date and countdown helpers, Zod schemas, the
deep-link resolver and navigation. CI runs typecheck, lint and tests on every
pull request and push to `main`.
