import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsEmail, IsNumber, Min, Max } from 'class-validator';

export class UpdateRestaurantProfileDto {
  @ApiPropertyOptional({ example: 'Namma Bengaluru Tiffin Room - Koramangala' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: '+918025259999' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'orders@nbtiffins.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '100ft Road, HAL 2nd Stage' })
  @IsOptional()
  @IsString()
  addressLine1?: string;

  @ApiPropertyOptional({ example: 8.5, description: 'Max delivery radius in KM' })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(25)
  maxDeliveryRadiusKm?: number;

  @ApiPropertyOptional({ example: true, description: 'Whether delivery orders are accepted' })
  @IsOptional()
  isDeliveryEnabled?: boolean;

  @ApiPropertyOptional({ example: 4000, description: 'Delivery fee in integer paise' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  deliveryFeePaise?: number;
}

