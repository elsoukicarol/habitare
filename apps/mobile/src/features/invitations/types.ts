// Server serializes with lowercase values; we keep the client enum identical
// to avoid a translation layer at the transport boundary.
export const INVITATION_STATUSES = ['pending', 'accepted', 'revoked', 'expired'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

/**
 * Roles travel in two different cases, and the direction decides which.
 *
 * **Out:** every API response lowercases role — `toInvitationView` for
 * invitations, the `@Transform(..., { toPlainOnly: true })` on `User.role` for
 * everything else. Anything read off a response is lowercase.
 *
 * **In:** `CreateInvitationDto` validates with `@IsEnum(Role)`, the raw
 * uppercase TypeScript enum. A lowercase role in a request body is a 400.
 *
 * One type spanning both directions is what broke invitations (KAN-88): the lowercase
 * response shape was correct, so the union looked right, and the request half
 * was silently wrong.
 */
export const INVITATION_ROLES = ['TENANT', 'MAINTAINER'] as const;

/** What the client **sends**. Matches `CreateInvitationDto.role`. */
export type InvitationRole = (typeof INVITATION_ROLES)[number];

/** What the client **receives**. Matches `toInvitationView`. */
export type InvitationViewRole = Lowercase<InvitationRole>;

export type InvitationListItem = {
  id: string;
  email: string;
  role: InvitationViewRole;
  status: InvitationStatus;
  buildingId: string | null;
  unitId: string | null;
  invitedById: string;
  sentAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
};

export type InvitationCounts = {
  pending: number;
  accepted: number;
  revoked: number;
  expired: number;
};
