import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, Length, IsNumberString } from 'class-validator';

export class SendPhoneOtpDto {
  @ApiProperty({ example: '+919876543210', description: 'Customer phone number in E.164 +91 format' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^\+91[6-9]\d{9}$/, {
    message: 'Phone number must be a valid 10-digit Indian mobile number prefixed with +91 (e.g. +919876543210)',
  })
  phone: string;
}

export class VerifyPhoneOtpDto {
  @ApiProperty({ example: '+919876543210', description: 'Customer phone number' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^\+91[6-9]\d{9}$/, {
    message: 'Phone number must be a valid 10-digit Indian mobile number prefixed with +91',
  })
  phone: string;

  @ApiProperty({ example: '123456', description: '6-digit OTP' })
  @IsNotEmpty()
  @IsString()
  @Length(6, 6)
  @IsNumberString()
  otp: string;
}

