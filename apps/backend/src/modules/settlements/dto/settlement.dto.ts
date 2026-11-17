import {
  IsString,
  IsOptional,
  IsDateString,
  IsUUID,
  MinLength,
  IsEnum,
  IsInt,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SettlementStatus } from '@prisma/client';

export class GenerateSettlementBatchDto {
  @ApiProperty({ description: 'Start of settlement period (ISO 8601 timestamp)', example: '2026-11-01T00:00:00.000Z' })
  @IsDateString()
  periodStart: string;

  @ApiProperty({ description: 'End of settlement period (ISO 8601 timestamp)', example: '2026-11-07T23:59:59.999Z' })
  @IsDateString()
  periodEnd: string;

  @ApiPropertyOptional({ description: 'Optional restaurant UUID to generate settlement for single restaurant' })
  @IsOptional()
  @IsUUID()
  restaurantId?: string;
}

export class DisburseSettlementDto {
  @ApiProperty({ description: 'Bank transfer reference or UTR number', example: 'UTR20261117987654321' })
  @IsString()
  @MinLength(3)
  payoutTransactionRef: string;

  @ApiPropertyOptional({ description: 'Optional disbursement notes or reference details' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Timestamp when bank disbursement occurred (ISO 8601)', example: '2026-11-17T15:30:00.000Z' })
  @IsOptional()
  @IsDateString()
  disbursedAt?: string;
}

export class CancelSettlementDto {
  @ApiProperty({ description: 'Reason for cancelling the settlement draft', example: 'Calculated with incorrect commission rate' })
  @IsString()
  @MinLength(3)
  reason: string;
}

export class SettlementFilterDto {
  @ApiPropertyOptional({ description: 'Filter settlements by restaurant UUID' })
  @IsOptional()
  @IsUUID()
  restaurantId?: string;

  @ApiPropertyOptional({ enum: SettlementStatus, description: 'Filter by settlement status' })
  @IsOptional()
  @IsEnum(SettlementStatus)
  status?: SettlementStatus;

  @ApiPropertyOptional({ description: 'Page number for pagination', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Limit per page', default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 20;
}
