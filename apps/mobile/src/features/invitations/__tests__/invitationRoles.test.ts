import en from '@/locales/en.json';

import { INVITATION_ROLES, type InvitationRole, type InvitationViewRole } from '../types';

/**
 * KAN-85: the API is asymmetric about role case: `CreateInvitationDto` validates with
 * `@IsEnum(Role)` (uppercase), while every response lowercases role on the way
 * out. The client used to carry one lowercase union for both directions, so
 * `POST /invitations` 400'd on every attempt while the list screen looked fine.
 *
 * Cross-app agreement is checked by `.claude/skills/enum-parity/check.mjs`
 * against the generated contract. These are the invariants that live entirely
 * inside the client and would otherwise only fail on a device.
 */
describe('invitation roles', () => {
  it('sends the uppercase values the server validates', () => {
    expect([...INVITATION_ROLES]).toEqual(['TENANT', 'MAINTAINER']);
  });

  it('never carries a lowercase value on the request side', () => {
    // The exact regression: 'tenant' here is a 400 from the API.
    for (const role of INVITATION_ROLES) {
      expect(role).toBe(role.toUpperCase());
    }
  });

  it('has a translated label for every role', () => {
    // Labels are keyed lowercase, so an uppercase lookup silently renders the
    // raw wire value — 'TENANT' instead of 'Tenant'.
    const roles = en.roles as Record<string, string>;
    for (const role of INVITATION_ROLES) {
      expect(roles[role.toLowerCase()]).toBeTruthy();
    }
  });

  it('derives the response type as the lowercase of the request type', () => {
    const sent: InvitationRole = 'TENANT';
    const received: InvitationViewRole = 'tenant';
    expect(sent.toLowerCase()).toBe(received);
  });
});
