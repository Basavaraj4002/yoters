import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({ example: 'd8f7e2a1...' })
  @IsNotEmpty()
  @IsString()
  refreshToken: string;
}

