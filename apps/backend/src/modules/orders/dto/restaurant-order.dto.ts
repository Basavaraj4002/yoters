import { IsEnum, IsNotEmpty, IsOptional, IsPositive, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderStatus, FulfilmentType } from '@prisma/client';

export class RejectOrderDto {
  @ApiProperty({ description: 'Reason for rejecting the order', example: 'Items 86ed or kitchen overcapacity' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  reason: string;
}

export class AcceptOrderDto {
  @ApiPropertyOptional({ description: 'Estimated preparation time in minutes', example: 20 })
  @IsOptional()
  @IsPositive()
  estimatedReadyMinutes?: number;
}

export class UpdateOrderStatusDto {
  @ApiProperty({ description: 'Target order status', enum: OrderStatus })
  @IsEnum(OrderStatus)
  status: OrderStatus;

  @ApiPropertyOptional({ description: 'Assigned delivery rider name', example: 'Manoj Kumar' })
  @IsOptional()
  @IsString()
  riderName?: string;

  @ApiPropertyOptional({ description: 'Assigned delivery rider contact phone', example: '+91 98765 43210' })
  @IsOptional()
  @IsString()
  riderPhone?: string;
}

export class RecordCashCollectionDto {
  @ApiPropertyOptional({
    description: 'Amount collected in integer paise (defaults to full outstanding balance)',
    example: 45000,
  })
  @IsOptional()
  @IsPositive()
  amountCollectedPaise?: number;

  @ApiPropertyOptional({
    description: 'Notes on cash collection',
    example: 'Collected at counter #1 by billing staff',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}


