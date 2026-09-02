import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from './admin.guard';
import { CreateApiKeyDto } from './dto/create-api-key.dto';
import { KeysService } from './keys.service';

@Controller('v1/keys')
@UseGuards(AdminGuard)
export class KeysController {
  constructor(private readonly keys: KeysService) {}

  @Post()
  @HttpCode(201)
  create(@Body() dto: CreateApiKeyDto) {
    return this.keys.create(dto);
  }

  @Get()
  list() {
    return this.keys.list();
  }

  @Post(':id/revoke')
  @HttpCode(200)
  revoke(@Param('id', ParseUUIDPipe) id: string) {
    return this.keys.revoke(id);
  }
}
