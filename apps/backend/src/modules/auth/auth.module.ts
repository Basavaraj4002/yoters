import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { TenantGuard } from './guards/tenant.guard';
import { SMS_PROVIDER_TOKEN } from './interfaces/sms-provider.interface';
import { EMAIL_PROVIDER_TOKEN } from './interfaces/email-provider.interface';
import { GOOGLE_AUTH_VERIFIER_TOKEN } from './interfaces/google-auth-verifier.interface';
import { MockSmsProvider } from './adapters/mock-sms.provider';
import { MockEmailProvider } from './adapters/mock-email.provider';
import { ResendEmailProvider } from './adapters/resend-email.provider';
import { GoogleAuthVerifier } from './adapters/google-auth.verifier';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('jwt.secret', 'yoters_dev_jwt_secret_must_be_overridden_in_prod'),
        signOptions: {
          expiresIn: config.get<string>('jwt.expiresIn', '15m'),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
    TenantGuard,
    {
      provide: SMS_PROVIDER_TOKEN,
      useClass: MockSmsProvider,
    },
    {
      provide: EMAIL_PROVIDER_TOKEN,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider = config.get<string>('email.provider', 'mock');
        const isProd =
          config.get<string>('environment') === 'production' ||
          process.env.NODE_ENV === 'production';

        if (provider === 'resend' || (isProd && provider !== 'mock')) {
          return new ResendEmailProvider(config);
        }
        return new MockEmailProvider(config);
      },
    },
    {
      provide: GOOGLE_AUTH_VERIFIER_TOKEN,
      useClass: GoogleAuthVerifier,
    },
  ],
  exports: [AuthService, JwtAuthGuard, RolesGuard, TenantGuard, PassportModule, JwtModule],
})
export class AuthModule {}

