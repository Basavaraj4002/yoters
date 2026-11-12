import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IEmailProvider } from '../interfaces/email-provider.interface';

@Injectable()
export class ResendEmailProvider implements IEmailProvider {
  private readonly logger = new Logger(ResendEmailProvider.name);
  private readonly apiKey: string;
  private readonly fromAddress: string;
  private readonly isProd: boolean;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('email.apiKey', '');
    this.fromAddress = this.configService.get<string>(
      'email.from',
      'YOTERS <noreply@yoters.com>',
    );
    this.isProd =
      this.configService.get<string>('environment') === 'production' ||
      process.env.NODE_ENV === 'production';

    if (this.isProd && (!this.apiKey || this.apiKey.startsWith('re_placeholder') || this.apiKey === '')) {
      this.logger.error('CRITICAL: Resend API key is missing or unconfigured in production environment');
    }
  }

  private maskEmail(email: string): string {
    if (!email || !email.includes('@')) return '***@***.com';
    const [name, domain] = email.split('@');
    const maskedName = name.length <= 2 ? `${name[0]}*` : `${name.slice(0, 2)}***`;
    return `${maskedName}@${domain}`;
  }

  private async dispatch(
    email: string,
    subject: string,
    html: string,
    text: string,
  ): Promise<boolean> {
    if (this.isProd && (!this.apiKey || this.apiKey.startsWith('re_placeholder') || this.apiKey === '')) {
      this.logger.error(
        `Email dispatch failed: Resend API credentials not configured in production mode for ${this.maskEmail(email)}`,
      );
      throw new UnauthorizedException('Transactional email provider is not configured in production');
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.fromAddress,
          to: [email],
          subject,
          html,
          text,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.logger.error(
          `Resend API error (${response.status}) when sending to ${this.maskEmail(email)}: ${errText}`,
        );
        return false;
      }

      this.logger.log(`Successfully dispatched email [${subject}] to ${this.maskEmail(email)}`);
      return true;
    } catch (error: any) {
      if (error instanceof UnauthorizedException) throw error;
      this.logger.error(
        `Failed to deliver email to ${this.maskEmail(email)}: ${error.message}`,
      );
      return false;
    }
  }

  async sendVerificationEmail(email: string, token: string): Promise<boolean> {
    const verificationUrl = `https://yoters.com/verify-email?token=${encodeURIComponent(token)}`;
    const subject = 'Verify your YOTERS email address';
    const html = `
      <div style="font-family: sans-serif; padding: 20px;">
        <h2>Welcome to YOTERS</h2>
        <p>Please click the button below to verify your email address:</p>
        <p><a href="${verificationUrl}" style="background-color: #0f172a; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Verify Email</a></p>
        <p>If you did not request this, you can safely ignore this email.</p>
      </div>
    `;
    const text = `Welcome to YOTERS. Verify your email here: ${verificationUrl}`;

    return this.dispatch(email, subject, html, text);
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<boolean> {
    const resetUrl = `https://yoters.com/reset-password?token=${encodeURIComponent(token)}`;
    const subject = 'Reset your YOTERS password';
    const html = `
      <div style="font-family: sans-serif; padding: 20px;">
        <h2>Password Reset Request</h2>
        <p>Click the link below to securely reset your YOTERS account password:</p>
        <p><a href="${resetUrl}" style="background-color: #e11d48; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Reset Password</a></p>
        <p>This link expires in 15 minutes.</p>
      </div>
    `;
    const text = `Reset your YOTERS password here: ${resetUrl}`;

    return this.dispatch(email, subject, html, text);
  }

  async sendTransactionalEmail(email: string, subject: string, body: string): Promise<boolean> {
    const html = `<div style="font-family: sans-serif; padding: 20px;">${body}</div>`;
    return this.dispatch(email, subject, html, body);
  }
}

