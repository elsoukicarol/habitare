export const REQUEST_STATUS = [
  'OPEN',
  'ACKNOWLEDGED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'DISPUTED',
] as const;
export type RequestStatus = (typeof REQUEST_STATUS)[number];

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type Priority = (typeof PRIORITIES)[number];

// Mirrors RequestCategory in apps/api/src/common/enums/request-category.enum.ts.
// Order and spelling must match the server exactly - a mismatch is a runtime 400,
// not a compile error, until KAN-83 makes the generated contract carry schemas.
export const CATEGORIES = [
  'PLUMBING',
  'ELECTRICAL',
  'HVAC',
  'APPLIANCE',
  'STRUCTURAL',
  'OTHER',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const PROPOSAL_STATUS = ['PENDING', 'ACCEPTED', 'DECLINED', 'COUNTER_PROPOSED'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUS)[number];

export type UserRef = {
  id: string;
  name: string;
  role?: 'tenant' | 'maintainer';
};

export type Photo = {
  id: string;
  url: string;
  thumbnailUrl?: string;
};

export type Comment = {
  id: string;
  author: UserRef;
  message: string;
  createdAt: string;
};

export type ScheduleProposal = {
  id: string;
  proposedDate: string;
  status: ProposalStatus;
  // The API names the author `proposedBy` (with `proposedById` alongside it),
  // and omits the expanded relation on some payloads — always guard before
  // reading through it.
  proposedById?: string;
  proposedBy?: UserRef;
  notes?: string;
  createdAt: string;
};

export type TimelineEvent = {
  id: string;
  type: string;
  actor?: UserRef;
  message?: string;
  createdAt: string;
};

export type RequestListItem = {
  id: string;
  referenceId: string;
  title: string;
  category: Category;
  priority: Priority;
  status: RequestStatus;
  createdAt: string;
  scheduledDate?: string;
  building?: { id: string; name: string };
  unit?: { id: string; number: string };
  tenant?: UserRef;
  photoCount?: number;
};

export type RequestDetail = RequestListItem & {
  description: string;
  // These collections are omitted/null by the backend on a freshly created
  // request, so callers must guard (e.g. `request.photos?.length`).
  photos?: Photo[];
  comments?: Comment[];
  scheduleProposals?: ScheduleProposal[];
  timeline?: TimelineEvent[];
  maintainer?: UserRef;
  resolvedAt?: string;
  closedAt?: string;
  resolutionNotes?: string;
};

// @MinLength / @MaxLength on the server's CloseRequestDto and DisputeRequestDto.
// A reason outside these bounds is a 400.
export const REASON_MIN_LENGTH = 10;
export const REASON_MAX_LENGTH = 500;
