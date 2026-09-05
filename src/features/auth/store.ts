import { create } from 'zustand';

import { secureStore } from '@/lib/secureStore';

export type Role = 'tenant' | 'maintainer' | 'super_admin';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  language: 'es' | 'en';
  notificationPrefs?: {
    pushEnabled: boolean;
    urgentOnly: boolean;
    emailEnabled: boolean;
  };
};

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  isHydrated: boolean;
  isAuthenticating: boolean;
  /**
   * True when the session was ended by an incoming password-reset or
   * invitation deep link rather than by the user, so the screen that link
   * opened can explain why they are suddenly signed out.
   */
  linkEndedSession: boolean;
  hydrate: () => Promise<void>;
  /** `persist: false` keeps the session in memory only ("remember me" off). */
  setSession: (token: string, user: AuthUser, options?: { persist?: boolean }) => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  signOut: (options?: { endedByLink?: boolean }) => Promise<void>;
};

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  isHydrated: false,
  isAuthenticating: false,
  linkEndedSession: false,

  async hydrate() {
    const token = await secureStore.getToken();
    set({ token, isHydrated: true });
  },

  async setSession(token, user, options) {
    if (options?.persist === false) {
      await secureStore.clearToken();
    } else {
      await secureStore.setToken(token);
    }
    set({ token, user, linkEndedSession: false });
  },

  setUser(user) {
    set({ user });
  },

  async signOut(options) {
    try {
      await secureStore.clearToken();
    } catch {
      // A keychain failure must not leave a dead token in memory — the app
      // would keep rendering as signed in with credentials it can't use.
    }
    set({ token: null, user: null, linkEndedSession: options?.endedByLink === true });
  },
}));

export const selectToken = (s: AuthState): string | null => s.token;
export const selectUser = (s: AuthState): AuthUser | null => s.user;
export const selectRole = (s: AuthState): Role | null => s.user?.role ?? null;
export const selectLinkEndedSession = (s: AuthState): boolean => s.linkEndedSession;
