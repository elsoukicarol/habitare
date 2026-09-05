import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { InvitationsService } from '../invitations/invitations.service';
import { BuildingsService } from '../buildings/buildings.service';
import { EmailService } from '../../common/services/email.service';
import { PasswordResetToken } from './entities/password-reset-token.entity';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: {} },
        { provide: JwtService, useValue: {} },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: InvitationsService, useValue: {} },
        { provide: BuildingsService, useValue: {} },
        { provide: EmailService, useValue: {} },
        { provide: getRepositoryToken(PasswordResetToken), useValue: {} },
        { provide: getDataSourceToken(), useValue: {} },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('logout', () => {
    it('resolves without side effects', async () => {
      await expect(service.logout()).resolves.toBeUndefined();
    });
  });
});
