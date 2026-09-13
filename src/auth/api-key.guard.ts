import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { KeysService } from '../keys/keys.service';
import type { AuthenticatedRequest } from './authenticated-request';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly keys: KeysService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const raw = bearerToken(request);
    if (!raw) {
      throw new UnauthorizedException();
    }
    const apiKey = await this.keys.findActiveByRawKey(raw);
    if (!apiKey) {
      throw new UnauthorizedException();
    }
    request.apiKey = apiKey;
    return true;
  }
}

function bearerToken(request: Request): string | null {
  const header = request.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}
