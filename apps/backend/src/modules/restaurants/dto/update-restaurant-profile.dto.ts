import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsEmail,
  IsNumber,
  IsBoolean,
  IsArray,
  Min,
  Max,
} from 'class-validator';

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
  @IsBoolean()
  isDeliveryEnabled?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Whether dine-in orders are accepted' })
  @IsOptional()
  @IsBoolean()
  isDineInEnabled?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Whether takeaway orders are accepted' })
  @IsOptional()
  @IsBoolean()
  isTakeawayEnabled?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Whether the restaurant is currently open and accepting orders' })
  @IsOptional()
  @IsBoolean()
  isAcceptingOrders?: boolean;

  @ApiPropertyOptional({ example: ['Resto', 'Chinese'], description: 'Venue/cuisine labels shown to customers' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  labels?: string[];

  @ApiPropertyOptional({ example: 4000, description: 'Delivery fee in integer paise' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  deliveryFeePaise?: number;
}

