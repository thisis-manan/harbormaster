import {
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { catchError, concatMap, from, Observable, throwError } from 'rxjs';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import type { AuditDecision } from './audit-log.entity';
import { UsageService } from './usage.service';

@Injectable()
export class UsageInterceptor implements NestInterceptor {
  private readonly logger = new Logger(UsageInterceptor.name);

  constructor(private readonly usage: UsageService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const started = Date.now();

    return next.handle().pipe(
      concatMap(async (value) => {
        await this.safeRecord(request, started, 'ok');
        return value;
      }),
      catchError((err: unknown) =>
        from(this.safeRecord(request, started, 'error', err)).pipe(concatMap(() => throwError(() => err))),
      ),
    );
  }

  private async safeRecord(
    request: AuthenticatedRequest,
    started: number,
    fallbackStatus: 'ok' | 'error',
    err?: unknown,
  ): Promise<void> {
    if (!request.apiKey) {
      return;
    }

    const snapshot = request.usageSnapshot;
    const status = snapshot?.status ?? fallbackStatus;
    try {
      await this.usage.record({
        apiKeyId: request.apiKey.id,
        model: snapshot?.model,
        provider: snapshot?.provider,
        promptTokens: snapshot?.promptTokens,
        completionTokens: snapshot?.completionTokens,
        latencyMs: Date.now() - started,
        streamed: snapshot?.streamed,
        status,
      });
      await this.usage.recordAudit({
        apiKeyId: request.apiKey.id,
        kind: 'chat',
        decision: decisionFor(status, err),
        model: snapshot?.model ?? null,
        reason: snapshot?.reason ?? (err instanceof Error ? err.message : null),
      });
    } catch (logError) {
      this.logger.error(
        'Failed to persist usage',
        logError instanceof Error ? logError.stack : String(logError),
      );
    }
  }
}

function decisionFor(status: 'ok' | 'error', err?: unknown): AuditDecision {
  if (status === 'ok') {
    return 'allowed';
  }
  if (err instanceof ForbiddenException) {
    return 'blocked';
  }
  return 'error';
}
