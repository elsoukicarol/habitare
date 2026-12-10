import type { User } from '../users/entities/user.entity';
import type { MaintenanceRequest } from './entities/maintenance-request.entity';
import type { ScheduleProposal } from './entities/schedule-proposal.entity';

/**
 * Payload of `schedule.proposed` and `schedule.counterProposed`.
 *
 * Shared by the emitter (RequestsService) and the listeners
 * (NotificationsService) so that renaming a field is a compile error. While
 * both sides typed it inline, the counter-proposal listener read
 * `counterProposedBy` from a payload that carried `proposedBy`, threw, and
 * safeEmit logged and dropped every counter-proposal notification.
 *
 * `request` must be loaded with `unit.building`: listeners route to the
 * building's maintainer.
 */
export type ScheduleProposedEvent = {
  request: MaintenanceRequest;
  proposal: ScheduleProposal;
  proposedBy: User;
};
