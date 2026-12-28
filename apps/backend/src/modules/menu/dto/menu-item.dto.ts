import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsEnum,
  IsBoolean,
  IsUUID,
  IsArray,
} from 'class-validator';
import { DietaryType } from '@prisma/client';

export class CreateMenuItemDto {
  @ApiProperty({ example: 'Ghee Roast Masala Dosa' })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'Crispy golden red-rice crepe roasted in pure cow ghee' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'cat-uuid-1', description: 'Category UUID within this restaurant' })
  @IsNotEmpty()
  @IsUUID()
  categoryId: string;

  @ApiProperty({ enum: DietaryType, example: DietaryType.VEG })
  @IsNotEmpty()
  @IsEnum(DietaryType)
  dietaryType: DietaryType;

  @ApiProperty({
    example: 14000,
    description: 'Base price in Indian Paise (e.g. 14000 paise = ₹140.00)',
  })
  @IsNotEmpty()
  @IsInt({ message: 'Price must be an integer amount in paise' })
  @Min(0, { message: 'Price in paise cannot be negative' })
  basePricePaise: number;

  @ApiPropertyOptional({ example: 15, default: 20, description: 'Prep time in minutes' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(180)
  preparationTimeMinutes?: number;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({
    type: [String],
    example: ['https://storage.yoters.com/uploads/menu-items/dosa.jpg'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  imageUrls?: string[];
}

export class UpdateMenuItemDto {
  @ApiPropertyOptional({ example: 'Ghee Roast Masala Dosa' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: 'Updated description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'cat-uuid-1' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ enum: DietaryType, example: DietaryType.VEG })
  @IsOptional()
  @IsEnum(DietaryType)
  dietaryType?: DietaryType;

  @ApiPropertyOptional({ example: 15000, description: 'Updated price in paise' })
  @IsOptional()
  @IsInt({ message: 'Price must be an integer amount in paise' })
  @Min(0, { message: 'Price in paise cannot be negative' })
  basePricePaise?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(180)
  preparationTimeMinutes?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    type: [String],
    example: ['https://storage.yoters.com/uploads/menu-items/dosa.jpg'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  imageUrls?: string[];
}

export class ToggleItemAvailabilityDto {
  @ApiProperty({ example: false, description: '86-ing flag: set false when item is sold out' })
  @IsNotEmpty()
  @IsBoolean()
  isAvailable: boolean;
}

export class AddMenuItemImageDto {
  @ApiProperty({ example: 'https://storage.yoters.com/uploads/menu-items/dosa.jpg' })
  @IsNotEmpty()
  @IsString()
  imageUrl: string;

  @ApiPropertyOptional({ example: 1, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

