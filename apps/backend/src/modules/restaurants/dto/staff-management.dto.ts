import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsEnum, IsEmail, IsOptional } from 'class-validator';
import { RestaurantUserRole } from '@prisma/client';

export class AddStaffDto {
  @ApiProperty({ example: 'staff@example.com', description: 'Existing user email or phone' })
  @IsNotEmpty()
  @IsString()
  userIdentifier: string; // email or phone

  @ApiProperty({ enum: RestaurantUserRole, example: RestaurantUserRole.KITCHEN_STAFF })
  @IsNotEmpty()
  @IsEnum(RestaurantUserRole)
  role: RestaurantUserRole;
}

export class UpdateStaffRoleDto {
  @ApiProperty({ enum: RestaurantUserRole, example: RestaurantUserRole.MANAGER })
  @IsNotEmpty()
  @IsEnum(RestaurantUserRole)
  role: RestaurantUserRole;
}

