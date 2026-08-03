import { GlassView, isLiquidGlassAvailable, type GlassStyle } from 'expo-glass-effect';
import { type ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { radius as radii, useTheme } from '@/theme';

/**
 * Whether Apple's native Liquid Glass is available (iOS 26+ on a dev build).
 * Guarded so it degrades safely on Android / older iOS / Expo Go, where the
 * native module may be absent.
 */
function detectGlass(): boolean {
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

const SUPPORTS_GLASS = detectGlass();

export type GlassSurfaceProps = ViewProps & {
  /** Glass thickness — 'regular' for cards/sheets, 'clear' for lighter chrome. */
  glassStyle?: GlassStyle;
  /** Optional tint layered into the glass (e.g. an accent wash). */
  tintColor?: string;
  /** Corner radius; defaults to the card radius. */
  radius?: number;
  /** Whether the glass reacts to touch (use for bars / interactive controls). */
  interactive?: boolean;
  children?: ReactNode;
};

/**
 * A translucent surface backed by Apple's native Liquid Glass (`GlassView`)
 * when available, falling back to a frosted translucent view otherwise. Use it
 * for chrome that content should pass beneath — tab bars, action bars, floating
 * summaries, sheets — and for glass cards.
 */
export function GlassSurface({
  glassStyle = 'regular',
  tintColor,
  radius: r = radii.card,
  interactive = false,
  style,
  children,
  ...rest
}: GlassSurfaceProps) {
  const { isDark } = useTheme();

  if (SUPPORTS_GLASS) {
    return (
      <GlassView
        glassEffectStyle={glassStyle}
        tintColor={tintColor}
        isInteractive={interactive}
        colorScheme={isDark ? 'dark' : 'light'}
        style={[{ borderRadius: r, overflow: 'hidden' }, style]}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  // Fallback (Android / iOS < 26 / Expo Go): a translucent frosted surface.
  const bg = isDark ? 'rgba(26,33,46,0.72)' : 'rgba(255,255,255,0.72)';
  const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(19,25,36,0.08)';
  return (
    <View
      style={[
        {
          backgroundColor: tintColor ?? bg,
          borderRadius: r,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: border,
          overflow: 'hidden',
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
