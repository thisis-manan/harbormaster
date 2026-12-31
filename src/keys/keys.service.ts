import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { ApiKey } from './api-key.entity';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

export interface CreatedApiKey {
  id: string;
  name: string;
  prefix: string;
  key: string;
  allowedModels: string[];
  allowedTools: string[];
  rateLimitPerMinute: number;
  monthlyBudgetUsd: number | null;
}

@Injectable()
export class KeysService {
  constructor(
    @InjectRepository(ApiKey)
    private readonly keys: Repository<ApiKey>,
  ) {}

  async create(dto: CreateApiKeyDto): Promise<CreatedApiKey> {
    const raw = `hm_${randomBytes(24).toString('base64url')}`;
    const entity = this.keys.create({
      id: randomUUID(),
      name: dto.name,
      keyHash: hashKey(raw),
      prefix: raw.slice(0, 12),
      allowedModels: dto.allowedModels,
      allowedTools: dto.allowedTools,
      rateLimitPerMinute: dto.rateLimitPerMinute ?? 60,
      monthlyBudgetUsd: dto.monthlyBudgetUsd ?? null,
      revokedAt: null,
    });
    await this.keys.save(entity);
    return {
      id: entity.id,
      name: entity.name,
      prefix: entity.prefix,
      key: raw,
      allowedModels: entity.allowedModels,
      allowedTools: entity.allowedTools,
      rateLimitPerMinute: entity.rateLimitPerMinute,
      monthlyBudgetUsd: entity.monthlyBudgetUsd,
    };
  }

  async list() {
    const rows = await this.keys.find({ order: { createdAt: 'DESC' } });
    return rows.map(toPublicKey);
  }

  async revoke(id: string) {
    const key = await this.keys.findOne({ where: { id } });
    if (!key) {
      throw new NotFoundException(`API key ${id} not found`);
    }
    if (!key.revokedAt) {
      key.revokedAt = new Date();
      await this.keys.save(key);
    }
    return toPublicKey(key);
  }

  findActiveByRawKey(raw: string): Promise<ApiKey | null> {
    return this.keys.findOne({
      where: { keyHash: hashKey(raw), revokedAt: IsNull() },
    });
  }
}

function hashKey(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

function toPublicKey(key: ApiKey) {
  return {
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    allowedModels: key.allowedModels,
    allowedTools: key.allowedTools,
    rateLimitPerMinute: key.rateLimitPerMinute,
    monthlyBudgetUsd: key.monthlyBudgetUsd,
    revokedAt: key.revokedAt,
    createdAt: key.createdAt,
  };
}
