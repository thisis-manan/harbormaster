import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from './audit-log.entity';
import { UsageRecord } from './usage-record.entity';
import { UsageService } from './usage.service';

@Module({
  imports: [TypeOrmModule.forFeature([UsageRecord, AuditLog])],
  providers: [UsageService],
  exports: [UsageService],
})
export class UsageModule {}
