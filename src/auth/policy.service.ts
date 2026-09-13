import { ForbiddenException, Injectable } from '@nestjs/common';
import type { ApiKey } from '../keys/api-key.entity';

@Injectable()
export class PolicyService {
  assertModelAllowed(apiKey: ApiKey, model: string): void {
    if (!apiKey.allowedModels.includes(model)) {
      throw new ForbiddenException(`Model '${model}' is not allowed for this key`);
    }
  }

  assertToolAllowed(apiKey: ApiKey, toolName: string): void {
    if (!apiKey.allowedTools.includes(toolName)) {
      throw new ForbiddenException(`Tool '${toolName}' is not allowed for this key`);
    }
  }
}
