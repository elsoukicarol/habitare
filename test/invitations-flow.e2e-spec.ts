import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import request from 'supertest';
import { createDbTestApp, resetDatabase } from './db-test-app';
import {
  buildScenario,
  createUser,
  createUnit,
  TEST_USER_PASSWORD,
} from './fixtures';
import { InvitationsService } from '../src/modules/invitations/invitations.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { EmailService } from '../src/common/services/email.service';
import { Invitation } from '../src/modules/invitations/entities/invitation.entity';
import { UnitTenant } from '../src/modules/buildings/entities/unit-tenant.entity';
import { Role } from '../src/common/enums';

const sha256 = (raw: string) => createHash('sha256').update(raw).digest('hex');

describe('Phase 5 invitations (integration, real DB)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let invitations: InvitationsService;
  let auth: AuthService;
  let sentInvites: Array<{ to: string; token: string; role: string }>;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    invitations = app.get(InvitationsService);
    auth = app.get(AuthService);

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

      expect(sent.role).toBe('maintainer');
      expect(sent.buildingId).toBe(scen.building.id);
      expect(sentInvites).toHaveLength(1);
      expect(sentInvites[0].to).toBe('new-maintainer@test.local');
      // The raw token is returned, and it is the same one that was emailed.
      expect(sent.token).toBe(sentInvites[0].token);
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
  // ─── HTTP round-trip ───────────────────────────────────────────────────────
  //
  // Regression cover for the bug where POST /invitations serialised the
  // persisted entity and so returned sha256(token) instead of the raw token,
  // making every emailed link resolve to 404.

  describe('HTTP: create → lookup → accept round-trip', () => {
    const password = 'invitee-pass-123';

    /** Sign in a fixture user and return a ready-made Authorization header. */
    const bearer = async (email: string) => {
      const { token } = await auth.login({ email, password: TEST_USER_PASSWORD });
      return `Bearer ${token}`;
    };

    /** Maintainer + their building + a vacant unit to seat a new tenant in. */
    const vacantUnitScenario = async (unitNumber: string) => {
      const scen = await buildScenario(dataSource);
      const unit = await createUnit(dataSource, {
        buildingId: scen.building.id,
        unitNumber,
      });
      return { scen, unit, auth: await bearer(scen.maintainer.email) };
    };

    const createOverHttp = async (
      authHeader: string,
      body: Record<string, unknown>,
      expected = 201,
    ) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/invitations')
        .set('Authorization', authHeader)
        .send(body)
        .expect(expected);
      return res.body.data;
    };

    it('POST /invitations returns a token whose sha256 is the stored one', async () => {
      const { scen, unit, auth: authHeader } = await vacantUnitScenario('10A');

      const created = await createOverHttp(authHeader, {
        email: 'http-tenant@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: unit.id,
      });

      const row = await dataSource
        .getRepository(Invitation)
        .findOneOrFail({ where: { id: created.id } });

      expect(created.token).toBe(sentInvites[0].token);
      // The raw token is NOT what sits in the DB — the DB holds its hash.
      expect(created.token).not.toBe(row.token);
      expect(sha256(created.token)).toBe(row.token);
    });

    it('GET /invitations/by-token/:token resolves the created token', async () => {
      const { scen, unit, auth: authHeader } = await vacantUnitScenario('10B');

      const created = await createOverHttp(authHeader, {
        email: 'lookup-tenant@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: unit.id,
      });

      const res = await request(app.getHttpServer())
        .get(`/api/v1/invitations/by-token/${created.token}`)
        .expect(200);

      expect(res.body.data).toMatchObject({
        role: 'tenant',
        invitedEmail: 'lookup-tenant@test.local',
        buildingId: scen.building.id,
        unitId: unit.id,
        inviterName: scen.maintainer.name,
      });
    });

    it('accept creates the account and returns { token, user }', async () => {
      const { scen, unit, auth: authHeader } = await vacantUnitScenario('10C');

      const created = await createOverHttp(authHeader, {
        email: 'accept-tenant@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: unit.id,
      });

      const res = await request(app.getHttpServer())
        .post(`/api/v1/invitations/by-token/${created.token}/accept`)
        .send({ name: 'Http Tenant', password })
        .expect(201);

      expect(res.body.data.token).toEqual(expect.any(String));
      expect(res.body.data.user).toMatchObject({
        email: 'accept-tenant@test.local',
        role: 'tenant',
      });

      // The new account can sign in with the password it just chose.
      const login = await auth.login({
        email: 'accept-tenant@test.local',
        password,
      });
      expect(login.token).toBeTruthy();
    });

    it('a resent invitation yields a token that also resolves, retiring the old one', async () => {
      const { scen, unit, auth: authHeader } = await vacantUnitScenario('10D');

      const created = await createOverHttp(authHeader, {
        email: 'resend-tenant@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: unit.id,
      });

      const resent = await request(app.getHttpServer())
        .post(`/api/v1/invitations/${created.id}/resend`)
        .set('Authorization', authHeader)
        .expect(200);

      const newToken = resent.body.data.token;
      expect(newToken).not.toBe(created.token);
      expect(newToken).toBe(sentInvites[1].token);

      const row = await dataSource
        .getRepository(Invitation)
        .findOneOrFail({ where: { id: created.id } });
      expect(sha256(newToken)).toBe(row.token);

      await request(app.getHttpServer())
        .get(`/api/v1/invitations/by-token/${newToken}`)
        .expect(200);
      // The superseded token no longer exists anywhere.
      await request(app.getHttpServer())
        .get(`/api/v1/invitations/by-token/${created.token}`)
        .expect(404);
    });

    it('an unknown token is 404, while used / revoked / expired are 400', async () => {
      const { scen, unit, auth: authHeader } = await vacantUnitScenario('10E');
      const invite = async (email: string) =>
        createOverHttp(authHeader, {
          email,
          role: Role.TENANT,
          buildingId: scen.building.id,
          unitId: unit.id,
        });

      const unknown = await request(app.getHttpServer())
        .get(`/api/v1/invitations/by-token/${'0'.repeat(64)}`)
        .expect(404);
      expect(unknown.body.message).toBe('Invitation not found');

      // Used: accept it, then look it up again.
      const used = await invite('state-used@test.local');
      await request(app.getHttpServer())
        .post(`/api/v1/invitations/by-token/${used.token}/accept`)
        .send({ name: 'Used', password })
        .expect(201);
      const usedRes = await request(app.getHttpServer())
        .get(`/api/v1/invitations/by-token/${used.token}`)
        .expect(400);
      expect(usedRes.body.message).toBe('Invitation has already been used');

      // Revoked.
      const revoked = await invite('state-revoked@test.local');
      await request(app.getHttpServer())
        .delete(`/api/v1/invitations/${revoked.id}`)
        .set('Authorization', authHeader)
        .expect(204);
      const revokedRes = await request(app.getHttpServer())
        .get(`/api/v1/invitations/by-token/${revoked.token}`)
        .expect(400);
      expect(revokedRes.body.message).toBe('Invitation has been revoked');

      // Expired.
      const expired = await invite('state-expired@test.local');
      await dataSource
        .getRepository(Invitation)
        .update(expired.id, { expiresAt: new Date(Date.now() - 3600_000) });
      const expiredRes = await request(app.getHttpServer())
        .get(`/api/v1/invitations/by-token/${expired.token}`)
        .expect(400);
      expect(expiredRes.body.message).toBe('Invitation has expired');
    });

    it('the stored hash never leaks through the list endpoint', async () => {
      const { scen, unit, auth: authHeader } = await vacantUnitScenario('10F');
      await createOverHttp(authHeader, {
        email: 'no-leak@test.local',
        role: Role.TENANT,
        buildingId: scen.building.id,
        unitId: unit.id,
      });

      const res = await request(app.getHttpServer())
        .get('/api/v1/invitations')
        .set('Authorization', authHeader)
        .expect(200);

      expect(res.body.data.data).toHaveLength(1);
      expect(res.body.data.data[0]).not.toHaveProperty('token');
    });
  });
});
