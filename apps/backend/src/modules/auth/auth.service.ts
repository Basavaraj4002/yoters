import {
  Injectable,
  Inject,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  HttpStatus,
  HttpException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ISmsProvider, SMS_PROVIDER_TOKEN } from './interfaces/sms-provider.interface';
import { IEmailProvider, EMAIL_PROVIDER_TOKEN } from './interfaces/email-provider.interface';
import { IGoogleAuthVerifier, GOOGLE_AUTH_VERIFIER_TOKEN } from './interfaces/google-auth-verifier.interface';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { SendPhoneOtpDto, VerifyPhoneOtpDto } from './dto/phone-otp.dto';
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
import { UserRole, UserStatus, VerificationType } from '@prisma/client';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    @Inject(SMS_PROVIDER_TOKEN) private readonly smsProvider: ISmsProvider,
    @Inject(EMAIL_PROVIDER_TOKEN) private readonly emailProvider: IEmailProvider,
    @Inject(GOOGLE_AUTH_VERIFIER_TOKEN) private readonly googleVerifier: IGoogleAuthVerifier,
  ) {}

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  // ----------------------------------------------------
  // PHONE OTP WORKFLOWS
  // ----------------------------------------------------

  async sendPhoneOtp(dto: SendPhoneOtpDto, ipAddress?: string): Promise<{ expiresInSeconds: number }> {
    const { phone } = dto;
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);

    // Rate limiting: Max 3 requests per phone within 15 minutes
    const recentRequests = await this.prisma.userVerification.count({
      where: {
        target: phone,
        type: VerificationType.PHONE_OTP,
        createdAt: { gte: fifteenMinutesAgo },
      },
    });

    if (recentRequests >= 3) {
      throw new HttpException(
        'Too many OTP requests. For security, please wait 15 minutes before requesting again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Generate cryptographically secure 6-digit OTP
    const rawOtp = crypto.randomInt(100000, 999999).toString();
    const otpHash = this.hashToken(rawOtp);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes TTL

    await this.prisma.userVerification.create({
      data: {
        target: phone,
        type: VerificationType.PHONE_OTP,
        otpHash,
        expiresAt,
      },
    });

    await this.smsProvider.sendOtp(phone, rawOtp);
    return { expiresInSeconds: 300 };
  }

  async verifyPhoneOtp(
    dto: VerifyPhoneOtpDto,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<{ accessToken: string; refreshToken: string; user: any; tokens?: any }> {
    const { phone } = dto;
    const otp = dto.otp || dto.code;
    if (!otp) {
      throw new UnauthorizedException('OTP code is required.');
    }
    const candidateHash = this.hashToken(otp);

    const verification = await this.prisma.userVerification.findFirst({
      where: {
        target: phone,
        type: VerificationType.PHONE_OTP,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verification) {
      throw new UnauthorizedException('No active OTP found. Please request a new OTP.');
    }

    if (verification.expiresAt < new Date()) {
      throw new UnauthorizedException('OTP has expired. Please request a new OTP.');
    }

    if (verification.attempts >= 3) {
      throw new UnauthorizedException('Too many invalid attempts. This OTP is locked; please request a new one.');
    }

    if (verification.otpHash !== candidateHash) {
      await this.prisma.userVerification.update({
        where: { id: verification.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid OTP entered.');
    }

    // Consume OTP
    await this.prisma.userVerification.update({
      where: { id: verification.id },
      data: { consumedAt: new Date() },
    });

    // Find or create customer
    let user = await this.prisma.user.findUnique({
      where: { phone },
      include: { profile: true },
    });

    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      user = await this.prisma.user.create({
        data: {
          phone,
          phoneVerified: true,
          role: UserRole.CUSTOMER,
          status: UserStatus.ACTIVE,
          profile: {
            create: {},
          },
          cart: {
            create: {},
          },
        },
        include: { profile: true },
      });
    } else {
      if (user.status !== UserStatus.ACTIVE) {
        throw new ForbiddenException('Your account has been suspended. Please contact support.');
      }
      if (!user.phoneVerified) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { phoneVerified: true },
        });
      }
    }

    const tokens = await this.generateUserSession(user.id, user.role, userAgent, ipAddress);

    await this.auditService.logAction({
      actorId: user.id,
      actorRole: user.role,
      action: isNewUser ? 'USER_REGISTER_PHONE' : 'USER_LOGIN_PHONE',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress,
    });

    return {
      ...tokens,
      tokens: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        role: user.role,
        profile: user.profile,
        firstName: user.profile?.firstName,
        lastName: user.profile?.lastName,
      },
    };
  }

  async createGuestSession(
    rawName: string,
    rawPhone: string,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<{ accessToken: string; refreshToken: string; user: any }> {
    const cleanDigits = (rawPhone || '').replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      throw new BadRequestException('Please enter a valid 10-digit phone number.');
    }
    const phone = cleanDigits.length === 10 ? `+91${cleanDigits}` : `+${cleanDigits}`;
    const nameParts = (rawName || 'Guest Diner').trim().split(/\s+/);
    const firstName = nameParts[0] || 'Guest';
    const lastName = nameParts.slice(1).join(' ') || null;

    let user = await this.prisma.user.findUnique({
      where: { phone },
      include: { profile: true },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          phone,
          phoneVerified: true,
          role: UserRole.CUSTOMER,
          status: UserStatus.ACTIVE,
          profile: {
            create: {
              firstName,
              ...(lastName ? { lastName } : {}),
            },
          },
          cart: {
            create: {},
          },
        },
        include: { profile: true },
      });
    } else if (!user.profile?.firstName && firstName) {
      await this.prisma.userProfile.upsert({
        where: { userId: user.id },
        update: { firstName, ...(lastName ? { lastName } : {}) },
        create: { userId: user.id, firstName, ...(lastName ? { lastName } : {}) },
      });
      user = await this.prisma.user.findUnique({
        where: { id: user.id },
        include: { profile: true },
      }) as typeof user;
    }

    const tokens = await this.generateUserSession(user.id, user.role, userAgent, ipAddress);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        role: user.role,
        profile: user.profile,
        firstName: user.profile?.firstName || firstName,
        lastName: user.profile?.lastName || lastName,
      },
    };
  }

  // ----------------------------------------------------
  // EMAIL / PASSWORD WORKFLOWS
  // ----------------------------------------------------

  async registerEmail(dto: RegisterEmailDto, ipAddress?: string): Promise<any> {
    const { email, password, firstName, lastName } = dto;
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email address already exists.');
    }

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        emailVerified: false,
        role: UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
        profile: {
          create: {
            firstName,
            lastName,
          },
        },
        cart: {
          create: {},
        },
      },
      include: { profile: true },
    });

    // Send verification email
    const verificationToken = crypto.randomInt(100000, 999999).toString();
    const tokenHash = this.hashToken(verificationToken);

    await this.prisma.userVerification.create({
      data: {
        target: normalizedEmail,
        type: VerificationType.EMAIL_VERIFICATION,
        otpHash: tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      },
    });

    await this.emailProvider.sendVerificationEmail(normalizedEmail, verificationToken);

    await this.auditService.logAction({
      actorId: user.id,
      actorRole: user.role,
      action: 'USER_REGISTER_EMAIL',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress,
    });

    const tokens = await this.generateUserSession(user.id, user.role, undefined, ipAddress);

    return {
      message: 'Registration successful. Please verify your email with the verification token.',
      userId: user.id,
      ...tokens,
      tokens: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        role: user.role,
        profile: user.profile,
        firstName: user.profile?.firstName,
        lastName: user.profile?.lastName,
      },
    };
  }

  async loginEmail(
    dto: LoginEmailDto,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<{ accessToken: string; refreshToken: string; user: any; tokens?: any }> {
    const { email, password } = dto;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { profile: true },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Your account has been suspended. Please contact support.');
    }

    const tokens = await this.generateUserSession(user.id, user.role, userAgent, ipAddress);

    await this.auditService.logAction({
      actorId: user.id,
      actorRole: user.role,
      action: 'USER_LOGIN_EMAIL',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress,
    });

    return {
      ...tokens,
      tokens: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        role: user.role,
        profile: user.profile,
        firstName: user.profile?.firstName,
        lastName: user.profile?.lastName,
      },
    };
  }

  async loginWithGoogle(
    dto: GoogleAuthDto,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<{ accessToken: string; refreshToken: string; user: any; tokens?: any }> {
    const payload = await this.googleVerifier.verifyIdToken(dto.idToken);
    const { email, givenName, familyName, picture } = payload;
    const normalizedEmail = email.toLowerCase().trim();

    let user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { profile: true },
    });

    if (user) {
      if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DELETED) {
        throw new ForbiddenException('Account has been suspended or deactivated. Contact support.');
      }

      if (!user.emailVerified) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: { emailVerified: true },
          include: { profile: true },
        });
      }
    } else {
      user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          emailVerified: true,
          role: UserRole.CUSTOMER,
          status: UserStatus.ACTIVE,
          profile: {
            create: {
              firstName: givenName || 'Google',
              lastName: familyName || 'User',
              avatarUrl: picture,
            },
          },
        },
        include: { profile: true },
      });
    }

    const tokens = await this.generateUserSession(user.id, user.role, userAgent, ipAddress);

    await this.auditService.logAction({
      actorId: user.id,
      action: 'CUSTOMER_GOOGLE_LOGIN',
      resourceType: 'user',
      resourceId: user.id,
      payload: { email: normalizedEmail },
      ipAddress,
    });

    return {
      ...tokens,
      tokens: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        role: user.role,
        profile: user.profile,
        firstName: user.profile?.firstName,
        lastName: user.profile?.lastName,
      },
    };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ message: string }> {
    const { email, token } = dto;
    const normalizedEmail = email.toLowerCase().trim();
    const candidateHash = this.hashToken(token);

    const verification = await this.prisma.userVerification.findFirst({
      where: {
        target: normalizedEmail,
        type: VerificationType.EMAIL_VERIFICATION,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verification || verification.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired verification token.');
    }

    if (verification.otpHash !== candidateHash) {
      throw new BadRequestException('Invalid verification token.');
    }

    await this.prisma.userVerification.update({
      where: { id: verification.id },
      data: { consumedAt: new Date() },
    });

    await this.prisma.user.updateMany({
      where: { email: normalizedEmail },
      data: { emailVerified: true },
    });

    return { message: 'Email address verified successfully.' };
  }

  async requestPasswordReset(dto: ResetPasswordRequestDto): Promise<{ message: string }> {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (user) {
      const resetToken = crypto.randomInt(100000, 999999).toString();
      const tokenHash = this.hashToken(resetToken);

      await this.prisma.userVerification.create({
        data: {
          target: normalizedEmail,
          type: VerificationType.PASSWORD_RESET,
          otpHash: tokenHash,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 mins
        },
      });

      await this.emailProvider.sendPasswordResetEmail(normalizedEmail, resetToken);
    }

    // Always return generic message to prevent email enumeration attacks
    return { message: 'If an account exists with this email, password reset instructions have been dispatched.' };
  }

  async confirmPasswordReset(dto: ResetPasswordConfirmDto, ipAddress?: string): Promise<{ message: string }> {
    const { email, token, newPassword } = dto;
    const normalizedEmail = email.toLowerCase().trim();
    const candidateHash = this.hashToken(token);

    const verification = await this.prisma.userVerification.findFirst({
      where: {
        target: normalizedEmail,
        type: VerificationType.PASSWORD_RESET,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verification || verification.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired reset token.');
    }

    if (verification.otpHash !== candidateHash) {
      throw new BadRequestException('Invalid reset token.');
    }

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      throw new BadRequestException('User not found.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await this.prisma.userVerification.update({
      where: { id: verification.id },
      data: { consumedAt: new Date() },
    });

    // Revoke all existing sessions for security
    await this.prisma.userSession.updateMany({
      where: { userId: user.id },
      data: { isRevoked: true },
    });

    await this.auditService.logAction({
      actorId: user.id,
      actorRole: user.role,
      action: 'USER_PASSWORD_RESET',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress,
    });

    return { message: 'Password reset successful. All prior sessions have been revoked.' };
  }

  // ----------------------------------------------------
  // ACCOUNT LINKING WORKFLOWS
  // ----------------------------------------------------

  async requestLinkEmail(userId: string, dto: LinkEmailRequestDto): Promise<{ message: string }> {
    const normalizedEmail = dto.email.toLowerCase().trim();

    // Check if email already claimed by another user
    const existing = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing && existing.id !== userId) {
      throw new ConflictException('This email address is already linked to another account.');
    }

    const token = crypto.randomInt(100000, 999999).toString();
    const tokenHash = this.hashToken(token);

    await this.prisma.userVerification.create({
      data: {
        target: `${userId}:${normalizedEmail}`,
        type: VerificationType.EMAIL_VERIFICATION,
        otpHash: tokenHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await this.emailProvider.sendVerificationEmail(normalizedEmail, token);
    return { message: 'Verification code sent to the requested email address.' };
  }

  async verifyLinkEmail(userId: string, dto: VerifyLinkEmailDto, ipAddress?: string): Promise<{ message: string }> {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const candidateHash = this.hashToken(dto.token);

    const verification = await this.prisma.userVerification.findFirst({
      where: {
        target: `${userId}:${normalizedEmail}`,
        type: VerificationType.EMAIL_VERIFICATION,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verification || verification.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired linking verification code.');
    }

    if (verification.otpHash !== candidateHash) {
      throw new BadRequestException('Invalid verification code.');
    }

    // Double check email availability inside transaction
    const existing = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing && existing.id !== userId) {
      throw new ConflictException('This email address is already claimed by another account.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        email: normalizedEmail,
        emailVerified: true,
      },
    });

    await this.prisma.userVerification.update({
      where: { id: verification.id },
      data: { consumedAt: new Date() },
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'USER_LINK_EMAIL',
      resourceType: 'user',
      resourceId: userId,
      payload: { linkedEmail: normalizedEmail },
      ipAddress,
    });

    return { message: 'Email address successfully verified and linked to your account.' };
  }

  async requestLinkPhone(userId: string, dto: LinkPhoneRequestDto): Promise<{ message: string }> {
    const { phone } = dto;

    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing && existing.id !== userId) {
      throw new ConflictException('This phone number is already linked to another account.');
    }

    const rawOtp = crypto.randomInt(100000, 999999).toString();
    const otpHash = this.hashToken(rawOtp);

    await this.prisma.userVerification.create({
      data: {
        target: `${userId}:${phone}`,
        type: VerificationType.PHONE_OTP,
        otpHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });

    await this.smsProvider.sendOtp(phone, rawOtp);
    return { message: 'Verification OTP sent to the requested phone number.' };
  }

  async verifyLinkPhone(userId: string, dto: VerifyLinkPhoneDto, ipAddress?: string): Promise<{ message: string }> {
    const { phone } = dto;
    const otp = dto.otp;
    if (!otp) {
      throw new UnauthorizedException('OTP code is required.');
    }
    const candidateHash = this.hashToken(otp);

    const verification = await this.prisma.userVerification.findFirst({
      where: {
        target: `${userId}:${phone}`,
        type: VerificationType.PHONE_OTP,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verification || verification.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired linking verification OTP.');
    }

    if (verification.otpHash !== candidateHash) {
      throw new BadRequestException('Invalid OTP.');
    }

    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing && existing.id !== userId) {
      throw new ConflictException('This phone number is already linked to another account.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        phone,
        phoneVerified: true,
      },
    });

    await this.prisma.userVerification.update({
      where: { id: verification.id },
      data: { consumedAt: new Date() },
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'USER_LINK_PHONE',
      resourceType: 'user',
      resourceId: userId,
      payload: { linkedPhone: phone },
      ipAddress,
    });

    return { message: 'Phone number successfully verified and linked to your account.' };
  }

  // ----------------------------------------------------
  // SESSION & TOKEN MANAGEMENT
  // ----------------------------------------------------

  private async generateUserSession(
    userId: string,
    role: UserRole,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const sessionId = uuidv4();
    const rawRefreshToken = crypto.randomBytes(40).toString('hex');
    const refreshTokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    await this.prisma.userSession.create({
      data: {
        id: sessionId,
        userId,
        refreshTokenHash,
        userAgent,
        ipAddress,
        expiresAt,
      },
    });

    const accessToken = this.jwtService.sign(
      { sub: userId, role, sessionId },
      { expiresIn: this.configService.get<string>('jwt.expiresIn', '15m') },
    );

    return {
      accessToken,
      refreshToken: `${sessionId}.${rawRefreshToken}`,
    };
  }

  async refreshToken(
    rawTokenCompound: string,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const [sessionId, rawSecret] = rawTokenCompound.split('.');
    if (!sessionId || !rawSecret) {
      throw new UnauthorizedException('Malformed refresh token.');
    }

    const session = await this.prisma.userSession.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });

    if (!session || session.isRevoked || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token is invalid or expired.');
    }

    if (session.refreshTokenHash !== this.hashToken(rawSecret)) {
      // Possible token theft: revoke session immediately!
      await this.prisma.userSession.update({
        where: { id: sessionId },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException('Invalid refresh token signature.');
    }

    if (session.user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account suspended.');
    }

    // Revoke old session and rotate
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { isRevoked: true },
    });

    return this.generateUserSession(session.userId, session.user.role, userAgent, ipAddress);
  }

  async logout(sessionId: string, userId: string): Promise<{ message: string }> {
    if (sessionId) {
      await this.prisma.userSession.updateMany({
        where: { id: sessionId, userId },
        data: { isRevoked: true },
      });
    }
    return { message: 'Logged out successfully. Session revoked.' };
  }
}

