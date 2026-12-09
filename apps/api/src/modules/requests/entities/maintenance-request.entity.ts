import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Unit } from '../../buildings/entities/unit.entity';
import { RequestComment } from './request-comment.entity';
import { ResolutionSignoff } from './resolution-signoff.entity';
import { ScheduleProposal } from './schedule-proposal.entity';
import {
  RequestStatus,
  RequestCategory,
  RequestPriority,
} from '../../../common/enums';

@Entity('maintenance_requests')
export class MaintenanceRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'reference_id', unique: true })
  referenceId: string;

  @Index()
  @Column({ name: 'unit_id' })
  unitId: string;

  @ManyToOne(() => Unit, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'unit_id' })
  unit: Unit;

  @Index()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: User;

  @Column({ name: 'assigned_to_id', type: 'uuid', nullable: true })
  assignedToId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User | null;

  @Column()
  title: string;

  @Column('text')
  description: string;

  @Column({ type: 'enum', enum: RequestCategory })
  category: RequestCategory;

  @Column({
    type: 'enum',
    enum: RequestPriority,
    default: RequestPriority.MEDIUM,
  })
  priority: RequestPriority;

  @Column({
    type: 'enum',
    enum: RequestStatus,
    default: RequestStatus.OPEN,
  })
  status: RequestStatus;

  @Column({ name: 'scheduled_date', type: 'timestamptz', nullable: true })
  scheduledDate: Date | null;

  @OneToMany(() => RequestComment, (comment) => comment.request)
  comments: RequestComment[];

  @OneToMany(() => ResolutionSignoff, (signoff) => signoff.request)
  signoffs: ResolutionSignoff[];

  @OneToMany(() => ScheduleProposal, (proposal) => proposal.request)
  scheduleProposals: ScheduleProposal[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
