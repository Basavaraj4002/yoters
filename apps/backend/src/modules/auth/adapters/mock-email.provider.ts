import { Injectable, Logger } from '@nestjs/common';
import { IEmailProvider } from '../interfaces/email-provider.interface';

@Injectable()
export class MockEmailProvider implements IEmailProvider {
  private readonly logger = new Logger(MockEmailProvider.name);

  async sendVerificationEmail(email: string, token: string): Promise<boolean> {
    this.logger.log(`[DEV/MOCK EMAIL] Verification email to ${email} with token: ${token}`);
    return true;
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<boolean> {
    this.logger.log(`[DEV/MOCK EMAIL] Password reset email to ${email} with token: ${token}`);
    return true;
  }

  async sendTransactionalEmail(email: string, subject: string, body: string): Promise<boolean> {
    this.logger.log(`[DEV/MOCK EMAIL] Email to ${email} [${subject}]: ${body}`);
    return true;
  }
}

