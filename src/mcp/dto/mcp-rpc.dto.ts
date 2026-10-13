import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';

export class McpRpcDto {
  @IsIn(['2.0'])
  jsonrpc: '2.0';

  @IsString()
  method: string;

  @IsOptional()
  @IsObject()
  params?: Record<string, unknown>;

  @IsOptional()
  id?: string | number | null;
}
