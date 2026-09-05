import { Invitation } from '../entities/invitation.entity';

export type InvitationStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export interface InvitationPublicView {
  role: string;
  expiresAt: string;
  invitedEmail: string;
  inviterName: string | null;
  buildingId: string | null;
  unitId: string | null;
}

export interface InvitationView {
  id: string;
  email: string;
  role: string;
  status: InvitationStatus;
  buildingId: string | null;
  unitId: string | null;
  invitedById: string;
  sentAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
}

export function deriveStatus(
  inv: Pick<Invitation, 'usedAt' | 'revokedAt' | 'expiresAt'>,
): InvitationStatus {
  if (inv.usedAt) return 'accepted';
  if (inv.revokedAt) return 'revoked';
  if (inv.expiresAt < new Date()) return 'expired';
  return 'pending';
}

export function toInvitationView(inv: Invitation): InvitationView {
  return {
    id: inv.id,
    email: inv.email,
    role: String(inv.role).toLowerCase(),
    status: deriveStatus(inv),
    buildingId: inv.buildingId,
    unitId: inv.unitId,
    invitedById: inv.invitedById,
    sentAt: inv.createdAt.toISOString(),
    expiresAt: inv.expiresAt.toISOString(),
    acceptedAt: inv.usedAt ? inv.usedAt.toISOString() : null,
    revokedAt: inv.revokedAt ? inv.revokedAt.toISOString() : null,
  };
}

/**
 * The create/resend response. Identical to {@link InvitationView} plus the
 * *raw* token that belongs in the emailed link — the DB only ever stores
 * sha256(token), and this is the one moment the raw value is available.
 */
export interface InvitationCreatedView extends InvitationView {
  token: string;
}

export function toInvitationCreatedView(
  inv: Invitation,
  rawToken: string,
): InvitationCreatedView {
  return { ...toInvitationView(inv), token: rawToken };
}
