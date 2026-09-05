import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import type { Category } from '@/features/requests/types';
import { radius } from '@/theme';

/**
 * The single declaration lives in features/requests/types.ts. A second
 * hand-written copy here is exactly what let the client drift to APPLIANCES
 * while the server accepted APPLIANCE (KAN-82); re-export instead of restating.
 */
export type RequestCategory = Category;

type CategoryConfig = { colors: readonly [string, string]; icon: keyof typeof Ionicons.glyphMap };

const CATEGORY: Record<RequestCategory, CategoryConfig> = {
  PLUMBING: { colors: ['#4C8DF6', '#2563EB'], icon: 'water' },
  ELECTRICAL: { colors: ['#F7B733', '#F0960E'], icon: 'flash' },
  HVAC: { colors: ['#6EE7A8', '#22A567'], icon: 'thermometer' },
  APPLIANCE: { colors: ['#38BDF8', '#0E9BC4'], icon: 'cube' },
  STRUCTURAL: { colors: ['#8E86FF', '#6A5CFF'], icon: 'home' },
  OTHER: { colors: ['#98A6B8', '#6E7A8C'], icon: 'ellipsis-horizontal' },
};

export type CategoryBadgeProps = {
  category: RequestCategory;
  /** Square size in px. Defaults to 38. */
  size?: number;
};

/**
 * Rounded-square gradient icon tile for a request category — the colorful,
 * instantly-recognizable badge used across request lists and detail headers.
 */
export function CategoryBadge({ category, size = 38 }: CategoryBadgeProps) {
  const cfg = CATEGORY[category] ?? CATEGORY.OTHER;
  return (
    <LinearGradient
      colors={cfg.colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        width: size,
        height: size,
        borderRadius: radius.input,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={cfg.icon} size={Math.round(size * 0.5)} color="#FFFFFF" />
    </LinearGradient>
  );
}
