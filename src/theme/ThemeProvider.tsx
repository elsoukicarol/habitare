import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { secureStore } from '@/lib/secureStore';

import {
  darkTheme,
  lightTheme,
  type ThemeColors,
  type ThemePriority,
  type ThemeStatus,
} from './themes';

/** User-facing appearance preference. `system` follows the OS setting. */
export type AppearanceMode = 'system' | 'light' | 'dark';
export type Scheme = 'light' | 'dark';

export type ThemeValue = {
  /** The stored preference (System / Light / Dark). */
  mode: AppearanceMode;
  /** The resolved scheme actually in effect right now. */
  scheme: Scheme;
  colors: ThemeColors;
  status: ThemeStatus;
  priority: ThemePriority;
  /** True when the dark set is active — use for elevation-vs-shadow decisions. */
  isDark: boolean;
  setMode: (mode: AppearanceMode) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

function isAppearanceMode(v: string | null): v is AppearanceMode {
  return v === 'system' || v === 'light' || v === 'dark';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const osScheme = useColorScheme();
  const [mode, setModeState] = useState<AppearanceMode>('system');

  // Hydrate the persisted preference once on mount.
  useEffect(() => {
    let active = true;
    secureStore
      .getAppearance()
      .then((stored) => {
        if (active && isAppearanceMode(stored)) setModeState(stored);
      })
      .catch(() => {
        /* ignore — fall back to system */
      });
    return () => {
      active = false;
    };
  }, []);

  const setMode = (next: AppearanceMode) => {
    setModeState(next);
    void secureStore.setAppearance(next).catch(() => {
      /* best-effort persistence */
    });
  };

  const scheme: Scheme = mode === 'system' ? (osScheme === 'dark' ? 'dark' : 'light') : mode;

  const value = useMemo<ThemeValue>(() => {
    const theme = scheme === 'dark' ? darkTheme : lightTheme;
    return {
      mode,
      scheme,
      colors: theme.colors,
      status: theme.status,
      priority: theme.priority,
      isDark: scheme === 'dark',
      setMode,
    };
  }, [mode, scheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}
