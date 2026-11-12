import { Test, TestingModule } from '@nestjs/testing';
import {
  UnauthorizedException,
  ConflictException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { AuthService } from './auth.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SMS_PROVIDER_TOKEN } from './interfaces/sms-provider.interface';
import { EMAIL_PROVIDER_TOKEN } from './interfaces/email-provider.interface';
import { GOOGLE_AUTH_VERIFIER_TOKEN } from './interfaces/google-auth-verifier.interface';
import { UserRole, UserStatus, VerificationType } from '@prisma/client';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: any;
  let smsProvider: any;
  let emailProvider: any;

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      userVerification: {
        count: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      userSession: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };

    smsProvider = {
      sendOtp: jest.fn().mockResolvedValue(true),
      sendTransactionalMessage: jest.fn().mockResolvedValue(true),
    };

    emailProvider = {
      sendVerificationEmail: jest.fn().mockResolvedValue(true),
      sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
      sendTransactionalEmail: jest.fn().mockResolvedValue(true),
    };

    const googleVerifier = {
      verifyIdToken: jest.fn().mockResolvedValue({
        email: 'customer@gmail.com',
        emailVerified: true,
        givenName: 'John',
        familyName: 'Doe',
        picture: 'https://avatar.url',
        sub: 'google_123',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: JwtService,
          useValue: { sign: jest.fn().mockReturnValue('mock.jwt.token') },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def: any) => def),
          },
        },
        {
          provide: AuditService,
          useValue: { logAction: jest.fn().mockResolvedValue(undefined) },
        },
        { provide: SMS_PROVIDER_TOKEN, useValue: smsProvider },
        { provide: EMAIL_PROVIDER_TOKEN, useValue: emailProvider },
        { provide: GOOGLE_AUTH_VERIFIER_TOKEN, useValue: googleVerifier },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('Phone OTP Workflows', () => {
    it('should enforce OTP rate limiting (max 3 in 15 min)', async () => {
      prisma.userVerification.count.mockResolvedValue(3);

      await expect(
        service.sendPhoneOtp({ phone: '+919876543210' }),
      ).rejects.toThrow(HttpException);

      await expect(
        service.sendPhoneOtp({ phone: '+919876543210' }),
      ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    });

    it('should generate and dispatch OTP when within rate limits', async () => {
      prisma.userVerification.count.mockResolvedValue(1);
      prisma.userVerification.create.mockResolvedValue({});

      const res = await service.sendPhoneOtp({ phone: '+919876543210' });
      expect(res.expiresInSeconds).toBe(300);
      expect(smsProvider.sendOtp).toHaveBeenCalledWith(
        '+919876543210',
        expect.any(String),
      );
    });

    it('should reject verification when OTP has expired', async () => {
      prisma.userVerification.findFirst.mockResolvedValue({
        id: 'ver-1',
        target: '+919876543210',
        otpHash: 'hash',
        expiresAt: new Date(Date.now() - 10000), // expired
        attempts: 0,
      });

      await expect(
        service.verifyPhoneOtp({ phone: '+919876543210', otp: '123456' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should reject and increment attempts when OTP is invalid', async () => {
      const validHash = crypto.createHash('sha256').update('654321').digest('hex');
      prisma.userVerification.findFirst.mockResolvedValue({
        id: 'ver-1',
        target: '+919876543210',
        otpHash: validHash,
        expiresAt: new Date(Date.now() + 60000),
        attempts: 0,
      });

      await expect(
        service.verifyPhoneOtp({ phone: '+919876543210', otp: '000000' }), // wrong otp
      ).rejects.toThrow(UnauthorizedException);

      expect(prisma.userVerification.update).toHaveBeenCalledWith({
        where: { id: 'ver-1' },
        data: { attempts: { increment: 1 } },
      });
    });

    it('should lock OTP when attempts exceed 3', async () => {
      prisma.userVerification.findFirst.mockResolvedValue({
        id: 'ver-1',
        target: '+919876543210',
        otpHash: 'hash',
        expiresAt: new Date(Date.now() + 60000),
        attempts: 3,
      });

      await expect(
        service.verifyPhoneOtp({ phone: '+919876543210', otp: '123456' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('Email Registration & Login', () => {
    it('should reject duplicate email registration with ConflictException', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'existing-id' });

      await expect(
        service.registerEmail({
          email: 'duplicate@example.com',
          password: 'Password123!',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject login when password does not match', async () => {
      const hash = await bcrypt.hash('CorrectPassword123!', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        email: 'user@example.com',
        passwordHash: hash,
        status: UserStatus.ACTIVE,
      });

      await expect(
        service.loginEmail({
          email: 'user@example.com',
          password: 'WrongPassword123!',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('Account Linking', () => {
    it('should prevent linking an email already claimed by another user', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'other-user-id' });

      await expect(
        service.requestLinkEmail('my-user-id', { email: 'claimed@example.com' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should prevent linking a phone already claimed by another user', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'other-user-id' });

      await expect(
        service.requestLinkPhone('my-user-id', { phone: '+919876543210' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('Google OAuth Login', () => {
    it('creates a new customer account when logging in with a new Google email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'new-google-user',
        email: 'customer@gmail.com',
        role: UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
        profile: { firstName: 'John', lastName: 'Doe' },
      });
      prisma.userSession.create.mockResolvedValue({});

      const result = await service.loginWithGoogle({ idToken: 'valid_google_token' });

      expect(result.user.email).toEqual('customer@gmail.com');
      expect(result.user.role).toEqual(UserRole.CUSTOMER);
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'customer@gmail.com',
            emailVerified: true,
          }),
        }),
      );
    });

    it('authenticates existing customer with Google email without creating duplicate', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'existing-google-user',
        email: 'customer@gmail.com',
        role: UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
        emailVerified: true,
        profile: { firstName: 'Existing', lastName: 'Customer' },
      });
      prisma.userSession.create.mockResolvedValue({});

      const result = await service.loginWithGoogle({ idToken: 'valid_google_token' });

      expect(result.user.id).toEqual('existing-google-user');
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });
});

