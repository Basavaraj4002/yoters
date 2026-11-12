import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IEmailProvider } from '../interfaces/email-provider.interface';

@Injectable()
export class MockEmailProvider implements IEmailProvider {
  private readonly logger = new Logger(MockEmailProvider.name);

  constructor(private readonly configService?: ConfigService) {}

  private assertNonProduction() {
    const isProd =
      process.env.NODE_ENV === 'production' ||
      this.configService?.get<string>('environment') === 'production';

    if (isProd) {
      this.logger.error('CRITICAL: Attempted to invoke MockEmailProvider in production environment');
      throw new UnauthorizedException('Mock email provider is disallowed in production mode');
    }
  }

  async sendVerificationEmail(email: string, token: string): Promise<boolean> {
    this.assertNonProduction();
    this.logger.log(`[DEV/MOCK EMAIL] Verification email dispatched to ${email} (token: ${token})`);
    return true;
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<boolean> {
    this.assertNonProduction();
    this.logger.log(`[DEV/MOCK EMAIL] Password reset email dispatched to ${email} (token: ${token})`);
    return true;
  }

  async sendTransactionalEmail(email: string, subject: string, body: string): Promise<boolean> {
    this.assertNonProduction();
    this.logger.log(`[DEV/MOCK EMAIL] Email to ${email} [${subject}]: ${body}`);
    return true;
  }
}
