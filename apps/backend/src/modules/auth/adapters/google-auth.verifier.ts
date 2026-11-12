import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IGoogleAuthVerifier,
  GoogleTokenPayload,
} from '../interfaces/google-auth-verifier.interface';

@Injectable()
export class GoogleAuthVerifier implements IGoogleAuthVerifier {
  private readonly logger = new Logger(GoogleAuthVerifier.name);
  private readonly expectedClientId: string;

  constructor(private readonly configService: ConfigService) {
    this.expectedClientId = this.configService.get<string>('google.clientId', '');
  }

  async verifyIdToken(idToken: string): Promise<GoogleTokenPayload> {
    if (!idToken) {
      throw new UnauthorizedException('Missing Google ID token');
    }

    const isProd =
      this.configService.get<string>('nodeEnv') === 'production' ||
      process.env.NODE_ENV === 'production';

    // Disallow mock tokens unconditionally in production
    if (idToken.startsWith('mock_google_token_')) {
      if (isProd) {
        this.logger.error('CRITICAL: Attempted to authenticate with mock Google token in production mode');
        throw new UnauthorizedException('Mock Google authentication tokens are disallowed in production mode');
      }

      const email = idToken.replace('mock_google_token_', '') + '@gmail.com';
      this.logger.log(`[GOOGLE AUTH (DEV/TEST)] Verified mock token for ${email}`);
      return {
        email,
        emailVerified: true,
        name: 'Google User',
        givenName: 'Google',
        familyName: 'User',
        sub: `google_sub_${email}`,
      };
    }

    if (isProd && !this.expectedClientId) {
      this.logger.error('Google OAuth client ID is not configured in production environment');
      throw new UnauthorizedException('Google OAuth authentication is not configured on the platform');
    }

    try {
      const response = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      );

      if (!response.ok) {
        throw new UnauthorizedException('Invalid or expired Google ID token');
      }

      const payload = await response.json();

      // Audience verification: token must be issued for this app's client ID
      if (this.expectedClientId) {
        if (payload.aud !== this.expectedClientId) {
          this.logger.warn(`Google token audience mismatch: expected ${this.expectedClientId}, got ${payload.aud}`);
          throw new UnauthorizedException('Google ID token audience mismatch');
        }
      } else if (isProd) {
        throw new UnauthorizedException('Google OAuth client ID verification failed');
      }

      // Expiry verification
      if (payload.exp && Number(payload.exp) * 1000 < Date.now()) {
        throw new UnauthorizedException('Google ID token has expired');
      }

      // Issuer verification
      if (
        payload.iss !== 'accounts.google.com' &&
        payload.iss !== 'https://accounts.google.com'
      ) {
        throw new UnauthorizedException('Invalid Google ID token issuer');
      }

      // Email verified check
      const emailVerified = payload.email_verified === 'true' || payload.email_verified === true;
      if (!emailVerified) {
        throw new UnauthorizedException('Google account email is not verified');
      }

      return {
        email: payload.email,
        emailVerified,
        name: payload.name,
        givenName: payload.given_name,
        familyName: payload.family_name,
        picture: payload.picture,
        sub: payload.sub,
      };
    } catch (error: any) {
      if (error instanceof UnauthorizedException) throw error;
      this.logger.error(`Google token verification error: ${error.message}`);
      throw new UnauthorizedException('Failed to verify Google identity token');
    }
  }
}

