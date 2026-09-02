import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('api_keys')
export class ApiKey {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  keyHash: string;

  @Column()
  prefix: string;

  @Column('text', { array: true, default: () => "'{}'" })
  allowedModels: string[];

  @Column('text', { array: true, default: () => "'{}'" })
  allowedTools: string[];

  @Column({ default: 60 })
  rateLimitPerMinute: number;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
