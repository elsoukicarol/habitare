import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { MaintenanceRequest } from './maintenance-request.entity';
import { User } from '../../users/entities/user.entity';

export enum RequestTimelineEventType {
  SUBMITTED = 'submitted',
  ACKNOWLEDGED = 'acknowledged',
  SCHEDULE_PROPOSED = 'schedule_proposed',
  SCHEDULE_ACCEPTED = 'schedule_accepted',
  SCHEDULE_DECLINED = 'schedule_declined',
  SCHEDULE_COUNTERED = 'schedule_countered',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  SIGNED_OFF = 'signed_off',
  DISPUTED = 'disputed',
  CLOSED_WITHOUT_RESOLVING = 'closed_without_resolving',
}

@Entity('request_timeline_events')
@Index('request_timeline_request_occurred_at', ['requestId', 'occurredAt'])
export class RequestTimelineEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'request_id', type: 'uuid' })
  requestId: string;

  @ManyToOne(() => MaintenanceRequest, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'request_id' })
  request: MaintenanceRequest;

  @Column({ type: 'enum', enum: RequestTimelineEventType })
  type: RequestTimelineEventType;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_id' })
  actor: User | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
