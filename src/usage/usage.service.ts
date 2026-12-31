import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import { ApiKey } from '../keys/api-key.entity';
import { AuditDecision, AuditKind, AuditLog } from './audit-log.entity';
import { monthRange } from './month';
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

  async spentThisMonth(apiKeyId: string): Promise<number> {
    const { start } = monthRange();
    const row = await this.usage
      .createQueryBuilder('usage')
      .select('COALESCE(SUM(usage.costUsd), 0)', 'total')
      .where('usage.apiKeyId = :apiKeyId AND usage.createdAt >= :start', { apiKeyId, start })
      .getRawOne<{ total: number }>();
    return row?.total ?? 0;
  }

  /** Totals for one month, per API key and model, with the most expensive first. */
  async summarize(requestedMonth?: string) {
    const { month, start, end } = monthRange(requestedMonth);
    const rows = await this.usage
      .createQueryBuilder('usage')
      .innerJoin(ApiKey, 'key', 'key.id = usage.apiKeyId')
      .select('key.id', 'apiKeyId')
      .addSelect('key.name', 'name')
      .addSelect('usage.model', 'model')
      .addSelect('COUNT(*)::int', 'requests')
      .addSelect('SUM(usage.promptTokens)::float', 'promptTokens')
      .addSelect('SUM(usage.completionTokens)::float', 'completionTokens')
      .addSelect('COALESCE(SUM(usage.costUsd), 0)', 'costUsd')
      // Answered requests with no listed price, so a total that is too low is visible.
      .addSelect(
        `(COUNT(*) FILTER (WHERE usage.costUsd IS NULL AND usage.status = 'ok'))::int`,
        'unpricedRequests',
      )
      .where('usage.createdAt >= :start AND usage.createdAt < :end', { start, end })
      .groupBy('key.id')
      .addGroupBy('usage.model')
      .orderBy('"costUsd"', 'DESC')
      .getRawMany();
    return { month, usage: rows };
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
