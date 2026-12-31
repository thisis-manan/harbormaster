import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

export type AuditKind = 'chat' | 'tool_call' | 'rate_limit' | 'budget';
export type AuditDecision = 'allowed' | 'blocked' | 'error';

@Entity('audit_logs')
export class AuditLog {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  apiKeyId: string;

  @Column('varchar')
  kind: AuditKind;

  @Column('varchar')
  decision: AuditDecision;

  @Column({ type: 'text', nullable: true })
  model: string | null;

  @Column({ type: 'text', nullable: true })
  toolName: string | null;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
