import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';
import { AdminGuard } from '../keys/admin.guard';
import { UsageService } from './usage.service';

class UsageQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month must look like 2027-01' })
  month?: string;
}

@Controller('v1/usage')
@UseGuards(AdminGuard)
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Get()
  summary(@Query() query: UsageQueryDto) {
    return this.usage.summarize(query.month);
  }
}
