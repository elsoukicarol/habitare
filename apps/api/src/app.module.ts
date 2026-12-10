import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientIpThrottlerGuard } from './common/throttle/client-ip-throttler.guard';
import { declaresAuthThrottle } from './common/throttle/auth-throttle';
import { JobsModule } from './common/jobs/jobs.module';
import { getDatabaseConfig } from './config/database.config';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { BuildingsModule } from './modules/buildings/buildings.module';
import { RequestsModule } from './modules/requests/requests.module';
import { AnnouncementsModule } from './modules/announcements/announcements.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AdminModule } from './modules/admin/admin.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { InvitationsModule } from './modules/invitations/invitations.module';
import { S3Module } from './common/services/s3.module';
import { AttachmentsModule } from './common/attachments/attachments.module';
import { HealthModule } from './health/health.module';
import { DemoModule } from './modules/demo/demo.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: getDatabaseConfig,
      inject: [ConfigService],
    }),
    EventEmitterModule.forRoot(),
    JobsModule,
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60000, limit: 100 },
      // Every named throttler applies to every route; @Throttle only overrides
      // its limits. Without skipIf this 10/min limit would cap the whole API,
      // so it applies only where a route opts in with @Throttle({ auth }).
      {
        name: 'auth',
        ttl: 60000,
        limit: 10,
        skipIf: (ctx) => !declaresAuthThrottle(ctx),
      },
    ]),
    S3Module,
    AttachmentsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    BuildingsModule,
    RequestsModule,
    AnnouncementsModule,
    NotificationsModule,
    AdminModule,
    ExpensesModule,
    InvitationsModule,
    DemoModule,
  ],
  providers: [
    // Order matters — guards run top-to-bottom: throttle, then authenticate,
    // then authorize. Everything is authenticated by default; opt out with @Public().
    { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
