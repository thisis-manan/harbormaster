import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { UsageService } from '../usage/usage.service';
import type { AuthenticatedRequest } from './authenticated-request';
import { TokenBucketService, type RateLimitDecision } from './token-bucket.service';

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly bucket: TokenBucketService,
    private readonly usage: UsageService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { apiKey } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!apiKey) {
      throw new UnauthorizedException();
    }

    const decision = await this.takeToken(apiKey.id, apiKey.rateLimitPerMinute);
    if (decision.allowed) {
      return true;
    }

    // Guards run before interceptors, so UsageInterceptor never sees this request.
    await this.usage.recordAudit({
      apiKeyId: apiKey.id,
      kind: 'rate_limit',
      decision: 'blocked',
      reason: 'Rate limit exceeded',
    });
    const response = context.switchToHttp().getResponse<Response>();
    response.setHeader('Retry-After', Math.ceil(decision.retryAfterMs / 1000));
    throw new HttpException('Rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
  }

  /** Fails closed: without Redis there is no limit, and unlimited calls cost real money. */
  private async takeToken(apiKeyId: string, limit: number): Promise<RateLimitDecision> {
    try {
      return await this.bucket.consume(apiKeyId, limit);
    } catch (err) {
      this.logger.error('Rate limiter unavailable', err instanceof Error ? err.stack : String(err));
      throw new ServiceUnavailableException('Rate limiter unavailable');
    }
  }
}
