import type { ThemeColors, ThemeStatus } from '@/theme';

import type { RequestStatus } from './types';

export type StatusColorPair = { solid: string; soft: string };

/**
 * Exact solid + soft color pair for a request status, resolved against the
 * active theme's `status` palette (so light/dark both work). The four
 * happy-path statuses map to their palette entry; terminal/exception statuses
 * fall back to neutral (CLOSED) and the theme danger color (DISPUTED).
 */
export function statusColors(
  s: RequestStatus,
  palette: ThemeStatus,
  colors: ThemeColors,
): StatusColorPair {
  switch (s) {
    case 'OPEN':
      return palette.open;
    case 'ACKNOWLEDGED':
      return palette.acknowledged;
    case 'IN_PROGRESS':
      return palette.inProgress;
    case 'RESOLVED':
      return palette.resolved;
    case 'CLOSED':
      return { solid: colors.sub, soft: colors.surfaceAlt };
    case 'DISPUTED':
      return { solid: colors.danger, soft: colors.dangerSoft };
  }
}
