import { Module } from '@nestjs/common';
import { UsageModule } from '../usage/usage.module';
import { KeysModule } from '../keys/keys.module';
import { ApiKeyGuard } from './api-key.guard';
import { PolicyService } from './policy.service';
import { RateLimitGuard } from './rate-limit.guard';
import { TokenBucketService } from './token-bucket.service';

@Module({
  imports: [KeysModule, UsageModule],
  providers: [ApiKeyGuard, RateLimitGuard, TokenBucketService, PolicyService],
  exports: [ApiKeyGuard, RateLimitGuard, TokenBucketService, PolicyService, KeysModule, UsageModule],
})
export class AuthModule {}
