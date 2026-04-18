import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { Invitation } from './entities/invitation.entity';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import {
  InvitationPublicView,
  deriveStatus,
  toInvitationView,
} from './dto/invitation-view.dto';
import { BuildingsService } from '../buildings/buildings.service';
import { UsersService } from '../users/users.service';
import { EmailService } from '../../common/services/email.service';
import { Role } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { Building } from '../buildings/entities/building.entity';
import { UnitTenant } from '../buildings/entities/unit-tenant.entity';
import {
  paginate,
  Paginated,
  PaginationQueryDto,
} from '../../common/pagination/pagination-query.dto';

const INVITE_TTL_HOURS = 48;

const hashToken = (raw: string): string =>
  createHash('sha256').update(raw).digest('hex');

@Injectable()
export class InvitationsService {
  constructor(
    @InjectRepository(Invitation)
    private readonly invitationsRepository: Repository<Invitation>,
    private readonly buildingsService: BuildingsService,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  // ─── Create invites ────────────────────────────────────────────────────────


  // ─── Resend ────────────────────────────────────────────────────────────────

  async resend(id: string, requesterId: string): Promise<void> {
    const invitation = await this.invitationsRepository.findOne({
      where: { id },
      relations: ['invitedBy'],
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.invitedById !== requesterId) {
      throw new ForbiddenException('You did not create this invitation');
    }

    if (invitation.usedAt) {
      throw new BadRequestException('Invitation has already been used');
    }

    const rawToken = randomBytes(32).toString('hex');
    invitation.token = hashToken(rawToken);
    invitation.expiresAt = this.expiresAt();
    await this.invitationsRepository.save(invitation);

    await this.emailService.sendInviteEmail(
      invitation.email,
      rawToken,
      invitation.role,
      invitation.invitedBy.name,
    );
  }

  // ─── Validate token (called by auth) ──────────────────────────────────────

  async validateToken(rawToken: string): Promise<Invitation> {
    const invitation = await this.invitationsRepository.findOne({
      where: { token: hashToken(rawToken) },
      relations: ['invitedBy'],
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.usedAt) {
      throw new BadRequestException('Invitation has already been used');
    }

    if (invitation.expiresAt < new Date()) {
      throw new BadRequestException('Invitation has expired');
    }

    return invitation;
  }

  async markAsViewed(id: string): Promise<void> {
    await this.invitationsRepository.update(id, { viewedAt: new Date() });
  }

  async markAsUsed(id: string): Promise<void> {
    await this.invitationsRepository.update(id, { usedAt: new Date() });
  }

  // ���── List invitations ───────────────────────────────────────────────────────

  async findAllByInviter(
    inviterId: string,
    query: PaginationQueryDto = { page: 1, limit: 20 },
  ): Promise<Paginated<Invitation>> {
    const { page, limit } = query;
    const [data, total] = await this.invitationsRepository.findAndCount({
      where: { invitedById: inviterId },
      relations: ['invitedBy'],
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return paginate(data, total, page, limit);
  }

  async findAll(
    query: PaginationQueryDto = { page: 1, limit: 20 },
  ): Promise<Paginated<Invitation>> {
    const { page, limit } = query;
    const [data, total] = await this.invitationsRepository.findAndCount({
      relations: ['invitedBy'],
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return paginate(data, total, page, limit);
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private async assertNoExistingAccount(email: string): Promise<void> {
    const existing = await this.usersService.findByEmail(email);
    if (existing) {
      throw new BadRequestException('An account with this email already exists');
    }

    const pendingInvite = await this.invitationsRepository.findOne({
      where: { email, usedAt: IsNull() },
    });
    if (pendingInvite && pendingInvite.expiresAt > new Date()) {
      throw new BadRequestException('A pending invitation for this email already exists');
    }
  }

  private async createInvitation(data: {
    email: string;
    role: Role;
    buildingId: string | null;
    unitId: string | null;
    invitedById: string;
  }): Promise<{ invitation: Invitation; rawToken: string }> {
    const rawToken = randomBytes(32).toString('hex');
    const invitation = await this.invitationsRepository.save(
      this.invitationsRepository.create({
        ...data,
        token: hashToken(rawToken),
        expiresAt: this.expiresAt(),
      }),
    );
    return { invitation, rawToken };
  }

  private expiresAt(): Date {
    const d = new Date();
    d.setHours(d.getHours() + INVITE_TTL_HOURS);
    return d;
  }

  // ─── Phase 5 unified endpoints ─────────────────────────────────────────────

  async getPublicByToken(rawToken: string): Promise<InvitationPublicView> {
    const invitation = await this.invitationsRepository.findOne({
      where: { token: hashToken(rawToken) },
      relations: ['invitedBy'],
    });
    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }
    if (invitation.usedAt) {
      throw new BadRequestException('Invitation has already been used');
    }
    if (invitation.revokedAt) {
      throw new BadRequestException('Invitation has been revoked');
    }
    if (invitation.expiresAt < new Date()) {
      throw new BadRequestException('Invitation has expired');
    }
    return {
      role: String(invitation.role).toLowerCase(),
      expiresAt: invitation.expiresAt.toISOString(),
      invitedEmail: invitation.email,
      inviterName: invitation.invitedBy?.name ?? null,
      buildingId: invitation.buildingId,
      unitId: invitation.unitId,
    };
  }

  /**
   * Accept an invitation: creates the user + role-specific assignment +
   * marks invitation used, all inside a locked DB transaction. Returns the
   * new User entity so the controller can compose the login response.
   */
  async acceptByToken(
    rawToken: string,
    dto: AcceptInvitationDto,
  ): Promise<User> {
    const hashedToken = hashToken(rawToken);
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    return this.dataSource.transaction(async (manager) => {
      const invitationRepo = manager.getRepository(Invitation);
      const userRepo = manager.getRepository(User);
      const buildingRepo = manager.getRepository(Building);
      const unitTenantRepo = manager.getRepository(UnitTenant);

      const invitation = await invitationRepo.findOne({
        where: { token: hashedToken },
        lock: { mode: 'pessimistic_write' },
      });
      if (!invitation) {
        throw new NotFoundException('Invitation not found');
      }
      if (invitation.usedAt) {
        throw new ConflictException('Invitation has already been used');
      }
      if (invitation.revokedAt) {
        throw new BadRequestException('Invitation has been revoked');
      }
      if (invitation.expiresAt < new Date()) {
        throw new BadRequestException('Invitation has expired');
      }

      const existingUser = await userRepo.findOne({
        where: { email: invitation.email },
      });
      if (existingUser) {
        throw new ConflictException('Email already registered');
      }

      const savedUser = await userRepo.save(
        userRepo.create({
          email: invitation.email,
          password: hashedPassword,
          name: dto.name,
          role: invitation.role,
          invitedById: invitation.invitedById,
        }),
      );

      if (invitation.role === Role.LANDLORD && invitation.buildingId) {
        await buildingRepo.update(invitation.buildingId, { ownerId: savedUser.id });
      } else if (invitation.role === Role.MAINTAINER && invitation.buildingId) {
        await buildingRepo.update(invitation.buildingId, { maintainerId: savedUser.id });
      } else if (
        invitation.role === Role.TENANT &&
        invitation.buildingId &&
        invitation.unitId
      ) {
        await unitTenantRepo.save(
          unitTenantRepo.create({
            unitId: invitation.unitId,
            tenantId: savedUser.id,
            isPrimary: true,
          }),
        );
      }

      await invitationRepo.update(invitation.id, { usedAt: new Date() });
      return savedUser;
    });
  }

  /**
   * Unified create. Role-based permissions:
   *  - SUPER_ADMIN: no restriction
   *  - LANDLORD: invite MAINTAINER or TENANT for buildings they own
   *  - MAINTAINER: invite TENANT for buildings they're assigned to
   */
  async createUnified(inviter: User, dto: CreateInvitationDto): Promise<Invitation> {
    await this.assertAllowedToInvite(inviter, dto);
    await this.assertNoExistingAccount(dto.email);

    const { invitation, rawToken } = await this.createInvitation({
      email: dto.email,
      role: dto.role,
      buildingId: dto.buildingId ?? null,
      unitId: dto.unitId ?? null,
      invitedById: inviter.id,
    });

    try {
      await this.emailService.sendInviteEmail(
        dto.email,
        rawToken,
        dto.role,
        inviter.name,
      );
    } catch {
      // Swallow — invitation is still in the DB and can be resent.
    }
    return invitation;
  }

  async revoke(id: string, user: User): Promise<void> {
    const invitation = await this.invitationsRepository.findOne({
      where: { id },
    });
    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }
    if (invitation.usedAt) {
      throw new ConflictException('Invitation has already been accepted');
    }
    if (invitation.revokedAt) {
      throw new ConflictException('Invitation has already been revoked');
    }

    // Caller must be SUPER_ADMIN, the inviter, or (if landlord) the owner of the building.
    const isAdmin = user.role === Role.SUPER_ADMIN;
    const isInviter = invitation.invitedById === user.id;
    let ownsBuilding = false;
    if (user.role === Role.LANDLORD && invitation.buildingId) {
      const building = await this.dataSource
        .getRepository(Building)
        .findOne({ where: { id: invitation.buildingId } });
      ownsBuilding = building?.ownerId === user.id;
    }
    if (!isAdmin && !isInviter && !ownsBuilding) {
      throw new ForbiddenException('You cannot revoke this invitation');
    }

    await this.invitationsRepository.update(id, { revokedAt: new Date() });
  }

  async listForUser(
    user: User,
    query: PaginationQueryDto = { page: 1, limit: 20 },
  ): Promise<
    Paginated<ReturnType<typeof toInvitationView>> & {
      counts: Record<'pending' | 'accepted' | 'expired' | 'revoked', number>;
    }
  > {
    const buildingIds = await this.scopeBuildingIds(user);

    const qb = this.invitationsRepository
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.invitedBy', 'invitedBy')
      .orderBy('i.createdAt', 'DESC');

    if (user.role !== Role.SUPER_ADMIN) {
      if (user.role === Role.MAINTAINER) {
        qb.where('i.invitedById = :uid', { uid: user.id });
      } else if (user.role === Role.LANDLORD) {
        if (buildingIds.length > 0) {
          qb.where(
            '(i.buildingId IN (:...bids) OR i.invitedById = :uid)',
            { bids: buildingIds, uid: user.id },
          );
        } else {
          qb.where('i.invitedById = :uid', { uid: user.id });
        }
      } else {
        // Other roles don't see invitations at all — return empty.
        return {
          data: [],
          total: 0,
          page: query.page,
          limit: query.limit,
          counts: { pending: 0, accepted: 0, expired: 0, revoked: 0 },
        };
      }
    }

    const [rows, total] = await qb
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    // Tally counts across the full scope (not just this page).
    const allForCounts = await qb.clone().skip(0).take(10_000).getMany();
    const counts = { pending: 0, accepted: 0, expired: 0, revoked: 0 };
    for (const inv of allForCounts) {
      counts[deriveStatus(inv)]++;
    }

    return {
      data: rows.map(toInvitationView),
      total,
      page: query.page,
      limit: query.limit,
      counts,
    };
  }

  private async scopeBuildingIds(user: User): Promise<string[]> {
    if (user.role === Role.LANDLORD) {
      const owned = await this.buildingsService.findAllByOwner(user.id);
      return owned.map((b) => b.id);
    }
    if (user.role === Role.MAINTAINER) {
      const assigned = await this.buildingsService.findAllByMaintainer(user.id);
      return assigned.map((b) => b.id);
    }
    return [];
  }

  private async assertAllowedToInvite(
    inviter: User,
    dto: CreateInvitationDto,
  ): Promise<void> {
    if (inviter.role === Role.SUPER_ADMIN) return;

    if (inviter.role === Role.LANDLORD) {
      if (dto.role !== Role.MAINTAINER && dto.role !== Role.TENANT) {
        throw new ForbiddenException(
          'Landlords may only invite maintainers or tenants',
        );
      }
      if (!dto.buildingId) {
        throw new BadRequestException('buildingId is required');
      }
      const building = await this.buildingsService.findById(dto.buildingId);
      if (building.ownerId !== inviter.id) {
        throw new ForbiddenException('You do not own this building');
      }
      if (dto.role === Role.TENANT && !dto.unitId) {
        throw new BadRequestException('unitId is required for tenant invites');
      }
      return;
    }

    if (inviter.role === Role.MAINTAINER) {
      if (dto.role !== Role.TENANT) {
        throw new ForbiddenException('Maintainers may only invite tenants');
      }
      if (!dto.buildingId || !dto.unitId) {
        throw new BadRequestException(
          'buildingId and unitId are required for tenant invites',
        );
      }
      const building = await this.buildingsService.findById(dto.buildingId);
      if (building.maintainerId !== inviter.id) {
        throw new ForbiddenException(
          'You are not assigned to this building',
        );
      }
      const unit = building.units.find((u) => u.id === dto.unitId);
      if (!unit) {
        throw new NotFoundException('Unit not found in this building');
      }
      return;
    }

    throw new ForbiddenException('You are not allowed to invite users');
  }
}
