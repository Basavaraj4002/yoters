import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GoogleAuthDto {
  @ApiProperty({ description: 'Google ID Token (JWT) obtained from Google Identity Services' })
  @IsString()
  @IsNotEmpty()
  idToken: string;
}

