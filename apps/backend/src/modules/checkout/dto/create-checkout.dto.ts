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
} from 'class-validator';
import { Type } from 'class-transformer';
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

  @ApiProperty({ type: [CheckoutItemInputDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CheckoutItemInputDto)
  items: CheckoutItemInputDto[];
}

export class CreateCheckoutDto {
  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.CASH })
  @IsNotEmpty()
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @ApiProperty({ type: [ChildOrderInputDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ChildOrderInputDto)
  childOrders: ChildOrderInputDto[];
}

