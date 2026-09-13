import { Module } from '@nestjs/common';
import { KeysModule } from '../keys/keys.module';
import { ApiKeyGuard } from './api-key.guard';
import { PolicyService } from './policy.service';
import { RateLimitGuard } from './rate-limit.guard';
import { TokenBucketService } from './token-bucket.service';

@Module({
  imports: [KeysModule],
  providers: [ApiKeyGuard, RateLimitGuard, TokenBucketService, PolicyService],
  exports: [ApiKeyGuard, RateLimitGuard, TokenBucketService, PolicyService, KeysModule],
})
export class AuthModule {}
