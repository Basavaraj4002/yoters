import { IsString, IsNotEmpty, IsOptional, IsInt, Min, MaxLength, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTableDto {
  @ApiProperty({ description: 'Unique table number or label within restaurant', example: 'T-10' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  tableNumber: string;

  @ApiPropertyOptional({ description: 'Seating capacity for diners', example: 4, default: 4 })
  @IsOptional()
  @IsInt()
  @Min(1)
  seatingCapacity?: number;

  @ApiPropertyOptional({ description: 'Dining area or section name', example: 'First Floor Balcony' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  sectionName?: string;

  @ApiPropertyOptional({ description: 'Whether the table is currently in service', default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTableDto {
  @ApiPropertyOptional({ description: 'Table number or label', example: 'T-10' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  tableNumber?: string;

  @ApiPropertyOptional({ description: 'Seating capacity for diners', example: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  seatingCapacity?: number;

  @ApiPropertyOptional({ description: 'Dining area or section name', example: 'AC Banquet Hall' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  sectionName?: string;

  @ApiPropertyOptional({ description: 'Whether the table is currently in service' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTableStatusDto {
  @ApiProperty({ description: 'New operational status for the table' })
  @IsBoolean()
  isActive: boolean;
}
