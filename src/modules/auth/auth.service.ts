import {
  HttpException,
  HttpStatus,
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import {
  CurrentUserView,
  LoginResponseView,
  TenantContextView,
  MaintainerContextView,
  LandlordContextView,
} from './dto/current-user.dto';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { Role, RequestStatus } from '../../common/enums';
import { BuildingsService } from '../buildings/buildings.service';
import { Building } from '../buildings/entities/building.entity';
import { Unit } from '../buildings/entities/unit.entity';
import { UnitTenant } from '../buildings/entities/unit-tenant.entity';
import { MaintenanceRequest } from '../requests/entities/maintenance-request.entity';
import { ResolutionSignoff } from '../requests/entities/resolution-signoff.entity';
import { AnnouncementRecipient } from '../announcements/entities/announcement-recipient.entity';
import { EmailService } from '../../common/services/email.service';

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

const hashResetToken = (raw: string): string =>
  createHash('sha256').update(raw).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly buildingsService: BuildingsService,
    private readonly emailService: EmailService,
    @InjectRepository(PasswordResetToken)
    private readonly resetTokensRepo: Repository<PasswordResetToken>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async seedSuperAdmin(registerDto: RegisterDto) {
    const user = await this.dataSource.transaction('SERIALIZABLE', async (manager) => {
      const userRepo = manager.getRepository(User);

      const existingAdmin = await userRepo.findOne({
        where: { role: Role.SUPER_ADMIN },
      });
      if (existingAdmin) {
        throw new ForbiddenException('Super admin already exists. Use login instead.');
      }

      const existingUser = await userRepo.findOne({
        where: { email: registerDto.email },
      });
      if (existingUser) {
        throw new ConflictException('Email already registered');
      }

      const hashedPassword = await bcrypt.hash(registerDto.password, 10);

      return userRepo.save(
        userRepo.create({
          ...registerDto,
          password: hashedPassword,
          role: Role.SUPER_ADMIN,
        }),
      );
    });

    return this.generateTokensWithUser(user);
  }

  async createUser(adminUser: User, userData: Partial<User> & { password: string; email: string }) {
    const existingUser = await this.usersService.findByEmail(userData.email);
    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    const hashedPassword = await bcrypt.hash(userData.password, 10);

    return this.usersService.create({
      ...userData,
      password: hashedPassword,
      invitedById: adminUser.id,
    });
  }

  async logout(): Promise<void> {
    return;
  }

  async login(loginDto: LoginDto): Promise<LoginResponseView> {
    const user = await this.usersService.findByEmail(loginDto.email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpException(
        {
          message: 'Account locked due to too many failed login attempts',
          details: { lockout_until: user.lockedUntil.toISOString() },
        },
        HttpStatus.LOCKED,
      );
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is deactivated');
    }

    const usersRepo = this.dataSource.getRepository(User);
    const isPasswordValid = await bcrypt.compare(loginDto.password, user.password);

    if (!isPasswordValid) {
      const attempts = (user.failedLoginAttempts ?? 0) + 1;
      if (attempts >= LOCKOUT_THRESHOLD) {
        const lockedUntil = new Date(Date.now() + LOCKOUT_WINDOW_MS);
        await usersRepo.update(user.id, {
          failedLoginAttempts: 0,
          lockedUntil,
        });
        throw new HttpException(
          {
            message: 'Account locked due to too many failed login attempts',
            details: { lockout_until: lockedUntil.toISOString() },
          },
          HttpStatus.LOCKED,
        );
      }
      await usersRepo.update(user.id, { failedLoginAttempts: attempts });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await usersRepo.update(user.id, {
        failedLoginAttempts: 0,
        lockedUntil: null,
      });
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }

    return this.generateLoginResponse(user);
  }

  async buildCurrentUser(user: User): Promise<CurrentUserView> {
    const base: CurrentUserView = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role.toLowerCase(),
      language: user.language,
      notificationPrefs: user.notificationPrefs,
      createdAt: user.createdAt.toISOString(),
    };

    if (user.role === Role.TENANT) {
      base.tenantContext = await this.buildTenantContext(user.id);
    } else if (user.role === Role.MAINTAINER) {
      base.maintainerContext = await this.buildMaintainerContext(user.id);
    } else if (user.role === Role.LANDLORD) {
      base.landlordContext = await this.buildLandlordContext(user.id);
    }

    return base;
  }

  async updateMe(userId: string, dto: UpdateMeDto): Promise<CurrentUserView> {
    const usersRepo = this.dataSource.getRepository(User);
    const user = await usersRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (dto.name !== undefined) user.name = dto.name;
    if (dto.language !== undefined) user.language = dto.language;
    if (dto.notificationPrefs !== undefined) {
      user.notificationPrefs = {
        ...user.notificationPrefs,
        ...dto.notificationPrefs,
      };
    }

    const saved = await usersRepo.save(user);
    return this.buildCurrentUser(saved);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) {
      return; // no enumeration
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await this.resetTokensRepo.save(
      this.resetTokensRepo.create({ userId: user.id, tokenHash, expiresAt }),
    );

    try {
      await this.emailService.sendPasswordResetEmail(user.email, rawToken);
    } catch {
      // swallow — we still don't want to confirm existence via error shape
    }
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const tokenHash = hashResetToken(dto.token);

    await this.dataSource.transaction(async (manager) => {
      const tokenRepo = manager.getRepository(PasswordResetToken);
      const usersRepo = manager.getRepository(User);

      const record = await tokenRepo.findOne({
        where: { tokenHash },
        lock: { mode: 'pessimistic_write' },
      });
      if (!record) {
        throw new BadRequestException('Invalid or expired reset token');
      }
      if (record.usedAt) {
        throw new BadRequestException('Reset token has already been used');
      }
      if (record.expiresAt < new Date()) {
        throw new BadRequestException('Reset token has expired');
      }

      const newHash = await bcrypt.hash(dto.newPassword, 10);
      await usersRepo.update(record.userId, {
        password: newHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
      });
      await tokenRepo.update(record.id, { usedAt: new Date() });
    });
  }

  private async buildTenantContext(userId: string): Promise<TenantContextView> {
    const unitTenant = await this.dataSource
      .getRepository(UnitTenant)
      .findOne({
        where: { tenantId: userId, isPrimary: true },
        relations: ['unit', 'unit.building'],
      });

    const [openRequestCount, pendingSignOffCount, unreadAnnouncementCount] =
      await Promise.all([
        this.dataSource.getRepository(MaintenanceRequest).count({
          where: {
            tenantId: userId,
            status: In([
              RequestStatus.OPEN,
              RequestStatus.ACKNOWLEDGED,
              RequestStatus.IN_PROGRESS,
            ]),
          },
        }),
        this.dataSource.getRepository(ResolutionSignoff).count({
          where: { tenantId: userId, signed: false },
        }),
        this.dataSource.getRepository(AnnouncementRecipient).count({
          where: { tenantId: userId, readAt: IsNull() },
        }),
      ]);

    return {
      unit: unitTenant?.unit
        ? {
            id: unitTenant.unit.id,
            unitNumber: unitTenant.unit.unitNumber,
            floor: unitTenant.unit.floor ?? null,
          }
        : { id: '', unitNumber: '', floor: null },
      building: unitTenant?.unit?.building
        ? {
            id: unitTenant.unit.building.id,
            name: unitTenant.unit.building.name,
            address: unitTenant.unit.building.address,
          }
        : { id: '', name: '', address: '' },
      tenancyStartedAt: unitTenant?.createdAt?.toISOString() ?? null,
      openRequestCount,
      pendingSignOffCount,
      unreadAnnouncementCount,
    };
  }

  private async buildMaintainerContext(
    userId: string,
  ): Promise<MaintainerContextView> {
    const buildingsRepo = this.dataSource.getRepository(Building);
    const assignedBuildings = await buildingsRepo.find({
      where: { maintainerId: userId },
      relations: ['units'],
    });
    const unitIds = assignedBuildings.flatMap((b) => b.units.map((u) => u.id));

    const [needsAckCount, inProgressCount, pendingSignOffCount] =
      await Promise.all([
        unitIds.length === 0
          ? Promise.resolve(0)
          : this.dataSource.getRepository(MaintenanceRequest).count({
              where: { unitId: In(unitIds), status: RequestStatus.OPEN },
            }),
        unitIds.length === 0
          ? Promise.resolve(0)
          : this.dataSource.getRepository(MaintenanceRequest).count({
              where: {
                unitId: In(unitIds),
                status: In([
                  RequestStatus.ACKNOWLEDGED,
                  RequestStatus.IN_PROGRESS,
                ]),
              },
            }),
        this.dataSource.getRepository(ResolutionSignoff).count({
          where: { maintainerId: userId, signed: false },
        }),
      ]);

    return {
      assignedBuildings: assignedBuildings.map((b) => ({
        id: b.id,
        name: b.name,
        address: b.address,
      })),
      needsAckCount,
      inProgressCount,
      pendingSignOffCount,
    };
  }

  private async buildLandlordContext(
    userId: string,
  ): Promise<LandlordContextView> {
    const buildings = await this.dataSource
      .getRepository(Building)
      .find({ where: { ownerId: userId }, select: ['id'] });
    const buildingIds = buildings.map((b) => b.id);

    const totalUnits =
      buildingIds.length === 0
        ? 0
        : await this.dataSource
            .getRepository(Unit)
            .count({ where: { buildingId: In(buildingIds) } });

    return {
      ownedBuildingsCount: buildings.length,
      totalUnits,
    };
  }

  private async generateLoginResponse(user: User): Promise<LoginResponseView> {
    const token = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role.toLowerCase(),
    });
    const currentUser = await this.buildCurrentUser(user);
    return { token, user: currentUser };
  }

  async refreshToken(refreshToken: string) {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.requireRefreshSecret(),
      });

      const user = await this.usersService.findById(payload.sub);

      if (!user.isActive) {
        throw new UnauthorizedException('Account is deactivated');
      }

      return this.generateTokensWithUser(user);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  generateTokensWithUser(user: User) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role.toLowerCase(),
    };

    const { password: _, ...userWithoutPassword } = user;

    return {
      accessToken: this.jwtService.sign(payload),
      refreshToken: this.jwtService.sign(payload, {
        secret: this.requireRefreshSecret(),
        expiresIn: this.configService.get<string>(
          'JWT_REFRESH_EXPIRES_IN',
          '7d',
        ) as any,
      }),
      user: userWithoutPassword,
    };
  }

  private requireRefreshSecret(): string {
    const secret = this.configService.get<string>('JWT_REFRESH_SECRET');
    if (!secret) {
      throw new Error('JWT_REFRESH_SECRET must be set');
    }
    return secret;
  }
}
