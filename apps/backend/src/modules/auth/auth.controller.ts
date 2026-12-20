import {
  Controller,
  Post,
  Body,
  Req,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { SendPhoneOtpDto, VerifyPhoneOtpDto } from './dto/phone-otp.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';
import {
  RegisterEmailDto,
  LoginEmailDto,
  VerifyEmailDto,
  ResetPasswordRequestDto,
  ResetPasswordConfirmDto,
} from './dto/email-auth.dto';
import {
  LinkEmailRequestDto,
  VerifyLinkEmailDto,
  LinkPhoneRequestDto,
  VerifyLinkPhoneDto,
} from './dto/account-linking.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

@ApiTags('Authentication & Identity')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post(['otp/send', 'phone/send-otp', 'customer/phone/send-otp'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send 6-digit OTP to mobile phone (India +91)' })
  @ApiResponse({ status: 200, description: 'OTP dispatched successfully' })
  async sendPhoneOtp(@Body() dto: SendPhoneOtpDto, @Req() req: Request) {
    return this.authService.sendPhoneOtp(dto, req.ip);
  }

  @Public()
  @Post(['otp/verify', 'phone/verify-otp', 'customer/phone/verify-otp'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and issue customer session' })
  @ApiResponse({ status: 200, description: 'Authenticated successfully' })
  async verifyPhoneOtp(@Body() dto: VerifyPhoneOtpDto, @Req() req: Request) {
    return this.authService.verifyPhoneOtp(dto, req.headers['user-agent'], req.ip);
  }

  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate or register customer with Google OAuth ID token' })
  @ApiResponse({ status: 200, description: 'Authenticated successfully with Google' })
  async loginWithGoogle(@Body() dto: GoogleAuthDto, @Req() req: Request) {
    return this.authService.loginWithGoogle(dto, req.headers['user-agent'], req.ip);
  }

  @Public()
  @Post('guest-session')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create or resume a quick customer session for web/QR table ordering using Name + Phone' })
  async createGuestSession(
    @Body() body: { name: string; phone: string },
    @Req() req: Request,
  ) {
    return this.authService.createGuestSession(
      body?.name,
      body?.phone,
      req.headers['user-agent'],
      req.ip,
    );
  }

  @Public()
  @Post(['register-email', 'email/register', 'customer/email/register'])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register with email and password' })
  @ApiResponse({ status: 201, description: 'Account created; verification token sent' })
  async registerEmail(@Body() dto: RegisterEmailDto, @Req() req: Request) {
    return this.authService.registerEmail(dto, req.ip);
  }

  @Public()
  @Post(['login-email', 'email/login', 'customer/email/login'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email and password' })
  @ApiResponse({ status: 200, description: 'Authenticated successfully' })
  async loginEmail(@Body() dto: LoginEmailDto, @Req() req: Request) {
    return this.authService.loginEmail(dto, req.headers['user-agent'], req.ip);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email token' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @Public()
  @Post('password-reset/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset token via email' })
  async requestPasswordReset(@Body() dto: ResetPasswordRequestDto) {
    return this.authService.requestPasswordReset(dto);
  }

  @Public()
  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm password reset with token and new password' })
  async confirmPasswordReset(@Body() dto: ResetPasswordConfirmDto, @Req() req: Request) {
    return this.authService.confirmPasswordReset(dto, req.ip);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue new access token' })
  async refreshToken(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refreshToken(dto.refreshToken, req.headers['user-agent'], req.ip);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post(['logout', 'customer/logout'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke active session and log out' })
  async logout(@CurrentUser('sessionId') sessionId: string, @CurrentUser('id') userId: string) {
    return this.authService.logout(sessionId, userId);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('link-email/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request linking an email address to current account' })
  async requestLinkEmail(@CurrentUser('id') userId: string, @Body() dto: LinkEmailRequestDto) {
    return this.authService.requestLinkEmail(userId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('link-email/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify token and link email address' })
  async verifyLinkEmail(
    @CurrentUser('id') userId: string,
    @Body() dto: VerifyLinkEmailDto,
    @Req() req: Request,
  ) {
    return this.authService.verifyLinkEmail(userId, dto, req.ip);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('link-phone/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request linking a phone number to current account' })
  async requestLinkPhone(@CurrentUser('id') userId: string, @Body() dto: LinkPhoneRequestDto) {
    return this.authService.requestLinkPhone(userId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('link-phone/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and link phone number' })
  async verifyLinkPhone(
    @CurrentUser('id') userId: string,
    @Body() dto: VerifyLinkPhoneDto,
    @Req() req: Request,
  ) {
    return this.authService.verifyLinkPhone(userId, dto, req.ip);
  }
}

