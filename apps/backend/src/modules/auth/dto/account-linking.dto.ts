import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Matches, Length, IsNumberString } from 'class-validator';

export class LinkEmailRequestDto {
  @ApiProperty({ example: 'new.email@example.com' })
  @IsNotEmpty()
  @IsEmail()
  email: string;
}

export class VerifyLinkEmailDto {
  @ApiProperty({ example: 'new.email@example.com' })
  @IsNotEmpty()
  @IsEmail()
  email: string;

  @ApiProperty({ example: '123456' })
  @IsNotEmpty()
  @IsString()
  @Length(6, 6)
  token: string;
}

export class LinkPhoneRequestDto {
  @ApiProperty({ example: '+919876543210' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^\+91[6-9]\d{9}$/)
  phone: string;
}

export class VerifyLinkPhoneDto {
  @ApiProperty({ example: '+919876543210' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^\+91[6-9]\d{9}$/)
  phone: string;

  @ApiProperty({ example: '123456' })
  @IsNotEmpty()
  @IsString()
  @Length(6, 6)
  @IsNumberString()
  otp: string;
}

