import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { UsageService } from '../usage/usage.service';
import type { AuthenticatedRequest } from './authenticated-request';

/**
 * Stops a key once it has spent its budget for the month.
 * A request's cost is only known after it finishes, so requests already running
 * when the budget runs out can go slightly over it.
 */
@Injectable()
export class BudgetGuard implements CanActivate {
  constructor(private readonly usage: UsageService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { apiKey } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!apiKey) {
      throw new UnauthorizedException();
    }
    if (apiKey.monthlyBudgetUsd === null) {
      return true;
    }
    if ((await this.usage.spentThisMonth(apiKey.id)) < apiKey.monthlyBudgetUsd) {
      return true;
    }

    await this.usage.recordAudit({
      apiKeyId: apiKey.id,
      kind: 'budget',
      decision: 'blocked',
      reason: 'Monthly budget used up',
    });
    // Not 429: client libraries retry that, and retrying cannot help until next month.
    throw new HttpException('Monthly budget used up', HttpStatus.PAYMENT_REQUIRED);
  }
}
