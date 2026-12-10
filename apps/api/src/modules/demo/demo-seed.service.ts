import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { DataSource, EntityTarget, ObjectLiteral } from 'typeorm';
import {
  AnnouncementType,
  ExpenseCategory,
  RequestCategory,
  RequestPriority,
  Role,
} from '../../common/enums';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../common/demo/demo';
import { AnnouncementsService } from '../announcements/announcements.service';
import { Building } from '../buildings/entities/building.entity';
import { Unit } from '../buildings/entities/unit.entity';
import { BuildingsService } from '../buildings/buildings.service';
import { ExpensesService } from '../expenses/expenses.service';
import { MaintenanceRequest } from '../requests/entities/maintenance-request.entity';
import { RequestComment } from '../requests/entities/request-comment.entity';
import { RequestTimelineEvent } from '../requests/entities/request-timeline-event.entity';
import { ScheduleProposal } from '../requests/entities/schedule-proposal.entity';
import { RequestsService } from '../requests/requests.service';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';

const DAY = 24 * 60 * 60 * 1000;

/** The seeded buildings are in Spain, so visit hours are Madrid wall time. */
const DEMO_TZ = 'Europe/Madrid';

/** Minutes `timeZone` is ahead of UTC at `at` (handles summer time). */
function utcOffsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    n('year'),
    n('month') - 1,
    n('day'),
    n('hour'),
    n('minute'),
  );
  return Math.round((wall - at.getTime()) / 60000);
}

/** `days` from now at `hour`:00 Madrid time, so visits read naturally. */
function daysFromNow(days: number, hour = 10): string {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(hour, 0, 0, 0);
  return new Date(
    d.getTime() - utcOffsetMinutes(d, DEMO_TZ) * 60000,
  ).toISOString();
}

function isoDate(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
}

export type DemoSeedSummary = {
  users: number;
  buildings: number;
  requests: number;
  announcements: number;
  expenses: number;
};

/**
 * Wipes the database and fills it with a small, realistic portfolio for the
 * public demo. Everything goes through the same service methods the API's
 * endpoints use, so timelines, notifications, sign-offs and job scheduling
 * are exactly what real use produces. Afterwards, history is backdated so the
 * demo reads like a few weeks of activity rather than one burst.
 *
 * Destructive: callers must check demo mode first (DemoController, the
 * seed-demo script).
 */
@Injectable()
export class DemoSeedService {
  private readonly logger = new Logger(DemoSeedService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly buildingsService: BuildingsService,
    private readonly requestsService: RequestsService,
    private readonly announcementsService: AnnouncementsService,
    private readonly expensesService: ExpensesService,
  ) {}

  async reset(): Promise<DemoSeedSummary> {
    await this.wipe();

    // --- People -----------------------------------------------------------
    // Only the tenant and maintainer passwords are published. Everyone else,
    // the super admin above all, gets a random one nobody knows.
    const admin = await this.user(
      'admin@habitare.example',
      'Habitare Admin',
      Role.SUPER_ADMIN,
    );
    const maintainer = await this.user(
      DEMO_ACCOUNTS.maintainer,
      'Marta Ruiz',
      Role.MAINTAINER,
      DEMO_PASSWORD,
    );
    const otherMaintainer = await this.user(
      'jordi@habitare.example',
      'Jordi Vidal',
      Role.MAINTAINER,
    );
    const tenant = await this.user(
      DEMO_ACCOUNTS.tenant,
      'Lucía Fernández',
      Role.TENANT,
      DEMO_PASSWORD,
    );
    const neighbours = await Promise.all(
      [
        ['daniel@habitare.example', 'Daniel Ortega'],
        ['sofia@habitare.example', 'Sofía Navarro'],
        ['tomas@habitare.example', 'Tomás Herrera'],
        ['ines@habitare.example', 'Inés Castillo'],
        ['pablo@habitare.example', 'Pablo Serrano'],
      ].map(([email, name]) => this.user(email, name, Role.TENANT)),
    );
    const [daniel, sofia, tomas, ines, pablo] = neighbours;

    // --- Buildings, units, occupancy -------------------------------------
    const alameda = await this.building(admin, maintainer, {
      name: 'Edificio Alameda',
      country: 'Spain',
      city: 'Madrid',
      address: 'Calle de Alcalá 112',
    });
    const puerto = await this.building(admin, maintainer, {
      name: 'Residencial del Puerto',
      country: 'Spain',
      city: 'Valencia',
      address: 'Avenida del Puerto 45',
    });
    // Assigned to the other maintainer: the demo maintainer must not see it.
    const olivos = await this.building(admin, otherMaintainer, {
      name: 'Casa de los Olivos',
      country: 'Spain',
      city: 'Sevilla',
      address: 'Calle Feria 23',
    });

    const units = {
      a1A: await this.unit(admin, alameda, '1A', 1, 950),
      a1B: await this.unit(admin, alameda, '1B', 1, 980),
      a2B: await this.unit(admin, alameda, '2B', 2, 1050),
      a3A: await this.unit(admin, alameda, '3A', 3, 1200),
      p1: await this.unit(admin, puerto, '101', 1, 820),
      p2: await this.unit(admin, puerto, '204', 2, 870),
      o1: await this.unit(admin, olivos, 'Bajo A', 0, 700),
    };
    await this.unit(admin, puerto, '305', 3, 900); // vacant

    await this.occupy(admin, alameda, units.a2B, tenant);
    await this.occupy(admin, alameda, units.a1A, daniel);
    await this.occupy(admin, alameda, units.a3A, sofia);
    await this.occupy(admin, puerto, units.p1, tomas);
    await this.occupy(admin, puerto, units.p2, ines);
    await this.occupy(admin, olivos, units.o1, pablo);

    // --- The demo tenant's requests, one at each stage --------------------
    const tap = await this.request(tenant, {
      title: 'Kitchen tap keeps dripping',
      description:
        'The cold tap in the kitchen drips constantly, even when fully closed. It started last week and is getting worse.',
      category: RequestCategory.PLUMBING,
      priority: RequestPriority.MEDIUM,
    });

    // Waiting for the tenant: accept or counter-propose the maintainer's time.
    const heating = await this.request(tenant, {
      title: 'Radiator in the bedroom stays cold',
      description:
        'The bedroom radiator does not heat up at all. The living-room one works fine. I already tried bleeding it.',
      category: RequestCategory.HVAC,
      priority: RequestPriority.HIGH,
    });
    await this.requestsService.acknowledge(heating.id, maintainer);
    await this.requestsService.createScheduleProposal(heating.id, maintainer, {
      proposedDate: daysFromNow(2, 9),
      notes:
        'I can come first thing in the morning. Will need access to the bedroom.',
    });

    // Visit confirmed, work in progress.
    const light = await this.request(tenant, {
      title: 'Hallway light flickering',
      description:
        'The ceiling light in the entrance hall flickers and sometimes goes off completely.',
      category: RequestCategory.ELECTRICAL,
      priority: RequestPriority.LOW,
    });
    await this.requestsService.acknowledge(light.id, maintainer);
    const lightVisit = await this.requestsService.createScheduleProposal(
      light.id,
      maintainer,
      { proposedDate: daysFromNow(4, 16) },
    );
    await this.requestsService.acceptSchedule(light.id, lightVisit.id, tenant);
    await this.requestsService.addComment(light.id, tenant, {
      message: 'Thanks! The intercom code is 2B, I will be home all afternoon.',
    });

    // Resolved, waiting for the tenant to sign off or dispute.
    const washer = await this.request(tenant, {
      title: 'Washing machine not draining',
      description:
        'Water stays in the drum at the end of every cycle. The filter looks clean.',
      category: RequestCategory.APPLIANCE,
      priority: RequestPriority.MEDIUM,
    });
    await this.requestsService.acknowledge(washer.id, maintainer);
    const washerVisit = await this.requestsService.createScheduleProposal(
      washer.id,
      maintainer,
      { proposedDate: daysFromNow(1, 11) },
    );
    await this.requestsService.acceptSchedule(
      washer.id,
      washerVisit.id,
      tenant,
    );
    await this.requestsService.resolve(
      washer.id,
      maintainer,
      {
        notes:
          'Replaced the drain pump and cleared a blockage in the hose. Ran two full cycles to confirm it drains.',
      },
      [],
    );

    // Finished: resolved and signed off.
    const window = await this.request(tenant, {
      title: 'Living-room window does not close',
      description: 'The window handle turns but the window will not lock shut.',
      category: RequestCategory.STRUCTURAL,
      priority: RequestPriority.MEDIUM,
    });
    await this.requestsService.acknowledge(window.id, maintainer);
    const windowVisit = await this.requestsService.createScheduleProposal(
      window.id,
      maintainer,
      { proposedDate: daysFromNow(1, 15) },
    );
    await this.requestsService.acceptSchedule(
      window.id,
      windowVisit.id,
      tenant,
    );
    await this.requestsService.resolve(
      window.id,
      maintainer,
      { notes: 'Adjusted the hinges and replaced the locking mechanism.' },
      [],
    );
    await this.requestsService.signResolution(window.id, tenant);

    // --- Neighbours: work waiting in the maintainer's queue ---------------
    await this.request(sofia, {
      title: 'No hot water since this morning',
      description: 'Boiler shows error E119 and will not restart.',
      category: RequestCategory.HVAC,
      priority: RequestPriority.URGENT,
    });
    const doorbell = await this.request(daniel, {
      title: 'Doorbell not working',
      description:
        'Visitors have to call me because the doorbell makes no sound.',
      category: RequestCategory.ELECTRICAL,
      priority: RequestPriority.LOW,
    });
    await this.requestsService.acknowledge(doorbell.id, maintainer);

    // The tenant countered the maintainer's time: the maintainer's move.
    const leak = await this.request(tomas, {
      title: 'Damp patch on the bathroom ceiling',
      description:
        'A brown patch appeared on the ceiling above the shower. Possibly a leak from the flat upstairs.',
      category: RequestCategory.PLUMBING,
      priority: RequestPriority.HIGH,
    });
    await this.requestsService.acknowledge(leak.id, maintainer);
    await this.requestsService.createScheduleProposal(leak.id, maintainer, {
      proposedDate: daysFromNow(3, 9),
    });
    await this.requestsService.createScheduleProposal(leak.id, tomas, {
      proposedDate: daysFromNow(3, 18),
      notes: 'I work until 17:30. Could you come in the evening instead?',
    });

    const fridge = await this.request(ines, {
      title: 'Fridge making a loud noise',
      description:
        'Rattling noise from the back of the fridge, mostly at night.',
      category: RequestCategory.APPLIANCE,
      priority: RequestPriority.LOW,
    });

    // In the other maintainer's building: invisible to the demo maintainer.
    await this.request(pablo, {
      title: 'Garage door remote not working',
      description: 'The remote stopped opening the garage door.',
      category: RequestCategory.OTHER,
      priority: RequestPriority.MEDIUM,
    });

    // --- History: spread the activity over the past weeks -----------------
    await this.backdate(window, 26, { visitInPast: true });
    await this.backdate(washer, 9, { visitInPast: true });
    await this.backdate(heating, 6);
    await this.backdate(light, 5);
    await this.backdate(leak, 4);
    await this.backdate(doorbell, 3);
    await this.backdate(fridge, 2);
    await this.backdate(tap, 1);

    // --- Announcements ----------------------------------------------------
    await this.announcementsService.create(maintainer, {
      buildingId: alameda.id,
      title: 'Water shut-off on Tuesday',
      message:
        'Water will be off from 10:00 to 13:00 on Tuesday while we replace the main valve. Please store some water in advance.',
      type: AnnouncementType.MAINTENANCE,
    });
    await this.announcementsService.create(maintainer, {
      buildingId: alameda.id,
      title: 'New recycling bins in the courtyard',
      message:
        'Separate bins for glass, paper and packaging are now in the courtyard. Thanks for helping keep it tidy.',
      type: AnnouncementType.GENERAL,
    });
    await this.announcementsService.create(maintainer, {
      buildingId: alameda.id,
      title: 'Lift inspection',
      message:
        'The annual lift inspection takes place next week. The lift will be out of service for about two hours.',
      type: AnnouncementType.MAINTENANCE,
      scheduledDate: daysFromNow(5, 8),
    });
    await this.announcementsService.create(maintainer, {
      buildingId: puerto.id,
      title: 'Quiet hours reminder',
      message: 'Please keep noise down between 22:00 and 08:00.',
      type: AnnouncementType.RULE_UPDATE,
    });

    // --- Expenses ---------------------------------------------------------
    const expenses: Array<
      [Building, ExpenseCategory, string, number, number, string?]
    > = [
      [
        alameda,
        ExpenseCategory.APPLIANCE,
        'Drain pump for washing machine (2B)',
        86.4,
        9,
        washer.id,
      ],
      [
        alameda,
        ExpenseCategory.STRUCTURAL,
        'Window locking mechanism (2B)',
        54.9,
        25,
        window.id,
      ],
      [
        alameda,
        ExpenseCategory.CLEANING,
        'Monthly common-area cleaning',
        320,
        14,
      ],
      [
        alameda,
        ExpenseCategory.PLUMBING,
        'Main water valve replacement',
        410,
        20,
      ],
      [
        alameda,
        ExpenseCategory.LANDSCAPING,
        'Courtyard plants and soil',
        75.5,
        32,
      ],
      [puerto, ExpenseCategory.ELECTRICAL, 'LED bulbs for stairwell', 48.2, 11],
      [
        puerto,
        ExpenseCategory.CLEANING,
        'Monthly common-area cleaning',
        280,
        14,
      ],
      [puerto, ExpenseCategory.GENERAL, 'Lift maintenance contract', 190, 40],
    ];
    for (const [
      building,
      category,
      description,
      amount,
      daysAgo,
      requestId,
    ] of expenses) {
      await this.expensesService.create(maintainer, {
        buildingId: building.id,
        category,
        description,
        amount,
        date: isoDate(daysAgo),
        ...(requestId ? { requestId } : {}),
      });
    }

    const summary: DemoSeedSummary = {
      users: 3 + 1 + neighbours.length,
      buildings: 3,
      requests: 10,
      announcements: 4,
      expenses: expenses.length,
    };
    this.logger.log(`Demo data reset: ${JSON.stringify(summary)}`);
    return summary;
  }

  /** Empty every application table; keeps `migrations` and the pg-boss schema. */
  private async wipe(): Promise<void> {
    const tables = this.dataSource.entityMetadatas
      .map((m) => `"${m.tableName}"`)
      .join(', ');
    await this.dataSource.query(
      `TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`,
    );
    await this.dataSource.query(
      'ALTER SEQUENCE IF EXISTS maintenance_request_ref_seq RESTART WITH 1',
    );
  }

  private async user(
    email: string,
    name: string,
    role: Role,
    password = randomBytes(24).toString('base64url'),
  ): Promise<User> {
    return this.usersService.create({
      email,
      name,
      role,
      password: await bcrypt.hash(password, 10),
    });
  }

  private async building(
    admin: User,
    maintainer: User,
    dto: { name: string; country: string; city: string; address: string },
  ): Promise<Building> {
    const building = await this.buildingsService.create(admin.id, dto);
    return this.buildingsService.update(building.id, {
      maintainerId: maintainer.id,
    });
  }

  private unit(
    admin: User,
    building: Building,
    unitNumber: string,
    floor: number,
    monthlyRent: number,
  ): Promise<Unit> {
    return this.buildingsService.addUnit(building.id, admin.id, {
      unitNumber,
      floor,
      monthlyRent,
    });
  }

  private async occupy(
    admin: User,
    building: Building,
    unit: Unit,
    tenant: User,
  ): Promise<void> {
    await this.buildingsService.assignTenant(
      building.id,
      unit.id,
      tenant.id,
      admin.id,
      true,
    );
  }

  private request(
    tenant: User,
    dto: {
      title: string;
      description: string;
      category: RequestCategory;
      priority: RequestPriority;
    },
  ): Promise<MaintenanceRequest> {
    return this.requestsService.create(tenant, dto, []);
  }

  /**
   * Move a request's history `days` into the past. With `visitInPast`, the
   * agreed visit moves too, so finished work doesn't show a future visit.
   */
  private async backdate(
    request: MaintenanceRequest,
    days: number,
    { visitInPast = false } = {},
  ): Promise<void> {
    const shift = `INTERVAL '${Math.round(days * 24)} hours'`;
    const col = <T extends ObjectLiteral>(
      entity: EntityTarget<T>,
      prop: string,
    ) =>
      `"${this.dataSource.getMetadata(entity).findColumnWithPropertyName(prop)!.databaseName}"`;
    const byRequest = <T extends ObjectLiteral>(
      entity: EntityTarget<T>,
      props: string[],
    ) => {
      const meta = this.dataSource.getMetadata(entity);
      const sets = props
        .filter((p) => meta.findColumnWithPropertyName(p))
        .map((p) => `${col(entity, p)} = ${col(entity, p)} - ${shift}`)
        .join(', ');
      return this.dataSource.query(
        `UPDATE "${meta.tableName}" SET ${sets} WHERE ${col(entity, 'requestId')} = $1`,
        [request.id],
      );
    };

    const reqMeta = this.dataSource.getMetadata(MaintenanceRequest);
    const reqProps = [
      'createdAt',
      'updatedAt',
      ...(visitInPast ? ['scheduledDate'] : []),
    ];
    await this.dataSource.query(
      `UPDATE "${reqMeta.tableName}" SET ${reqProps
        .map(
          (p) =>
            `${col(MaintenanceRequest, p)} = ${col(MaintenanceRequest, p)} - ${shift}`,
        )
        .join(', ')} WHERE "id" = $1`,
      [request.id],
    );
    await byRequest(RequestTimelineEvent, ['occurredAt', 'createdAt']);
    await byRequest(RequestComment, ['createdAt']);
    await byRequest(ScheduleProposal, [
      'createdAt',
      'respondedAt',
      ...(visitInPast ? ['proposedDate'] : []),
    ]);
  }
}
