import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('usage_records')
export class UsageRecord {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  apiKeyId: string;

  @Column({ type: 'text', nullable: true })
  model: string | null;

  @Column({ type: 'text', nullable: true })
  provider: string | null;

  @Column({ type: 'int', default: 0 })
  promptTokens: number;

  @Column({ type: 'int', default: 0 })
  completionTokens: number;

  @Column({ type: 'double precision', nullable: true })
  costUsd: number | null;

  @Column({ type: 'int' })
  latencyMs: number;

  @Column({ default: false })
  streamed: boolean;

  @Column('varchar')
  status: 'ok' | 'error';

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
