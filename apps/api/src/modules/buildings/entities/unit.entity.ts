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
import { Building } from './building.entity';
import { UnitTenant } from './unit-tenant.entity';

@Entity('units')
export class Unit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'building_id' })
  buildingId: string;

  @ManyToOne(() => Building, (building) => building.units, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'building_id' })
  building: Building;

  @Column({ name: 'unit_number' })
  unitNumber: string;

  @Column({ nullable: true })
  floor: number;

  @OneToMany(() => UnitTenant, (ut) => ut.unit)
  unitTenants: UnitTenant[];

  @Column({ name: 'monthly_rent', type: 'decimal', precision: 10, scale: 2, nullable: true })
  monthlyRent: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
