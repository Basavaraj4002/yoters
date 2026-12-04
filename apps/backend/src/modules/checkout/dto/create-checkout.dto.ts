import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsEnum,
  IsArray,
  ValidateNested,
  IsUUID,
  IsInt,
  Min,
  IsOptional,
  ArrayNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { PaymentMethod, FulfilmentType } from '@prisma/client';

export class CheckoutItemInputDto {
  @ApiProperty({ example: 'item-uuid-1' })
  @IsNotEmpty()
  @IsUUID()
  menuItemId: string;

  @ApiProperty({ example: 2 })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  quantity: number;
}

export class ChildOrderInputDto {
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

  @ApiPropertyOptional({ description: 'Cryptographically signed QR token required for QR dine-in ordering channel' })
  @IsOptional()
  qrToken?: string;

  @ApiProperty({ type: [CheckoutItemInputDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CheckoutItemInputDto)
  items: CheckoutItemInputDto[];
}

export enum OrderingChannel {
  QR_WEB = 'QR_WEB',
  CUSTOMER_MOBILE_APP = 'CUSTOMER_MOBILE_APP',
  DIRECT_API = 'DIRECT_API',
}

export class CreateCheckoutDto {
  @ApiPropertyOptional({
    description: 'Client-generated UUID or stable idempotency key for preventing duplicate submissions',
    example: 'c9b4e782-9988-4a11-b210-901188334455',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  idempotencyKey?: string;

  @ApiPropertyOptional({ enum: OrderingChannel, example: OrderingChannel.CUSTOMER_MOBILE_APP })
  @IsOptional()
  @IsEnum(OrderingChannel)
  channel?: OrderingChannel;

  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.ONLINE_RAZORPAY })
  @IsNotEmpty()
  @Transform(({ value }) => {
    // Backward compatibility: map legacy 'ONLINE' to canonical 'ONLINE_RAZORPAY'
    if (value === 'ONLINE') return PaymentMethod.ONLINE_RAZORPAY;
    return value;
  })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @ApiPropertyOptional({ description: 'Optional promotional coupon code' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  couponCode?: string;

  @ApiPropertyOptional({ type: [ChildOrderInputDto], description: 'Canonical list of child orders per restaurant' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChildOrderInputDto)
  childOrders?: ChildOrderInputDto[];

  /**
   * @deprecated Legacy alias for childOrders. Use childOrders in all new clients.
   */
  @ApiPropertyOptional({ type: [ChildOrderInputDto], deprecated: true, description: 'Legacy alias for childOrders' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChildOrderInputDto)
  orders?: ChildOrderInputDto[];
}


