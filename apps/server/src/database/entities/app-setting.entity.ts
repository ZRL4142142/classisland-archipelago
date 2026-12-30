import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('app_settings')
export class AppSettingEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  key!: string;

  @Column({ type: 'longtext', nullable: true })
  value!: string | null;

  @UpdateDateColumn()
  updatedAt!: Date;
}
