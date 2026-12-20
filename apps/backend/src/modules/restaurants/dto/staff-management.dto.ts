import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsEnum, IsOptional, MinLength } from 'class-validator';
import { RestaurantUserRole } from '@prisma/client';

export class AddStaffDto {
  @ApiProperty({ example: 'manager.indiranagar@yoters.com', description: 'User email or phone' })
  @IsNotEmpty()
  @IsString()
  userIdentifier: string; // email or phone

  @ApiProperty({ enum: RestaurantUserRole, example: RestaurantUserRole.MANAGER })
  @IsNotEmpty()
  @IsEnum(RestaurantUserRole)
  role: RestaurantUserRole;

  @ApiPropertyOptional({ example: 'Arjun', description: 'First name when creating a new outlet manager account' })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Kumar' })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional({ example: '+919845099999' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'Password123', description: 'Password for creating a new outlet manager login' })
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;
}

export class UpdateStaffRoleDto {
  @ApiProperty({ enum: RestaurantUserRole, example: RestaurantUserRole.MANAGER })
  @IsNotEmpty()
  @IsEnum(RestaurantUserRole)
  role: RestaurantUserRole;
}

