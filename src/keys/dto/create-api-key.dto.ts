import { ArrayNotEmpty, IsArray, IsInt, IsNumber, IsOptional, IsPositive, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class CreateApiKeyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  allowedModels: string[];

  @IsArray()
  @IsString({ each: true })
  allowedTools: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  rateLimitPerMinute?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  monthlyBudgetUsd?: number;
}
