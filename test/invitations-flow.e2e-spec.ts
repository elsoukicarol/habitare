import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { buildScenario, createUser, createUnit } from './fixtures';
import { InvitationsService } from '../src/modules/invitations/invitations.service';
import { EmailService } from '../src/common/services/email.service';
import { Invitation } from '../src/modules/invitations/entities/invitation.entity';
import { UnitTenant } from '../src/modules/buildings/entities/unit-tenant.entity';
import { Role } from '../src/common/enums';

describe('Phase 5 invitations (integration, real DB)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let invitations: InvitationsService;
  let sentInvites: Array<{ to: string; token: string; role: string }>;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    invitations = app.get(InvitationsService);

    const email = app.get(EmailService);
    sentInvites = [];
    email.sendInviteEmail = async (to, token, role) => {
      sentInvites.push({ to, token, role: String(role) });
    };
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    sentInvites.length = 0;
  });

  describe('unified createInvitation', () => {
    it('admin invites a maintainer for a building', async () => {
      const scen = await buildScenario(dataSource);
      const sent = await invitations.createUnified(scen.admin, {
        email: 'new-maintainer@test.local',
        role: Role.MAINTAINER,
        buildingId: scen.building.id,
      });

      expect(sent.role).toBe(Role.MAINTAINER);
      expect(sent.buildingId).toBe(scen.building.id);
      expect(sentInvites).toHaveLength(1);
      expect(sentInvites[0].to).toBe('new-maintainer@test.local');
    });

    it('maintainer cannot invite a maintainer', async () => {
      const scen = await buildScenario(dataSource);
      await expect(
        invitations.createUnified(scen.maintainer, {
          email: 'x@test.local',
          role: Role.MAINTAINER,
          buildingId: scen.building.id,
        }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('maintainer cannot invite a tenant for a building they are not assigned to', async () => {
      const scen = await buildScenario(dataSource);
      const other = await buildScenario(dataSource);
      await expect(
        invitations.createUnified(scen.maintainer, {
          email: 'new-tenant@test.local',
          role: Role.TENANT,
          buildingId: other.building.id,
          unitId: other.unit.id,
        }),
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  describe('getPublicByToken + acceptByToken', () => {
    it('fetches the invitation by raw token and accepts it, creating the user', async () => {
      const scen = await buildScenario(dataSource);
      // Create a vacant unit so we have somewhere new to seat a tenant.
      const vacantUnit = await createUnit(dataSource, {
        buildingId: scen.building.id,
        unitNumber: '2B',
      });

      await invitations.createUnified(scen.maintainer, {
        email: 'fresh-tenant@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: vacantUnit.id,
      });
      const rawToken = sentInvites[0].token;

      const publicView = await invitations.getPublicByToken(rawToken);
      expect(publicView.role).toBe('tenant');
      expect(publicView.invitedEmail).toBe('fresh-tenant@test.local');

      const user = await invitations.acceptByToken(rawToken, {
        name: 'Jane Tenant',
        password: 'newpassword123',
      });
      expect(user.email).toBe('fresh-tenant@test.local');
      expect(user.role).toBe(Role.TENANT);
      expect(await bcrypt.compare('newpassword123', user.password)).toBe(true);

      // Invitation is marked used.
      const inv = await dataSource.getRepository(Invitation).findOneOrFail({
        where: { email: 'fresh-tenant@test.local' },
      });
      expect(inv.usedAt).not.toBeNull();

      // Tenant is seated on the unit.
      const seated = await dataSource
        .getRepository(UnitTenant)
        .findOne({ where: { unitId: vacantUnit.id, tenantId: user.id } });
      expect(seated).toBeTruthy();
    });

    it('second accept on the same token rejects with 409', async () => {
      const scen = await buildScenario(dataSource);
      const vacantUnit = await createUnit(dataSource, {
        buildingId: scen.building.id,
        unitNumber: '3C',
      });

      await invitations.createUnified(scen.maintainer, {
        email: 'double-accept@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: vacantUnit.id,
      });
      const rawToken = sentInvites[0].token;

      await invitations.acceptByToken(rawToken, {
        name: 'First',
        password: 'pass12345',
      });
      await expect(
        invitations.acceptByToken(rawToken, {
          name: 'Second',
          password: 'pass12345',
        }),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('rejects revoked tokens', async () => {
      const scen = await buildScenario(dataSource);
      const inv = await invitations.createUnified(scen.admin, {
        email: 'revoke-me@test.local',
        role: Role.MAINTAINER,
        buildingId: scen.building.id,
      });
      const rawToken = sentInvites[0].token;

      await invitations.revoke(inv.id, scen.admin);

      await expect(invitations.getPublicByToken(rawToken)).rejects.toMatchObject({
        status: 400,
      });
      await expect(
        invitations.acceptByToken(rawToken, {
          name: 'Should fail',
          password: 'pass12345',
        }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe('revoke', () => {
    it('admin can revoke any invitation; revokedAt is set', async () => {
      const scen = await buildScenario(dataSource);
      const otherAdmin = await createUser(dataSource, { role: Role.SUPER_ADMIN });
      const inv = await invitations.createUnified(scen.admin, {
        email: 'to-revoke@test.local',
        role: Role.MAINTAINER,
        buildingId: scen.building.id,
      });

      await invitations.revoke(inv.id, otherAdmin);

      const fresh = await dataSource
        .getRepository(Invitation)
        .findOneOrFail({ where: { id: inv.id } });
      expect(fresh.revokedAt).not.toBeNull();
    });

    it('an unrelated maintainer cannot revoke an invitation they did not send', async () => {
      const scen = await buildScenario(dataSource);
      const other = await buildScenario(dataSource);
      const vacantUnit = await createUnit(dataSource, {
        buildingId: scen.building.id,
        unitNumber: '5E',
      });
      const inv = await invitations.createUnified(scen.maintainer, {
        email: 'cannot-revoke@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: vacantUnit.id,
      });

      await expect(
        invitations.revoke(inv.id, other.maintainer),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('double-revoke → 409', async () => {
      const scen = await buildScenario(dataSource);
      const inv = await invitations.createUnified(scen.admin, {
        email: 'twice@test.local',
        role: Role.MAINTAINER,
        buildingId: scen.building.id,
      });
      await invitations.revoke(inv.id, scen.admin);
      await expect(invitations.revoke(inv.id, scen.admin)).rejects.toMatchObject({
        status: 409,
      });
    });
  });

  describe('listForUser scope + counts', () => {
    it('admin sees all invitations with counts', async () => {
      const scen = await buildScenario(dataSource);
      // Three invitations: one pending, one revoked, one expired
      const pending = await invitations.createUnified(scen.admin, {
        email: 'pending@test.local',
        role: Role.MAINTAINER,
        buildingId: scen.building.id,
      });
      const revoked = await invitations.createUnified(scen.admin, {
        email: 'revoked@test.local',
        role: Role.MAINTAINER,
        buildingId: scen.building.id,
      });
      await invitations.revoke(revoked.id, scen.admin);
      // Manually expire one
      await dataSource
        .getRepository(Invitation)
        .update(pending.id, { expiresAt: new Date(Date.now() - 3600_000) });

      const result = await invitations.listForUser(scen.admin, {
        page: 1,
        limit: 20,
      });

      expect(result.total).toBe(2);
      expect(result.counts.expired).toBe(1);
      expect(result.counts.revoked).toBe(1);
    });

    it('maintainer only sees invitations they sent', async () => {
      const scen = await buildScenario(dataSource);
      const vacantUnit = await createUnit(dataSource, {
        buildingId: scen.building.id,
        unitNumber: '4D',
      });
      await invitations.createUnified(scen.maintainer, {
        email: 'their-invite@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: vacantUnit.id,
      });
      // Admin also invites someone else — maintainer should not see this.
      await invitations.createUnified(scen.admin, {
        email: 'admin-sent@test.local',
        role: Role.MAINTAINER,
        buildingId: scen.building.id,
      });

      const result = await invitations.listForUser(scen.maintainer, {
        page: 1,
        limit: 20,
      });

      expect(result.total).toBe(1);
      expect(result.data[0].email).toBe('their-invite@test.local');
    });
  });
});
