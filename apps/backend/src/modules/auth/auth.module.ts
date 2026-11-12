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
import { MockSmsProvider } from './adapters/mock-sms.provider';
import { MockEmailProvider } from './adapters/mock-email.provider';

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
      useClass: MockEmailProvider,
    },
  ],
  exports: [AuthService, JwtAuthGuard, RolesGuard, TenantGuard, PassportModule, JwtModule],
})
export class AuthModule {}

