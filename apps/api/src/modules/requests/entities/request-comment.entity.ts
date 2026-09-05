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

@Entity('request_comments')
export class RequestComment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'request_id' })
  requestId: string;

  @ManyToOne(() => MaintenanceRequest, (request) => request.comments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'request_id' })
  request: MaintenanceRequest;

  @Column({ name: 'author_id' })
  authorId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column('text')
  message: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
