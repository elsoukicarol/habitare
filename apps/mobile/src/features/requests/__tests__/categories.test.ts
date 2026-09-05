import en from '@/locales/en.json';

import { categoryIcon } from '../icons';
import { CATEGORIES } from '../types';

/**
 * The client re-declares the server's RequestCategory enum by hand, because the
 * generated contract carries no schemas yet — all 24 DTOs come out as
 * `Record<string, never>` (KAN-83). Until that lands, this test is the only
 * thing standing between a typo and a runtime 400.
 *
 * Transcribed from apps/api/src/common/enums/request-category.enum.ts, which
 * the Baseline migration's DB enum also matches. When KAN-83 lands, replace
 * SERVER_CATEGORIES with the generated type and delete this comment.
 */
const SERVER_CATEGORIES = [
  'PLUMBING',
  'ELECTRICAL',
  'HVAC',
  'APPLIANCE',
  'STRUCTURAL',
  'OTHER',
] as const;

describe('request categories', () => {
  it('matches the server enum exactly', () => {
    // KAN-82: the client sent APPLIANCES (plural) and omitted HVAC entirely,
    // so an appliance request 400'd and HVAC could never be selected.
    expect([...CATEGORIES]).toEqual([...SERVER_CATEGORIES]);
  });

  it('has no plural or otherwise near-miss value', () => {
    expect(CATEGORIES).not.toContain('APPLIANCES');
  });

  it('gives every category an icon', () => {
    for (const category of CATEGORIES) {
      expect(categoryIcon[category]).toBeTruthy();
    }
  });

  it('gives every category a translated label', () => {
    // Adding a category without its string ships a raw enum name to the user.
    const labels = en.requests.category as Record<string, string>;
    for (const category of CATEGORIES) {
      expect(labels[category]).toBeTruthy();
    }
  });

  it('has no orphaned label for a category that no longer exists', () => {
    const labels = en.requests.category as Record<string, string>;
    for (const key of Object.keys(labels)) {
      expect(CATEGORIES).toContain(key);
    }
  });
});
