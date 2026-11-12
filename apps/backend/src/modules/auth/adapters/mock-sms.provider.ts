import { Injectable, Logger } from '@nestjs/common';
import { ISmsProvider } from '../interfaces/sms-provider.interface';

@Injectable()
export class MockSmsProvider implements ISmsProvider {
  private readonly logger = new Logger(MockSmsProvider.name);

  async sendOtp(phone: string, otp: string): Promise<boolean> {
    this.logger.log(`[DEV/MOCK SMS] Sending OTP to ${phone}: ${otp}`);
    return true;
  }

  async sendTransactionalMessage(phone: string, message: string): Promise<boolean> {
    this.logger.log(`[DEV/MOCK SMS] Sending message to ${phone}: ${message}`);
    return true;
  }
}

