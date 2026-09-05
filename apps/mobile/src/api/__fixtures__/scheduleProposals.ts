import type { ScheduleProposal } from '@/features/requests/types';

import type { SuccessEnvelope } from '../envelope';

/**
 * GET /api/v1/maintenance-requests/:id/schedule
 *
 * Captured during the QA sweep, recorded on KAN-13 and KAN-33.
 *
 * The author field is `proposedBy`, with a flat `proposedById` alongside it.
 * The client used to declare and read `createdBy`, which the API has never
 * returned — the state machine crashed on `latestPending?.createdBy.role`
 * while a fixture using `createdBy` kept the suite green.
 */
export const pendingProposalByMaintainer: ScheduleProposal = {
  id: 'de5297d8',
  proposedDate: '2026-08-22T09:00:00.000Z',
  status: 'PENDING',
  proposedById: 'ce1e3b77',
  proposedBy: { id: 'ce1e3b77', name: 'Maintainer', role: 'maintainer' },
  createdAt: '2026-08-18T08:30:00.000Z',
};

export const pendingProposalByTenant: ScheduleProposal = {
  id: 'de5297d9',
  proposedDate: '2026-08-23T14:00:00.000Z',
  status: 'PENDING',
  proposedById: 'a1f2c3d4',
  proposedBy: { id: 'a1f2c3d4', name: 'Tenant', role: 'tenant' },
  createdAt: '2026-08-18T10:15:00.000Z',
};

/**
 * The relation is not always expanded — several payloads carry only the flat
 * `proposedById`. Any code reading through `proposedBy` must guard, which is
 * why `stateMachine.ts` uses `latestPending?.proposedBy?.role`.
 */
export const pendingProposalUnexpandedAuthor: ScheduleProposal = {
  id: 'de5297da',
  proposedDate: '2026-08-24T11:00:00.000Z',
  status: 'PENDING',
  proposedById: 'ce1e3b77',
  createdAt: '2026-08-18T11:00:00.000Z',
};

export const scheduleListResponse: SuccessEnvelope<ScheduleProposal[]> = {
  success: true,
  data: [pendingProposalByMaintainer],
};
