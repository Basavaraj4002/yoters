import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  IsEmail,
  Length,
  IsNumber,
  IsOptional,
  Min,
  Max,
} from 'class-validator';

export class OnboardRestaurantDto {
  @ApiProperty({ example: 'Namma Bengaluru Tiffin Room' })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiProperty({ example: 'NB Tiffins Private Limited' })
  @IsNotEmpty()
  @IsString()
  legalName: string;

  @ApiProperty({ example: '11223344556677', description: '14-digit FSSAI License Number' })
  @IsNotEmpty()
  @IsString()
  @Length(14, 14, { message: 'FSSAI License number must be exactly 14 digits' })
  fssaiLicenseNumber: string;

  @ApiPropertyOptional({ example: '29ABCDE1234F1Z5' })
  @IsOptional()
  @IsString()
  @Length(15, 15, { message: 'GSTIN must be 15 alphanumeric characters' })
  gstin?: string;

  @ApiProperty({ example: '+918025251234' })
  @IsNotEmpty()
  @IsString()
  phone: string;

  @ApiProperty({ example: 'contact@nbtiffins.com' })
  @IsNotEmpty()
  @IsEmail()
  email: string;

  @ApiProperty({ example: '45, 100ft Road, HAL 2nd Stage, Indiranagar' })
  @IsNotEmpty()
  @IsString()
  addressLine1: string;

  @ApiPropertyOptional({ example: 'Near Metro Pillar 42' })
  @IsOptional()
  @IsString()
  addressLine2?: string;

  @ApiProperty({ example: 'Bengaluru' })
  @IsNotEmpty()
  @IsString()
  city: string;

  @ApiProperty({ example: 'Karnataka' })
  @IsNotEmpty()
  @IsString()
  state: string;

  @ApiProperty({ example: '560038' })
  @IsNotEmpty()
  @IsString()
  postalCode: string;

  @ApiProperty({ example: 12.9716, description: 'Latitude' })
  @IsNotEmpty()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({ example: 77.6412, description: 'Longitude' })
  @IsNotEmpty()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;
}

