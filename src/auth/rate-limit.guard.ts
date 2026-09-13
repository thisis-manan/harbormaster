import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from './authenticated-request';
import { TokenBucketService } from './token-bucket.service';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly bucket: TokenBucketService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const apiKey = request.apiKey;
    if (!apiKey) {
      throw new UnauthorizedException();
    }

    const decision = await this.bucket.consume(apiKey.id, apiKey.rateLimitPerMinute);
    if (!decision.allowed) {
      const response = context.switchToHttp().getResponse<Response>();
      response.setHeader('Retry-After', Math.max(1, Math.ceil(decision.retryAfterMs / 1000)));
      throw new HttpException('Rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
