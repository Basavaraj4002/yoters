import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsNumber, Min, Max, IsNotEmpty, IsString } from 'class-validator';

export class ApproveRestaurantDto {
  @ApiPropertyOptional({ example: 10.0, description: 'Agreed commission rate percentage' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  commissionRatePercentage?: number;

  @ApiPropertyOptional({ example: 'Verified FSSAI and Bank Passbook documents' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class SuspendRestaurantDto {
  @ApiProperty({ example: 'FSSAI License expired and not renewed' })
  @IsNotEmpty()
  @IsString()
  reason: string;
}

