import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.module';

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

@Injectable()
export class TokenBucketService {
  constructor(private readonly redis: RedisService) {}

  /**
   * Per-key token bucket. Capacity is the key's per-minute limit.
   * Skeleton: allows every request. Replace with one atomic Redis script
   * shared by every gateway instance, and fail closed when Redis errors.
   */
  async consume(apiKeyId: string, limitPerMinute: number): Promise<RateLimitDecision> {
    void this.redis;
    void apiKeyId;
    return {
      allowed: true,
      remaining: limitPerMinute,
      retryAfterMs: 0,
    };
  }
}
