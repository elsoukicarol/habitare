import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { createUser, TEST_USER_PASSWORD } from './fixtures';
import { AuthService } from '../src/modules/auth/auth.service';
import { EmailService } from '../src/common/services/email.service';
import { User } from '../src/modules/users/entities/user.entity';
import { PasswordResetToken } from '../src/modules/auth/entities/password-reset-token.entity';
import { Role } from '../src/common/enums';

const hashToken = (raw: string) =>
  createHash('sha256').update(raw).digest('hex');

describe('Auth flow (integration, real DB)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let auth: AuthService;
  let sentResetTokens: Array<{ to: string; token: string }>;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    auth = app.get(AuthService);

    // Replace EmailService.sendPasswordResetEmail with a capture so tests can
    // assert on the token that would have been emailed.
    const email = app.get(EmailService);
    sentResetTokens = [];
    email.sendPasswordResetEmail = async (to: string, token: string) => {
      sentResetTokens.push({ to, token });
    };
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    sentResetTokens.length = 0;
  });

  describe('login lockout', () => {
    it('resets counter and succeeds on valid credentials', async () => {
      const user = await createUser(dataSource, { role: Role.TENANT });
      const response = await auth.login({
        email: user.email,
        password: TEST_USER_PASSWORD,
      });
      expect(response.token).toBeTruthy();
      expect(response.user.role).toBe('tenant');
    });

    it('increments failedLoginAttempts on bad password', async () => {
      const user = await createUser(dataSource);
      await expect(
        auth.login({ email: user.email, password: 'wrong' }),
      ).rejects.toMatchObject({ status: 401 });

      const after = await dataSource.getRepository(User).findOneOrFail({ where: { id: user.id } });
      expect(after.failedLoginAttempts).toBe(1);
      expect(after.lockedUntil).toBeNull();
    });

    it('locks after 5 consecutive failures and returns 423 with lockout_until', async () => {
      const user = await createUser(dataSource);

      for (let i = 0; i < 4; i++) {
        await expect(
          auth.login({ email: user.email, password: 'wrong' }),
        ).rejects.toMatchObject({ status: 401 });
      }

      // 5th failure should trip the lockout.
      await expect(
        auth.login({ email: user.email, password: 'wrong' }),
      ).rejects.toMatchObject({
        status: 423,
        response: expect.objectContaining({
          details: expect.objectContaining({ lockout_until: expect.any(String) }),
        }),
      });

      // Subsequent login attempts — even with the correct password — are
      // rejected while the lockout window is active.
      await expect(
        auth.login({ email: user.email, password: TEST_USER_PASSWORD }),
      ).rejects.toMatchObject({ status: 423 });
    });

    it('clears the counter on a successful login', async () => {
      const user = await createUser(dataSource);

      await expect(
        auth.login({ email: user.email, password: 'wrong' }),
      ).rejects.toMatchObject({ status: 401 });

      await auth.login({ email: user.email, password: TEST_USER_PASSWORD });

      const after = await dataSource.getRepository(User).findOneOrFail({ where: { id: user.id } });
      expect(after.failedLoginAttempts).toBe(0);
      expect(after.lockedUntil).toBeNull();
    });
  });

  describe('buildCurrentUser / updateMe', () => {
    it('returns tenant context populated from the DB', async () => {
      const user = await createUser(dataSource, { role: Role.TENANT });
      const current = await auth.buildCurrentUser(user);

      expect(current.id).toBe(user.id);
      expect(current.role).toBe('tenant');
      expect(current.tenantContext).toBeDefined();
      expect(current.tenantContext?.openRequestCount).toBe(0);
      expect(current.tenantContext?.pendingSignOffCount).toBe(0);
      expect(current.tenantContext?.unreadAnnouncementCount).toBe(0);
      expect(current.maintainerContext).toBeUndefined();
      expect(current.landlordContext).toBeUndefined();
    });

    it('returns landlord context with owned buildings count', async () => {
      const user = await createUser(dataSource, { role: Role.LANDLORD });
      const current = await auth.buildCurrentUser(user);

      expect(current.role).toBe('landlord');
      expect(current.landlordContext).toEqual({
        ownedBuildingsCount: 0,
        totalUnits: 0,
      });
    });

    it('updateMe patches name/language/notificationPrefs and returns the rebuilt view', async () => {
      const user = await createUser(dataSource, { role: Role.TENANT });
      const updated = await auth.updateMe(user.id, {
        name: 'Renamed',
        language: 'en' as any,
        notificationPrefs: { urgentOnly: true } as any,
      });

      expect(updated.name).toBe('Renamed');
      expect(updated.language).toBe('en');
      expect(updated.notificationPrefs.urgentOnly).toBe(true);
      expect(updated.notificationPrefs.pushEnabled).toBe(true);
    });
  });

  describe('forgot-password / reset-password', () => {
    it('silently no-ops on unknown emails (no token stored, no email sent)', async () => {
      await auth.forgotPassword({ email: 'nobody@nowhere.invalid' });
      expect(sentResetTokens).toHaveLength(0);

      const tokenCount = await dataSource
        .getRepository(PasswordResetToken)
        .count();
      expect(tokenCount).toBe(0);
    });

    it('issues a token and emails the raw value for a known user', async () => {
      const user = await createUser(dataSource);
      await auth.forgotPassword({ email: user.email });

      expect(sentResetTokens).toHaveLength(1);
      expect(sentResetTokens[0].to).toBe(user.email);

      const stored = await dataSource
        .getRepository(PasswordResetToken)
        .findOneOrFail({ where: { userId: user.id } });
      // DB stores the hash, not the raw token.
      expect(stored.tokenHash).toBe(hashToken(sentResetTokens[0].token));
      expect(stored.usedAt).toBeNull();
    });

    it('resetPassword rotates the hash and marks the token used', async () => {
      const user = await createUser(dataSource);
      await auth.forgotPassword({ email: user.email });
      const rawToken = sentResetTokens[0].token;

      await auth.resetPassword({ token: rawToken, newPassword: 'newpass1234' });

      const after = await dataSource
        .getRepository(User)
        .findOneOrFail({ where: { id: user.id } });
      expect(await bcrypt.compare('newpass1234', after.password)).toBe(true);

      const stored = await dataSource
        .getRepository(PasswordResetToken)
        .findOneOrFail({ where: { userId: user.id } });
      expect(stored.usedAt).not.toBeNull();
    });

    it('rejects reuse of a consumed token', async () => {
      const user = await createUser(dataSource);
      await auth.forgotPassword({ email: user.email });
      const rawToken = sentResetTokens[0].token;

      await auth.resetPassword({ token: rawToken, newPassword: 'newpass1234' });
      await expect(
        auth.resetPassword({ token: rawToken, newPassword: 'anotherone' }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it('rejects an invalid token', async () => {
      await expect(
        auth.resetPassword({
          token: 'not-a-real-token-not-a-real-token',
          newPassword: 'newpass1234',
        }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });
});
