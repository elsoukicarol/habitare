import type { BuildingListItem } from '@/features/buildings/types';

import type { SuccessEnvelope } from '../envelope';

/**
 * GET /api/v1/buildings
 *
 * Captured during the QA sweep, recorded on KAN-17.
 *
 * This endpoint is the odd one out: it returns a **bare array** at `data` with
 * no `pagination` sibling and no nested `{ data, total, page, limit }` wrapper.
 * Callers that read `pagination.total` therefore get `undefined`, which is how
 * Maintainer Home came to display "0 buildings assigned" while the Buildings
 * tab listed the building correctly.
 */
export const buildingsListResponse: SuccessEnvelope<BuildingListItem[]> = {
  success: true,
  data: [
    {
      id: 'c8abb865',
      name: 'Casa del Mar',
      address: 'Carrer de la Mar 12, Valencia',
      colorway: 'warm-brown',
      unitCount: 8,
      occupiedCount: 5,
      maintainer: { id: 'ce1e3b77', name: 'Maintainer', role: 'maintainer' },
    },
  ],
};
