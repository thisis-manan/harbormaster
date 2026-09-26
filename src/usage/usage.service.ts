import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import { AuditDecision, AuditKind, AuditLog } from './audit-log.entity';
import { estimateCost } from './pricing';
import { UsageRecord } from './usage-record.entity';

export interface RecordUsageInput {
  apiKeyId: string;
  model?: string;
  provider?: string;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs: number;
  streamed?: boolean;
  status: 'ok' | 'error';
}

export interface RecordAuditInput {
  apiKeyId: string;
  kind: AuditKind;
  decision: AuditDecision;
  model?: string | null;
  toolName?: string | null;
  reason?: string | null;
}

@Injectable()
export class UsageService {
  constructor(
    @InjectRepository(UsageRecord)
    private readonly usage: Repository<UsageRecord>,
    @InjectRepository(AuditLog)
    private readonly audits: Repository<AuditLog>,
  ) {}

  async record(input: RecordUsageInput): Promise<void> {
    const promptTokens = input.promptTokens ?? 0;
    const completionTokens = input.completionTokens ?? 0;
    await this.usage.save(
      this.usage.create({
        id: randomUUID(),
        apiKeyId: input.apiKeyId,
        model: input.model ?? null,
        provider: input.provider ?? null,
        promptTokens,
        completionTokens,
        costUsd: estimateCost(input.model, promptTokens, completionTokens),
        latencyMs: input.latencyMs,
        streamed: input.streamed ?? false,
        status: input.status,
      }),
    );
  }

  async recordAudit(input: RecordAuditInput): Promise<void> {
    await this.audits.save(
      this.audits.create({
        id: randomUUID(),
        apiKeyId: input.apiKeyId,
        kind: input.kind,
        decision: input.decision,
        model: input.model ?? null,
        toolName: input.toolName ?? null,
        reason: input.reason ?? null,
      }),
    );
  }
}
