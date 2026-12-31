import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.module';

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterMs: number;
}

/**
 * Each key has a bucket that holds up to `limit` tokens and refills over one minute.
 * A request takes one token, or is rejected if none are left.
 *
 * Redis runs a script as one step, so two gateway instances cannot spend the same token.
 * It also uses the clock in Redis, so the instances do not need matching clocks.
 */
const TAKE_TOKEN = `
local limit = tonumber(ARGV[1])
local tokens_per_ms = limit / 60000

local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)

local bucket = redis.call('HMGET', KEYS[1], 'tokens', 'updated_at')
local tokens = tonumber(bucket[1]) or limit
local updated_at = tonumber(bucket[2]) or now

tokens = math.min(limit, tokens + (now - updated_at) * tokens_per_ms)

local allowed = 0
local retry_after_ms = 0
if tokens >= 1 then
  allowed = 1
  tokens = tokens - 1
else
  retry_after_ms = math.ceil((1 - tokens) / tokens_per_ms)
end

redis.call('HSET', KEYS[1], 'tokens', tokens, 'updated_at', now)
redis.call('PEXPIRE', KEYS[1], 60000) -- an idle bucket is full again after a minute
return { allowed, retry_after_ms }
`;

@Injectable()
export class TokenBucketService {
  constructor(private readonly redis: RedisService) {}

  async consume(apiKeyId: string, limitPerMinute: number): Promise<RateLimitDecision> {
    const reply = await this.redis.client.eval(
      TAKE_TOKEN,
      1,
      `rate-limit:${apiKeyId}`,
      limitPerMinute,
    );
    const [allowed, retryAfterMs] = reply as [number, number];
    return { allowed: allowed === 1, retryAfterMs };
  }
}
