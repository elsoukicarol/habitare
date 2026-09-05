import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequestsService } from './requests.service';
import { ResolutionPdfService } from './resolution-pdf.service';
import { RequestsController } from './requests.controller';
import { MaintenanceRequest } from './entities/maintenance-request.entity';
import { RequestComment } from './entities/request-comment.entity';
import { ResolutionSignoff } from './entities/resolution-signoff.entity';
import { ScheduleProposal } from './entities/schedule-proposal.entity';
import { RequestTimelineEvent } from './entities/request-timeline-event.entity';
import { BuildingsModule } from '../buildings/buildings.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MaintenanceRequest,
      RequestComment,
      ResolutionSignoff,
      ScheduleProposal,
      RequestTimelineEvent,
    ]),
    BuildingsModule,
  ],
  controllers: [RequestsController],
  providers: [RequestsService, ResolutionPdfService],
  exports: [RequestsService],
})
export class RequestsModule {}
