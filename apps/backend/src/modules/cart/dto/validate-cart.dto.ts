import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsEnum,
  IsArray,
  ValidateNested,
  IsUUID,
  IsInt,
  Min,
  Max,
  IsOptional,
  ArrayNotEmpty,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FulfilmentType } from '@prisma/client';
import { OrderingChannel } from '../../checkout/dto/create-checkout.dto';

export class ValidateCartItemDto {
  @ApiProperty({ example: 'item-uuid-1' })
  @IsNotEmpty()
  @IsUUID()
  menuItemId: string;

  @ApiProperty({ example: 2, minimum: 1, maximum: 50 })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;

  @ApiPropertyOptional({
    description: 'Expected price in integer paise known to client. Used to detect price changes.',
    example: 9500,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedUnitPricePaise?: number;

  @ApiPropertyOptional({ example: [] })
  @IsOptional()
  @IsArray()
  selectedModifiers?: any[];
}

export class ValidateCartChildOrderDto {
  @ApiProperty({ example: 'rest-uuid-1' })
  @IsNotEmpty()
  @IsUUID()
  restaurantId: string;

  @ApiProperty({ enum: FulfilmentType, example: FulfilmentType.DELIVERY })
  @IsNotEmpty()
  @IsEnum(FulfilmentType)
  fulfilmentType: FulfilmentType;

  @ApiPropertyOptional({ example: 'addr-uuid-1' })
  @IsOptional()
  @IsUUID()
  addressId?: string;

  @ApiPropertyOptional({ example: 'table-uuid-1' })
  @IsOptional()
  @IsUUID()
  tableId?: string;

  @ApiPropertyOptional({ description: 'Cryptographically signed QR token for dine-in' })
  @IsOptional()
  @IsString()
  qrToken?: string;

  @ApiPropertyOptional({ example: 'Please do not ring the bell' })
  @IsOptional()
  @IsString()
  specialInstructions?: string;

  @ApiProperty({ type: [ValidateCartItemDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ValidateCartItemDto)
  items: ValidateCartItemDto[];
}

export class ValidateCartDto {
  @ApiPropertyOptional({
    type: [ValidateCartChildOrderDto],
    description: 'In-flight multi-restaurant cart payload to validate. If omitted, customer server-stored cart is validated.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ValidateCartChildOrderDto)
  childOrders?: ValidateCartChildOrderDto[];

  @ApiPropertyOptional({ enum: OrderingChannel, example: OrderingChannel.CUSTOMER_MOBILE_APP })
  @IsOptional()
  @IsEnum(OrderingChannel)
  channel?: OrderingChannel;
}

export class AddCartItemDto {
  @ApiProperty({ example: 'rest-uuid-1' })
  @IsNotEmpty()
  @IsUUID()
  restaurantId: string;

  @ApiProperty({ example: 'item-uuid-1' })
  @IsNotEmpty()
  @IsUUID()
  menuItemId: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 50 })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;

  @ApiPropertyOptional({ example: [] })
  @IsOptional()
  @IsArray()
  selectedModifiers?: any[];
}

export class UpdateCartItemDto {
  @ApiProperty({ example: 2, minimum: 1, maximum: 50 })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;
}

export interface UnavailableItemReport {
  menuItemId: string;
  itemName: string;
  reason: 'SOLD_OUT' | 'DISCONTINUED' | 'NOT_FOUND';
}

export interface RestaurantErrorReport {
  restaurantId: string;
  restaurantName?: string;
  reason: 'RESTAURANT_NOT_FOUND' | 'RESTAURANT_INACTIVE' | 'RESTAURANT_CLOSED' | 'MINIMUM_ORDER_NOT_MET' | 'INVALID_FULFILMENT' | 'DELIVERY_UNAVAILABLE';
  details?: any;
}

export interface ItemErrorReport {
  menuItemId: string;
  itemName?: string;
  reason: 'INVALID_QUANTITY' | 'QUANTITY_LIMIT_EXCEEDED' | 'PRICE_MISMATCH' | 'ITEM_UNAVAILABLE' | 'ITEM_DISCONTINUED';
  details?: any;
}

export interface ValidatedItemBreakdown {
  menuItemId: string;
  itemName: string;
  quantity: number;
  unitPricePaise: number;
  totalPricePaise: number;
  isAvailable: boolean;
  priceChanged: boolean;
  previousPricePaise?: number;
  errors: string[];
}

export interface ValidatedRestaurantBreakdown {
  restaurantId: string;
  restaurantName: string;
  isValid: boolean;
  fulfilmentType: FulfilmentType;
  subtotalPaise: number;
  taxPaise: number;
  deliveryFeePaise: number;
  platformFeePaise: number;
  totalAmountPaise: number;
  errors: string[];
  items: ValidatedItemBreakdown[];
}

export interface CartValidationResultDto {
  isValid: boolean;
  priceMismatchDetected: boolean;
  unavailableItems: UnavailableItemReport[];
  errors: string[];
  restaurantErrors: RestaurantErrorReport[];
  itemErrors: ItemErrorReport[];
  breakdown: {
    restaurants: ValidatedRestaurantBreakdown[];
    grandSubtotalPaise: number;
    grandTaxPaise: number;
    grandDeliveryFeePaise: number;
    grandPlatformFeePaise: number;
    grandTotalAmountPaise: number;
  };
}
