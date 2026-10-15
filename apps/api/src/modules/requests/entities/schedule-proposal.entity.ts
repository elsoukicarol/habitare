import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { MaintenanceRequest } from './maintenance-request.entity';
import { ScheduleStatus } from '../../../common/enums';

@Entity('schedule_proposals')
@Index('schedule_proposals_one_pending_per_request', ['requestId'], {
  unique: true,
  where: "status = 'PENDING'",
})
export class ScheduleProposal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'request_id' })
  requestId: string;

  @ManyToOne(() => MaintenanceRequest, (r) => r.scheduleProposals, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'request_id' })
  request: MaintenanceRequest;

  @Column({ name: 'proposed_by_id' })
  proposedById: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'proposed_by_id' })
  proposedBy: User;

  @Column({ name: 'proposed_date', type: 'timestamptz' })
  proposedDate: Date;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({
    type: 'enum',
    enum: ScheduleStatus,
    default: ScheduleStatus.PENDING,
  })
  status: ScheduleStatus;

  @Column({ name: 'decline_reason', type: 'text', nullable: true })
  declineReason: string | null;

  @Column({ name: 'responded_at', type: 'timestamptz', nullable: true })
  respondedAt: Date | null;

  @Column({ name: 'superseded_by_proposal_id', type: 'uuid', nullable: true })
  supersededByProposalId: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
