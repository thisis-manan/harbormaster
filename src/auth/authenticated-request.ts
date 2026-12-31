import type { Request } from 'express';
import type { ApiKey } from '../keys/api-key.entity';

export interface UsageSnapshot {
  model?: string;
  provider?: string;
  promptTokens?: number;
  completionTokens?: number;
  streamed?: boolean;
  reason?: string;
  status?: 'ok' | 'error';
}

export interface AuthenticatedRequest extends Request {
  apiKey?: ApiKey;
  usageSnapshot?: UsageSnapshot;
}
