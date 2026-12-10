/**
 * Web stand-in for expo-secure-store, which has no web implementation. Backed
 * by localStorage, so values are NOT encrypted at rest: acceptable for the
 * public demo build only. Same surface as ./secureStore.ts.
 */
const TOKEN_KEY = 'habitare.authToken';
const PUSH_TOKEN_KEY = 'habitare.pushToken';
const APPEARANCE_KEY = 'habitare.appearance';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    // Access throws in some privacy modes; behave like an empty store.
    return null;
  }
}

function get(key: string): Promise<string | null> {
  return Promise.resolve(storage()?.getItem(key) ?? null);
}

function set(key: string, value: string): Promise<void> {
  storage()?.setItem(key, value);
  return Promise.resolve();
}

function remove(key: string): Promise<void> {
  storage()?.removeItem(key);
  return Promise.resolve();
}

export const secureStore = {
  getAppearance: () => get(APPEARANCE_KEY),
  setAppearance: (mode: string) => set(APPEARANCE_KEY, mode),
  getToken: () => get(TOKEN_KEY),
  setToken: (token: string) => set(TOKEN_KEY, token),
  clearToken: () => remove(TOKEN_KEY),
  getPushToken: () => get(PUSH_TOKEN_KEY),
  setPushToken: (token: string) => set(PUSH_TOKEN_KEY, token),
  clearPushToken: () => remove(PUSH_TOKEN_KEY),
};
