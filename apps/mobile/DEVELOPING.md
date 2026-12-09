# Habitare Mobile — Developer Guide

Everything a new engineer needs to understand, navigate, and extend this codebase.
[README.md](README.md) covers setup; this file covers the _why_ and the _how_.

## Table of contents

1. [What this app is](#1-what-this-app-is)
2. [Architecture at a glance](#2-architecture-at-a-glance)
3. [State boundaries](#3-state-boundaries)
4. [Directory structure](#4-directory-structure)
5. [The API client](#5-the-api-client)
6. [Navigation](#6-navigation)
7. [Auth lifecycle](#7-auth-lifecycle)
8. [Push notifications](#8-push-notifications)
9. [Internationalization](#9-internationalization)
10. [Design system](#10-design-system)
11. [Forms](#11-forms)
12. [The request state machine](#12-the-request-state-machine)
13. [Recipes](#13-recipes)
14. [Testing strategy](#14-testing-strategy)
15. [Known backend gaps](#15-known-backend-gaps)
16. [Release gates](#16-release-gates)
17. [Troubleshooting](#17-troubleshooting)

---

## 1. What this app is

Habitare is a property-maintenance platform that pairs **tenants** (renters in
units) with **maintainers** (building caretakers). This folder is the **mobile
client** — a single Expo + React Native app (Expo SDK 57, React Native 0.86,
React 19, TypeScript 6) that serves both roles via a role-dispatched root
navigator. The server also has a `SUPER_ADMIN` role; it has no mobile shell
(see [§6](#6-navigation)).

The backend ([`../api`](../api/)) is a NestJS HTTP API at `/api/v1`, in the
same repo. It owns the source of truth; the client is a thin typed shell over
it. The two apps share only the OpenAPI contract — see the root
[CLAUDE.md](../../CLAUDE.md) for repo-wide commands and gotchas.

The app covers auth, maintenance requests, schedule negotiation, sign-off,
announcements, expenses, and invitations.

---

## 2. Architecture at a glance

```
┌─────────────────────── App.tsx ───────────────────────┐
│  GestureHandlerRootView                               │
│  └─ SafeAreaProvider                                  │
│     └─ ThemeProvider             light / dark / system│
│        └─ QueryClientProvider (TanStack Query v5)     │
│           ├─ <SessionBootstrapper /> fetches /auth/me │
│           ├─ NavigationContainer                      │
│           │  ├─ onReady → attachPushHandlers(ref)     │
│           │  └─ <RootNavigator />                     │
│           │     ├─ Unauthed stack   (no tenant/maint.)│
│           │     ├─ TenantTabs       (role=tenant)     │
│           │     └─ MaintainerTabs   (role=maint.)     │
│           └─ <OfflineBanner />                        │
└───────────────────────────────────────────────────────┘
                           │
                           ▼
                 axios client (src/api)
                 ├─ request:  attach Bearer <token>
                 ├─ response: unwrap { data }
                 ├─ 4xx/5xx:  throw ApiError
                 └─ 401:      authStore.signOut()
                           │
                           ▼
                   Backend  /api/v1/*
```

**Key decisions:**

- **Role is a first-class navigation concern.** The root navigator reads `role`
  from the auth store and mounts an entirely different stack. There are no
  runtime "if role === maintainer" navigation branches in screens that exist in
  multiple roles — each role has its own screens (or a shared screen is made
  role-neutral: see [RequestDetailScreen](src/features/requests/screens/RequestDetailScreen.tsx)).
- **Server state lives in TanStack Query, period.** If data came from the
  backend, it lives in a query cache. Zustand never mirrors server data except
  for the user object itself (cached so the root navigator can dispatch before
  `/auth/me` resolves).
- **Envelope unwrap happens once, at the transport layer.** Hooks and screens
  work with `{ data, pagination?, unreadCount? }` — they never see the raw
  `{ success, data, message, statusCode, timestamp }` shape.
- **Types flow from the backend.** `src/api/types.generated.ts` is produced by
  `openapi-typescript` from `../api/openapi.generated.json`. Regenerate both
  with `npm run contract` from the repo root (it dumps the spec from the API,
  then runs this app's `api:types`). The file is gitignored, so a fresh
  checkout must run it before the generated types exist. The contract types
  **requests, not responses**: DTO schemas carry real properties, but most
  operations still have no response schema, so response shapes in
  `features/*/types.ts` are hand-written.
- **Enums are mirrored by hand, and drift silently.** `features/*/types.ts`
  re-declares server enums as string-literal unions. A mismatch is a runtime
  400, never a compile error — see [§17](#enum-drift-and-directional-case).

---

## 3. State boundaries

| Category               | Owner               | Lives in                     | Examples                                                                    |
| ---------------------- | ------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| **Server state**       | TanStack Query      | `src/api/queryClient.ts`     | requests list, request detail, notifications, buildings                     |
| **Auth client state**  | Zustand `authStore` | `src/features/auth/store.ts` | `token`, `user`, `hydrate()`, `signOut()` — token persisted via SecureStore |
| **Draft form state**   | React Hook Form     | per-screen `useForm()`       | every form (Login, Submit Request, Resolve, Sign-off, etc.)                 |
| **UI toggles, sheets** | `useState`          | per-component                | filter chips, accordion open, modal visible                                 |
| **Appearance**         | `ThemeProvider`     | `src/theme/`                 | System / Light / Dark preference, persisted via SecureStore                 |

**Rule:** never mirror server state into Zustand. If you're tempted to, use
`useQuery` with `select` or a derived selector hook instead.

**Query key convention:** `[feature, entity, params]`. Use a factory to avoid
typos:

```ts
export const requestKeys = {
  all: ['requests'] as const,
  list: (p: ListParams) => ['requests', 'list', p] as const,
  detail: (id: string) => ['requests', 'detail', id] as const,
};
```

Mutations invalidate by the broadest relevant prefix:
`queryClient.invalidateQueries({ queryKey: requestKeys.all })`.

---

## 4. Directory structure

```
src/
├── api/                      # Transport layer + generated types
│   ├── client.ts             # axios instance + interceptors
│   ├── envelope.ts           # unwrap(), hasMorePages()
│   ├── errors.ts             # ApiError class
│   ├── queryClient.ts        # shared QueryClient + retry policy
│   └── types.generated.ts    # openapi-typescript output (gitignored)
│
├── components/
│   ├── PlaceholderScreen.tsx # scaffold stub
│   └── ui/                   # Design-system primitives (no feature logic)
│
├── features/                 # One folder per domain; self-contained
│   ├── auth/
│   │   ├── api.ts            # useLogin, useMe, useLogout, ...
│   │   ├── schemas.ts        # Zod schemas w/ i18n error keys
│   │   ├── store.ts          # authStore (Zustand)
│   │   ├── session.ts        # ending a session for reset/invite links
│   │   ├── SessionBootstrapper.tsx
│   │   ├── components/       # LockoutBanner
│   │   └── screens/
│   ├── requests/             # Maintenance requests (tenant + maintainer)
│   │   ├── api.ts            # One hook per endpoint
│   │   ├── types.ts          # Domain types + enum arrays
│   │   ├── stateMachine.ts   # availableActions(status × role × pending)
│   │   ├── statusTone.ts     # status → Pill tone
│   │   ├── components/       # RequestCard, Timeline, PhotoGallery, ...
│   │   ├── screens/          # Home, MaintainerHome, MyRequests, MaintainerRequests,
│   │   │                     # SubmitRequest, RequestDetail, ResolveRequest
│   │   └── __tests__/
│   ├── announcements/
│   ├── expenses/
│   ├── buildings/
│   ├── invitations/
│   ├── notifications/        # Feed + deep-link resolver + push handler
│   ├── devices/              # Push-token register/unregister/refresh (FCM)
│   └── profile/
│
├── lib/                      # Generic utilities
│   ├── date.ts               # date-fns wrappers
│   ├── env.ts                # EXPO_PUBLIC_* access (no dynamic keys)
│   ├── format.ts             # Intl.NumberFormat wrappers + PLACEHOLDER
│   ├── i18n.ts               # i18n-js config, t()
│   ├── network.ts            # NetInfo → TanStack onlineManager bridge
│   └── secureStore.ts        # expo-secure-store wrapper
│
├── locales/                  # en.json — flat JSON tree
├── navigation/
│   ├── RootNavigator.tsx     # Role switch + root-level deep-link screens
│   ├── UnauthedStack.tsx
│   ├── TenantTabs.tsx        # 4 tabs, each a nested stack
│   ├── MaintainerTabs.tsx    # 4 tabs; Expenses + Invitations nest under Profile
│   ├── AppTabBar.tsx         # floating glass tab bar with a center "+" action
│   ├── CreateMenu.tsx        # maintainer "+" menu (announcement/expense/invite)
│   ├── linking.ts            # expo-linking config
│   ├── authLinks.ts          # ends the session before reset/invite links open
│   └── types.ts              # ParamList per stack + RootParamList augmentation
│
└── theme/
    ├── tokens.ts             # color, status, priority, space, radius, shadow
    ├── themes.ts             # light + dark token sets (same keys)
    ├── ThemeProvider.tsx     # useTheme(), appearance preference
    ├── typography.ts         # 25 text styles, FONT_ASSETS for useFonts()
    └── index.ts              # barrel
```

**Rule of thumb:** screens, hooks, components, and types for one domain live
under one `features/<domain>/` folder. If you find yourself importing a screen
from another feature, either (a) that component belongs in `components/ui/`,
(b) the two features should merge, or (c) you're coupling across feature
boundaries — pass data down through route params instead.

---

## 5. The API client

[src/api/client.ts](src/api/client.ts) is the only module that speaks HTTP.

```ts
// Every call goes through this surface
export const api = {
  get: <T>(url, params?) => Promise<ApiResponse<T>>,
  post: <T>(url, data?) => Promise<ApiResponse<T>>,
  patch: <T>(url, data?) => Promise<ApiResponse<T>>,
  put: <T>(url, data?) => Promise<ApiResponse<T>>,
  delete: <T>(url, data?) => Promise<ApiResponse<T>>,
  upload: <T>(url, form) => Promise<ApiResponse<T>>, // multipart
};
```

### Interceptors

- **Request:** attaches `Authorization: Bearer <token>` from `authStore.getState().token`.
- **Response (success):** the raw response is `{ success, data, message, statusCode, timestamp }`. Our `unwrap()` reshapes it into `{ data, pagination?, unreadCount? }` so hooks see just the payload.
- **Response (error):** maps to a typed `ApiError(statusCode, message, errors[], details)`.
  - `401` → global `authStore.signOut()`.
  - `423` → `err.lockoutUntil` exposes the ISO unlock timestamp.
  - `409` / `400` / `404` / `403` have narrowing getters (`err.isConflict`, etc.).

### File uploads

Multipart uploads use `api.upload()` with a `FormData`. Backend field names
matter — match them exactly:

| Endpoint                                  | Multipart field                                                 |
| ----------------------------------------- | --------------------------------------------------------------- |
| `POST /maintenance-requests`              | `photos`                                                        |
| `POST /maintenance-requests/:id/resolve`  | `evidence`, optional custom PDF as another `evidence` entry     |
| `POST /maintenance-requests/:id/sign-off` | `signedPdf`                                                     |
| `POST /expenses`                          | `receipt`                                                       |

React Native's `FormData` accepts `{ uri, name, type }` for files, but TS types
it as `string | Blob`. Cast through `as unknown as Blob` (see [requests/api.ts](src/features/requests/api.ts)).
All uploads are capped at 10 MB per file (client-side — see
[PhotoPickerField](src/features/requests/components/PhotoPickerField.tsx)).

### Envelope + pagination

```ts
type ApiResponse<T> = { data: T; pagination?: PaginationMeta; unreadCount?: number };
type PaginationMeta = { page: number; limit: number; total: number };
```

Paginated endpoints use `useInfiniteQuery` with `getNextPageParam` reading the
pagination meta:

```ts
getNextPageParam: (last, pages) => {
  const total = last.pagination?.total ?? 0;
  const fetched = pages.length * limit;
  return fetched < total ? pages.length + 1 : undefined;
},
```

---

## 6. Navigation

### The three layers

1. **RootNavigator** (`src/navigation/RootNavigator.tsx`) — a native-stack with
   one role root mounted at a time, chosen by role:

   ```ts
   {role === 'tenant'     ? <Stack.Screen name="TenantRoot"     component={TenantTabs}     />
    : role === 'maintainer' ? <Stack.Screen name="MaintainerRoot" component={MaintainerTabs} />
    :                         <Stack.Screen name="Unauthed"       component={UnauthedStack}  />}
   ```

   `ResetPassword` and `InvitationAccept` are also registered at the root, in
   every auth state, so `reset/:token` and `invite/:token` links resolve even
   while signed in (see [Deep links](#deep-links)).

   A `super_admin` user has no mobile shell and falls through to the Unauthed
   stack; admin work happens through the API's `/admin/*` endpoints.

2. **Role tabs** (TenantTabs, MaintainerTabs) — bottom-tab navigators rendered
   through [AppTabBar](src/navigation/AppTabBar.tsx), a floating
   `GlassSurface` pill with a raised center "+" button. Each tab hosts its own
   native-stack. Tenant tabs are Home, Requests, Updates, Profile, and "+"
   opens Submit Request. Maintainer tabs are Home, Requests, Buildings,
   Profile, and "+" opens [CreateMenu](src/navigation/CreateMenu.tsx)
   (announcement / expense / invitation). Maintainer announcements live in the
   Home stack; Expenses and Invitations are nested stacks reached from Profile.
3. **Nested stacks** — each tab's stack contains the list screen + any
   drill-downs and modals.

### Typed param lists

Every stack has a `ParamList` type in [navigation/types.ts](src/navigation/types.ts).
The `RootParamList` interface is augmented globally so `useNavigation()`
without a generic still gets autocomplete for top-level targets:

```ts
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
```

### Deep links

Scheme: `habitare://` (also `https://habitare.app` and the dev client's
`Linking.createURL('/')`). Config in [navigation/linking.ts](src/navigation/linking.ts).
Currently mapped:

- `habitare://sign-in`
- `habitare://forgot-password`
- `habitare://reset/:token`
- `habitare://invite/:token`

`reset` and `invite` are signed-out flows: [authLinks.ts](src/navigation/authLinks.ts)
ends any live session before React Navigation receives the URL, and the
screens repeat the check on mount.

Push notifications use a separate pathway — see [§8](#8-push-notifications).

### Role-neutral shared screens

A screen that both roles see (e.g. `RequestDetailScreen`, the profile screens)
is registered under a different name in each role's stack —
`TenantRequestDetail` and `MaintainerRequestDetail` both point to the **same
component file**. The component uses a loose route type —
`RouteProp<{ Detail: { id: string } }, 'Detail'>` — since all it needs is the
`id`, and reads `role` from the auth store for anything role-specific (which
actions to offer, whether to show the tenant card).

Navigation _into_ a shared screen from role-agnostic code (push handling, the
notifications feed) goes through `resolveDeepLink`, which picks the right
route name per role — see [§8](#8-push-notifications).

---

## 7. Auth lifecycle

### Boot

```
App.tsx mounts
  └─ authStore.hydrate()        reads token from SecureStore
      └─ setState({ token, isHydrated: true })
           └─ <SessionBootstrapper />
               └─ useMe(enabled = token && !user)
                   ├─ 200 → setUser(response)
                   └─ 401 → interceptor calls authStore.signOut()
```

Splash screen stays visible until fonts + hydration complete (see [App.tsx](App.tsx)).

### Login

```ts
const login = useLogin();
login.mutate(
  { email, password },
  {
    onSuccess: () => {
      void registerPushToken(); // best-effort, never blocks
    },
    onError: (err) => {
      if (isApiError(err) && err.isLocked && err.lockoutUntil) {
        setLockoutUntil(err.lockoutUntil);
        // <LockoutBanner> displays a live mm:ss countdown
      }
    },
  },
);
```

`useLogin` itself calls `authStore.setSession(token, user)` on success — the
screen doesn't need to store the token manually.

### Logout

```ts
const logout = useLogout();
await unregisterPushToken(); // best-effort DELETE /devices/:token
logout.mutate(); // POST /auth/logout → signOut() → queryClient.clear()
```

`queryClient.clear()` drops every cached query so the next user starts fresh.

### Offline behavior

Connectivity is bridged into TanStack Query in [src/lib/network.ts](src/lib/network.ts):
`initNetworkMonitoring()` (called once in App.tsx) feeds NetInfo state into
`onlineManager`, so queries **pause** while offline and resume + refetch on
reconnect (`refetchOnReconnect: true`). The retry policy in
[src/api/queryClient.ts](src/api/queryClient.ts) skips retries for
deterministic 4xx `ApiError`s and retries network/5xx twice.

UI surfaces:

- `<OfflineBanner />` (App.tsx) — global pill that slides in while offline
  and flashes "back online" on reconnect.
- `<ErrorState error={q.error} onRetry={() => q.refetch()} />` — per-screen
  failure state; shows offline copy when `useIsOnline()` is false or the
  error is a network-level `ApiError` (`statusCode === 0`, see
  `ApiError.isNetwork`).

### 401 handler

The axios response interceptor catches every 401 and calls
`authStore.signOut()`. The root navigator re-renders to the Unauthed stack.
Individual screens don't need to handle 401 — they'll unmount.

### Lockout (423)

The `/auth/login` endpoint returns HTTP 423 with `details.lockout_until` after
5 failed attempts in 15 min. Our `ApiError` exposes this via `err.lockoutUntil`.
The [LockoutBanner](src/features/auth/components/LockoutBanner.tsx) uses
`countdownSeconds(iso)` + `formatCountdown(s)` from [lib/date.ts](src/lib/date.ts)
to tick down every second.

---

## 8. Push notifications

### Registration (on login)

The backend delivers through `firebase-admin`, so it needs a raw **FCM
registration token** — not an Expo push token, and not the APNs token
`expo-notifications` returns on iOS. Permission is requested through
`expo-notifications`; the token comes from `@react-native-firebase/messaging`
(RNFB 26, modular API only — there is no default export and no `messaging()`
callable):

```ts
// src/features/devices/api.ts (simplified)
export async function registerPushToken() {
  const pushToken = await getFcmToken(); // null in Expo Go, on a simulator, or without permission
  if (!pushToken) return;
  await api.post('/devices', { token: pushToken, platform: 'IOS' | 'ANDROID' });
  await secureStore.setPushToken(pushToken);
}
```

Registration is **best-effort** — a network failure or missing permissions
must never block sign-in. The function catches all errors silently.
`attachPushTokenRefresh()` (called once in App.tsx) re-posts the token to
`/devices` when FCM rotates it, but only while signed in.

**Expo Go has no Firebase native module.** `@react-native-firebase/messaging`
is `require`d lazily and only outside Expo Go, so push registration becomes a
no-op there. Keep it a conditional `require` — a static import crashes the app
on load in Expo Go.

### Handling (foreground / background / cold launch)

[src/features/notifications/pushHandler.ts](src/features/notifications/pushHandler.ts)
wires all three:

- **Foreground:** `Notifications.setNotificationHandler` returns
  `{ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }` so iOS still surfaces the banner while the app is active.
- **Background tap:** `addNotificationResponseReceivedListener` fires when the
  user taps a delivered notification.
- **Cold launch:** `getLastNotificationResponseAsync()` checks whether the app
  was _launched_ by a tap; if so, we replay the response into the same handler.

All three call `resolveDeepLink(link, navigationRef, role)` (skipped when
signed out or for `super_admin`) which routes based on the notification's
`data.deepLink` object:

```ts
// backend payload shape
data.deepLink = { requestId?, announcementId?, proposalId? };
```

`resolveDeepLink` accepts either a `NavigationProp` (inside a screen) or a
`NavigationContainerRef` (from the root App — where the push handler lives).
See [deepLinkResolver.ts](src/features/notifications/deepLinkResolver.ts).

### Android channel

Created lazily on first notification handler attach — `IMPORTANCE.HIGH` with
a fixed orange light color (`#E8502A`, which predates the Aqua palette).

### Real push vs Expo Go

Expo Go can show local notifications, but it cannot register for real
backend-sent pushes (see above). For end-to-end push testing, build a
development client (`eas build --profile development` or `npx expo run:ios`).
Device builds need the Firebase config files — `GoogleService-Info.plist` and
`google-services.json` — which are gitignored and must be supplied out of
band; without them a prebuild fails.

---

## 9. Internationalization

The app ships **English only** (`src/locales/en.json`); the Spanish locale was
removed. The `t()` plumbing (i18n-js) stays so copy lives in one flat JSON
tree instead of components, and a future locale is a one-file addition.

Keys are namespaced by feature: `auth.*`, `requests.*`, `announcements.*`, etc.
Interpolation uses `{{name}}` syntax (i18n-js).

### Usage

```ts
import { t } from '@/lib/i18n';

<Text>{t('auth.lockedBody', { countdown: '4:23' })}</Text>
```

### Error messages from Zod

Schemas use i18n **keys**, not literals:

```ts
z.string().email('auth.invalidEmail');
```

The screen resolves them at render:

```ts
error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
```

### Rules

- **Never** put a user-visible string in a component. Always use `t()`.
- Backend enum values (`PLUMBING`, `URGENT`) stay in English on the wire; we
  map them on display via `requests.category.PLUMBING` etc.
- The backend `user.language` column still exists (may hold `es` for legacy
  rows); the client ignores it and always renders English.

---

## 10. Design system

The "Aqua Liquid-Glass" design: an aqua-teal accent used sparingly, cool-slate
neutrals, generous rounding, and iOS 26 Liquid Glass surfaces where available.
Light and dark are both first-class.

Tokens live in [src/theme/](src/theme/), and components read them at render
time through `useTheme()`, so every primitive follows the active light/dark
scheme. Components style with these tokens via the `style` prop; no component
uses NativeWind `className` today. `tailwind.config.js` still carries the
pre-redesign palette and fonts, so don't treat it as a source of truth.

### Tokens ([src/theme/tokens.ts](src/theme/tokens.ts), [themes.ts](src/theme/themes.ts))

- **Color:** a canonical palette (`accent`, `accentSoft`, `ink`, `sub`, `faint`, `canvas`, `surface`, `surfaceAlt`, `hairline`, …), semantic tones (`ok`, `warn`, `danger`, `info` + `*Soft`), and back-compat aliases for the old token names (`bg`, `paper`, `inkMute`, …). New code should prefer the canonical names. `status` (open / acknowledged / inProgress / resolved, each `solid` + `soft`) and `priority` maps sit alongside. `themes.ts` defines a dark set with identical keys. Read colors from `useTheme().colors`; never hardcode a hex in a component.
- **Space:** 8pt base + 4pt fine — `space[5]` = 20 (default screen padding).
- **Radius:** `xs:6 → 5xl:28`, plus semantic `card:20`, `input:14`, `button:999`, `pill:999`. Prefer the semantic keys.
- **Shadow:** `card` (soft, cool), `fab` (accent-tinted), `phone` (multi-layer elevation). In dark mode, depth comes from lighter surfaces + hairline borders instead of shadows.
- **MIN_TAP_TARGET:** 44 — enforced by `Button`, followed by every other interactive primitive.

### Typography ([src/theme/typography.ts](src/theme/typography.ts))

25 text styles across three families:

- **Clash Display** (display, bundled in `assets/fonts/`) — display/{hero,section,greeting,screen-title,card-title,stat-large,stat-medium,stat-small}, title/app
- **Inter** (UI, via `@expo-google-fonts/inter`) — body/{lead,default,small}, ui/{label-strong,label,button,chip,pill,tab,caption,tiny}, eyebrow, eyebrow/accent
- **Platform monospace** (Menlo on iOS, `monospace` on Android; nothing bundled) — mono/data, mono/label, mono/tag

Typography tokens carry no color: `Text` resolves each variant's semantic
color role (`ink` / `sub` / `faint` / `accent`) against the active theme.

Fonts load via `useFonts(FONT_ASSETS)` in App.tsx. The `Text` primitive picks a
style by variant:

```ts
<Text variant="display/hero">Welcome back.</Text>
```

### The accent word rule

**Exactly one word or punctuation mark per hero uses the accent treatment**
(Clash Display Bold + the theme accent color) — "the one brand moment." The
component is still called `AccentItalic`, but it no longer renders italic.

```tsx
<Text variant="display/hero">
  {t('auth.signInHeroPrefix')}
  <AccentItalic>{t('auth.signInHeroItalic')}</AccentItalic>
  {t('auth.signInHeroSuffix')}
</Text>
```

Keep locale strings split into prefix/accent/suffix so a future translation can
move the accented word naturally (in English: "Welcome **back**.").

### Primitives ([src/components/ui/](src/components/ui/))

| Primitive                          | Purpose                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `Text`                             | Typography by variant; color from the active theme                                                                                         |
| `AccentItalic`                     | The one-accent-word rule                                                                                                                   |
| `Button`                           | Primary / accent / secondary / ghost / danger, md / lg sizes, loading state                                                                |
| `Input`                            | Label + error + hint + optional right-action (show/hide password)                                                                          |
| `Chip`                             | Pill-shaped selectable (filter chips, small selectors)                                                                                     |
| `Pill`                             | Tone-colored label (status, priority, badges)                                                                                              |
| `Card`                             | Surface background + hairline border + optional shadow (shadow dropped in dark mode)                                                       |
| `GlassSurface`                     | Native Liquid Glass (`expo-glass-effect`) on iOS 26+ dev builds, frosted translucent fallback elsewhere; for tab bars, action bars, sheets |
| `Banner`                           | Tone-colored info/ok/warn/danger/accent block                                                                                              |
| `Screen`                           | SafeAreaView + consistent 20px horizontal padding                                                                                          |
| `HeroHeader`                       | Aqua-teal gradient header, rounded bottom corners; host it in `<Screen edges={[]} padding={0}>`                                            |
| `FAB`                              | Floating action button (accent or ink tone)                                                                                                |
| `PickerSheet` / `DropdownField`    | Bottom-sheet picker and the field that opens it                                                                                            |
| `ListGroup` / `ListRow`            | iOS-style grouped list — one surface, inset hairlines between rows                                                                         |
| `CategoryBadge`                    | Gradient icon tile for a request category                                                                                                  |
| `Stepper`                          | Horizontal lifecycle stepper (request progress)                                                                                            |
| `StatTile`                         | Tinted KPI tile with optional corner sparkline                                                                                             |
| `Sparkline` / `AreaChart` / `Ring` | Small SVG charts and a circular progress ring                                                                                              |
| `EmptyState`                       | Centered title + body + optional action                                                                                                    |
| `ErrorState`                       | Query-failure state; auto-detects offline vs server error, offers retry                                                                    |
| `OfflineBanner`                    | Global connectivity pill above the navigator (mounted in App.tsx)                                                                          |
| `Skeleton`                         | Pulsing placeholder rectangle                                                                                                              |

Feature-specific components (RequestCard, AnnouncementCard, etc.) live in
`features/*/components/`, not here.

### Pressable styling: never pass `style` as a function

NativeWind's css-interop spreads the `style` prop into a plain object, so
`style={({ pressed }) => ...}` on a `Pressable` silently becomes `{}` at
runtime. Put the styles on an inner `View` and use `Pressable`'s
children-as-function for pressed state:

```tsx
<Pressable onPress={onPress}>
  {({ pressed }) => <View style={[styles.row, pressed && { opacity: 0.6 }]}>{children}</View>}
</Pressable>
```

An ESLint rule in [eslint.config.mjs](eslint.config.mjs) blocks the
style-as-function pattern.

---

## 11. Forms

Every form uses **React Hook Form + Zod**, with error messages as i18n keys.

### Canonical pattern

```ts
// src/features/auth/schemas.ts
export const loginSchema = z.object({
  email: z.string().trim().email('auth.invalidEmail'),
  password: z.string().min(1, 'auth.passwordRequired'),
});
export type LoginInput = z.infer<typeof loginSchema>;
```

```tsx
// SignInScreen.tsx
const { control, handleSubmit } = useForm<LoginInput>({
  resolver: zodResolver(loginSchema),
  defaultValues: { email: '', password: '' },
  mode: 'onBlur',
});

const onSubmit = handleSubmit((values) => {
  login.mutate(values);
});

<Controller
  control={control}
  name="email"
  render={({ field, fieldState }) => (
    <Input
      label={t('auth.email')}
      value={field.value}
      onChangeText={field.onChange}
      onBlur={field.onBlur}
      error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
    />
  )}
/>;
```

### Why not uncontrolled refs?

Zod cross-field validation (password-confirm, date-after-now) is cleaner when
RHF owns the values. `mode: 'onBlur'` avoids noisy on-change errors while the
user is typing.

### Custom types (amount parsing, etc.)

Zod's `.transform()` changes the output type, which confuses RHF's generic
inference. Simpler: validate as string, convert at submit time:

```ts
const schema = z.object({
  amount: z.string().refine((v) => Number(v.replace(',', '.')) > 0, 'expenses.amountInvalid'),
});
// on submit:
create.mutate({ ...values, amount: Number(values.amount.replace(',', '.')) });
```

---

## 12. The request state machine

[`src/features/requests/stateMachine.ts`](src/features/requests/stateMachine.ts)
encodes the backend's maintenance-request state transitions (documented in
[`../api/PROJECT_DOCUMENTATION.md`](../api/PROJECT_DOCUMENTATION.md) §1, "Request
lifecycle (state machine)"). The screen doesn't decide what a
role can do — it asks.

```ts
import { availableActions, buildActionContext } from '@/features/requests/stateMachine';

const ctx = buildActionContext(request.status, role, proposals);
const actions = availableActions(ctx);

if (actions.includes('ACKNOWLEDGE')) {
  // show the acknowledge button
}
```

### States

```
OPEN → ACKNOWLEDGED → IN_PROGRESS → RESOLVED → CLOSED
                                       ↓
                                     DISPUTED

CLOSE_WITHOUT_RESOLVING → CLOSED  (maintainer escape hatch, an action, not a status)
```

### Actions by state × role

| Status                           | Tenant                     | Maintainer                                  |
| -------------------------------- | -------------------------- | ------------------------------------------- |
| OPEN                             | —                          | ACKNOWLEDGE, CLOSE_WITHOUT_RESOLVING        |
| ACKNOWLEDGED                     | PROPOSE_SCHEDULE\*         | PROPOSE_SCHEDULE\*, CLOSE_WITHOUT_RESOLVING |
| Pending proposal from maintainer | ACCEPT / DECLINE / COUNTER | —                                           |
| Pending proposal from tenant     | —                          | ACCEPT / DECLINE / COUNTER                  |
| IN_PROGRESS                      | —                          | RESOLVE                                     |
| RESOLVED                         | SIGN_OFF, DISPUTE          | —                                           |
| Any                              | COMMENT                    | COMMENT                                     |

\* only if no proposal is pending.

This is tested in [stateMachine.test.ts](src/features/requests/__tests__/stateMachine.test.ts)
— 12 cases covering role gating, pending-proposal interactions, universal
actions. If you change the matrix, update the test.

---

## 13. Recipes

### Add a new API endpoint

Say the backend adds `GET /buildings/:id/inspections`. For the server half
and the full cross-app checklist (DTO → controller → contract → client hook →
screen → i18n key), see the `vertical-slice` skill in `.claude/skills/`.

1. **Define the domain type** in `src/features/buildings/types.ts`:
   ```ts
   export type Inspection = { id: string; date: string; passed: boolean; notes?: string };
   ```
2. **Add the hook** in `src/features/buildings/api.ts`:
   ```ts
   export function useInspections(buildingId: string | undefined) {
     return useQuery({
       queryKey: ['buildings', 'inspections', buildingId],
       enabled: Boolean(buildingId),
       queryFn: async () => {
         if (!buildingId) throw new Error('buildingId required');
         const res = await api.get<Inspection[]>(`/buildings/${buildingId}/inspections`);
         return res.data;
       },
     });
   }
   ```
3. **Regenerate the contract** after any DTO or controller change, from the
   repo root:
   ```bash
   npm run contract   # dumps OpenAPI from apps/api, then regenerates src/api/types.generated.ts
   ```
4. **Use it in a screen** — no other wiring needed.

For **mutations**, add `onSuccess` with `queryClient.invalidateQueries({ queryKey: ['buildings'] })`.

### Add a new screen

Let's add a maintainer `Reports` tab (imaginary).

1. **Create the screen:** `src/features/reports/screens/ReportsScreen.tsx`.
2. **Declare the route** in [navigation/types.ts](src/navigation/types.ts):
   ```ts
   export type MaintainerReportsStackParamList = {
     MaintainerReportsList: undefined;
     MaintainerReportDetail: { id: string };
   };
   // add to MaintainerTabParamList:
   MaintainerReports: NavigatorScreenParams<MaintainerReportsStackParamList>;
   ```
3. **Register the stack** in [MaintainerTabs.tsx](src/navigation/MaintainerTabs.tsx):
   ```ts
   const Reports = createNativeStackNavigator<MaintainerReportsStackParamList>();
   function ReportsStack() { /* ... */ }
   <Tab.Screen name="MaintainerReports" component={ReportsStack} options={{ title: t('nav.reports'), tabBarIcon: tabIcon('bar-chart-outline') }} />
   ```
   `AppTabBar` splits tabs evenly around the center "+" slot, so keep the tab
   count even — or, like Expenses and Invitations, nest the stack under
   Profile instead of adding a tab.
4. **Add nav label** to `locales/en.json` under `nav.reports`.
5. **Done.** Tabs are type-checked end-to-end so a typo won't compile.

### Add a new form

Follow the RHF + Zod canonical pattern ([§11](#11-forms)). Put the schema next
to the API hook so both stay in sync:

```
src/features/<domain>/
├── api.ts        ← mutation hook
└── schemas.ts    ← Zod schema that validates its input
```

### Add support for a new role

`super_admin` already exists in the client `Role` type but has no shell. Giving
it one (or adding any other role) would need:

1. A new tab param list + tab navigator.
2. A branch in [RootNavigator](src/navigation/RootNavigator.tsx) and
   [rootRoute.ts](src/navigation/rootRoute.ts).
3. Role handling in [deepLinkResolver](src/features/notifications/deepLinkResolver.ts)
   (and drop the `super_admin` early-returns in `pushHandler.ts` and
   `NotificationsScreen`).
4. A `roles.<role>` translation key (`roles.super_admin` exists).
5. Backend endpoints under `/admin/*` already exist; add API hooks per
   feature.

### End-to-end worked example: adding "Mark expense as reimbursed"

Suppose we want a maintainer to flip `expense.reimbursed` on an expense (an
imaginary field).

1. **Backend adds** `PATCH /expenses/:id/reimburse { reimbursed: boolean }`
   in `apps/api`, then `npm run contract` from the repo root.
2. **Add hook** in [features/expenses/api.ts](src/features/expenses/api.ts):
   ```ts
   export function useReimburseExpense() {
     const queryClient = useQueryClient();
     return useMutation({
       mutationFn: async (input: { id: string; reimbursed: boolean }) => {
         const res = await api.patch<Expense>(`/expenses/${input.id}/reimburse`, {
           reimbursed: input.reimbursed,
         });
         return res.data;
       },
       onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: expenseKeys.all });
       },
     });
   }
   ```
3. **Add strings** to `locales/en.json` under `expenses`:
   ```json
   "reimburse": "Mark as reimbursed",
   "unreimburse": "Unmark reimbursed"
   ```
4. **Render in each row of [ExpensesListScreen](src/features/expenses/screens/ExpensesListScreen.tsx):**
   ```tsx
   const reimburse = useReimburseExpense();
   <Button
     label={t(e.reimbursed ? 'expenses.unreimburse' : 'expenses.reimburse')}
     onPress={() => reimburse.mutate({ id: e.id, reimbursed: !e.reimbursed })}
     loading={reimburse.isPending}
   />;
   ```
5. **Write a test** if there's non-trivial logic. Invalidation here is simple;
   skip.

Total: ~15 lines of new code, fully typed, fully translatable.

---

## 14. Testing strategy

### What we test

- **Pure utilities** — envelope unwrap, ApiError classification, countdown
  math, date formatting.
- **Zod schemas** — every form schema gets a test for required fields,
  min-length, and cross-field rules.
- **State machine** — every role × status × pending-proposal cell.
- **Deep-link resolver** — tenant and maintainer routing for request and
  announcement links, plus the no-op for an empty link.
- **Type/tone mappers** — e.g. `statusTone('OPEN')` → `'accent'`.

### What we don't test (yet)

- **Screen rendering** — React Native Testing Library covers a few flows
  (invitation accept, deep-link navigation, the maintainer create menu) but
  not every screen. The bang-per-buck is better at the E2E layer.
- **End-to-end flows** — Maestro is the planned tool; nothing is wired yet.
  The intent is `e2e/tenant-core.yaml` and `e2e/maintainer-core.yaml` against
  a seeded backend.
- **Enum parity** — no Jest test catches a client union that disagrees with
  the server; it is a CI job instead. Run
  `node .claude/skills/enum-parity/check.mjs` from the repo root
  (see [§17](#enum-drift-and-directional-case)).

### Adding a test

Co-locate under `__tests__/` in the same feature:

```
src/features/requests/
├── __tests__/
│   ├── stateMachine.test.ts
│   └── statusTone.test.ts
├── stateMachine.ts
└── statusTone.ts
```

Jest config ([jest.config.js](jest.config.js)) uses `jest-expo` preset with the
`@/` alias mapped. Mocks for `expo-secure-store`, `expo-notifications`,
`expo-asset` and `expo-linking` live in [jest.setup.ts](jest.setup.ts) —
extend as new Expo modules get tested.

Run: `npm test` (once) or `npm run test:watch` (dev loop).

---

## 15. Known backend gaps

The client renders gracefully around these — don't try to "fix" them:

| Area                                     | State                                                          | UI behavior                                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Duplicate-request detection              | not implemented; the create DTO has no `force` flag            | client submits without warning; if the backend later adds 409 for duplicates we'll surface it via `ApiError.isConflict` |
| `notificationPrefs` (push / urgent-only) | stored via `PATCH /auth/me`, not consulted when sending pushes | the settings screen saves them, but every push is sent regardless — so `EMERGENCY` announcements need no bypass yet     |
| `notification.readAt`                    | synthesized from `createdAt`                                   | we only display `timeAgo`, so no visible bug                                                                            |
| Cursor pagination                        | not implemented                                                | offset pagination (page + limit) — acceptable under ~1000 items                                                         |

When a gap is closed server-side, update the client path that works around it.
Keep the `ApiError` handling paths — they harden the UI regardless.

---

## 16. Release gates

**Pre-commit (Husky + lint-staged):** [.husky/pre-commit](.husky/pre-commit) runs

```
npx lint-staged         # ESLint + Prettier on staged *.ts{,x} + formatting on md/json/yml/css
npx tsc --noEmit        # whole-project typecheck
```

Since the move into the monorepo the hook is not installed automatically:
husky's `prepare` script runs inside `apps/mobile`, which has no `.git`, so
`npm run setup` leaves `core.hooksPath` unset. Run the two commands yourself
before committing.

**Before opening a PR:**

```
bash .claude/skills/preflight/run.sh   # from the repo root: typecheck, lint, tests, enum parity for both apps
npx expo-doctor
npx expo start --clear                 # smoke test on iOS + Android simulators
```

The `preflight` skill separates this repo's known pre-existing failures from
real breakage. For this app alone, `npm run typecheck`, `npm run lint` and
`npm test` inside `apps/mobile` are the same checks.

**Before tagging a release:**

- Maestro E2E passes against the staging backend (once the flows are wired — see [§14](#14-testing-strategy)).
- Device matrix smoke on iPhone 15 + iPhone SE + Pixel 7 + small Android.
- Accessibility spot-check (VoiceOver on iOS, TalkBack on Android).
- Cold-start <2.5s on Pixel 7 baseline.

---

## 17. Troubleshooting

### "Cannot find module '@/...'"

TS server lost its mapping. Restart it (VS Code: Cmd-Shift-P → "TypeScript:
Restart TS Server"). If that doesn't fix it, check `tsconfig.json` still has:

```json
"paths": { "@/*": ["./src/*"] }
```

### Metro "Unable to resolve module"

Usually a newly installed package not picked up. Kill Metro, then:

```
npx expo start --clear
```

If the module is a native one, you need a new development build — rebuild via
`eas build --profile development` or `npx expo run:ios`.

### "Missing react-native-worklets/plugin"

Reanimated v4 needs the `react-native-worklets` peer. It's already in
`package.json`; if it's missing locally:

```
npx expo install react-native-worklets
```

### Tests fail with "Cannot find module 'babel-preset-expo'"

Dev dep missing:

```
npm install --save-dev --legacy-peer-deps babel-preset-expo
```

### Login works locally but not on Android emulator / device

On a device, `localhost` means the device itself. [src/lib/env.ts](src/lib/env.ts)
handles the common case: a loopback `EXPO_PUBLIC_API_URL` is rewritten at
runtime to the host Expo used to reach Metro (`hostUri`), keeping the port and
path, so the `.env.example` value works on simulators and devices alike. An
explicit host is never rewritten, and release builds have no `hostUri`.

If requests still fail (for example, Metro reached through a tunnel), set an
explicit host:

```
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/api/v1     # Android emulator special host
# or for a real device:
EXPO_PUBLIC_API_URL=http://<your-mac-LAN-ip>:3000/api/v1
```

### `npm run contract` fails or hangs with no output

Run it from the repo root: it dumps `../api/openapi.generated.json`
(`nest build && node dist/scripts/dump-openapi.js`) and then runs this app's
`api:types`. If the dump exits 1 with no output at all, `apps/api/.env` is
missing — the API fails config validation silently. Copy `.env.example` in
both apps.

### Prebuild fails on Firebase config

`GoogleService-Info.plist` and `google-services.json` are gitignored and must
be supplied out of band before `npx expo prebuild` / `expo run:*` / an EAS
build.

### Enum drift and directional case

A valid-looking value that comes back as a 400 is usually enum drift. The
client re-declares server enums as string-literal unions in
`features/*/types.ts`; a mismatch is a runtime 400, never a compile error, so
neither typecheck nor the tests catch it. When touching an enum, change both
sides (or switch the call site to the generated types), then run from the repo
root:

```
node .claude/skills/enum-parity/check.mjs
```

**Case is directional.** Requests are validated uppercase by `@IsEnum`, but
responses lowercase `user.role`, `invitation.role` and `notification.type`.
Request status, category and priority are uppercase both ways. A single union
spanning both directions looks correct against whichever half you test —
declare two types instead, as [features/invitations/types.ts](src/features/invitations/types.ts)
does (`InvitationRole` for what is sent, `InvitationViewRole` for what is
received).

One disagreement is known and baselined in
`.claude/skills/enum-parity/known-drift.json`: `features/expenses/types.ts`
re-exports the six request categories as `EXPENSE_CATEGORIES`, so the server's
`CLEANING`, `LANDSCAPING` and `GENERAL` expense categories are unreachable from
the app.

### 401 loop on launch

The stored token is stale. The interceptor should clear it, but if you're
stuck, nuke SecureStore:

```ts
// In dev console / LogBox:
import { secureStore } from '@/lib/secureStore';
secureStore.clearToken();
```

Or uninstall + reinstall the app on the simulator.

### "Text strings must be rendered within a <Text> component"

You're rendering a bare string somewhere it shouldn't be. Usually a stray
expression like `{someVariable && ' · '}` that evaluates to a string outside a
`<Text>`. Wrap it in `<Text>`.

---

## Further reading

- [README.md](README.md) — quick start, scripts, stack summary
- [`../../CLAUDE.md`](../../CLAUDE.md) — repo-wide commands, contract workflow, gotchas
- [`../api/PROJECT_DOCUMENTATION.md`](../api/PROJECT_DOCUMENTATION.md) — backend auth, request lifecycle, known gaps
- [Figma Foundations](https://www.figma.com/design/TZ0ouZT86FcD6Xql3zRnmb/) — original design tokens
