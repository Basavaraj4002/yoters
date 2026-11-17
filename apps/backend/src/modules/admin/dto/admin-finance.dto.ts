import { IsString, IsInt, Min, MinLength, IsOptional, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentStatus, PaymentMethod, RefundStatus, ReconciliationStatus } from '@prisma/client';

export class AdminRefundOverrideDto {
  @ApiProperty({ description: 'Order UUID to refund' })
  @IsString()
  orderId: string;

  @ApiProperty({ description: 'Amount in paise to refund', minimum: 1 })
  @IsInt()
  @Min(1)
  amountPaise: number;

  @ApiProperty({ description: 'Reason for admin refund override', minLength: 3 })
  @IsString()
  @MinLength(3)
  reason: string;
}

export class ResolveReconciliationExceptionDto {
  @ApiProperty({ description: 'Resolution explanation and action taken', minLength: 3 })
  @IsString()
  @MinLength(3)
  resolutionNotes: string;
}

export class AdminPaymentsFilterDto {
  @ApiPropertyOptional({ enum: PaymentStatus })
  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @ApiPropertyOptional({ enum: PaymentMethod })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 20;
}

export class AdminCashCollectionsFilterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  restaurantId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 20;
}

export class AdminRefundsFilterDto {
  @ApiPropertyOptional({ enum: RefundStatus })
  @IsOptional()
  @IsEnum(RefundStatus)
  status?: RefundStatus;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 20;
}
