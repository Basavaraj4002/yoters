import { GoogleAuthVerifier } from './google-auth.verifier';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';

describe('GoogleAuthVerifier', () => {
  let verifier: GoogleAuthVerifier;
  let configService: any;
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    configService = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === 'google.clientId') return 'app-client-id-1234.apps.googleusercontent.com';
        if (key === 'nodeEnv') return 'test';
        return defaultValue;
      }),
    };
    verifier = new GoogleAuthVerifier(configService as ConfigService);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    jest.restoreAllMocks();
  });

  it('allows mock tokens in non-production environment', async () => {
    process.env.NODE_ENV = 'test';
    const result = await verifier.verifyIdToken('mock_google_token_developer');
    expect(result.email).toBe('developer@gmail.com');
    expect(result.emailVerified).toBe(true);
  });

  it('strictly blocks mock tokens in production mode', async () => {
    process.env.NODE_ENV = 'production';
    configService.get.mockImplementation((key: string) => {
      if (key === 'nodeEnv') return 'production';
      if (key === 'google.clientId') return 'live-client-id';
      return null;
    });
    verifier = new GoogleAuthVerifier(configService as ConfigService);

    await expect(
      verifier.verifyIdToken('mock_google_token_hacker'),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects verification in production if Google client ID is unconfigured', async () => {
    process.env.NODE_ENV = 'production';
    configService.get.mockImplementation((key: string) => {
      if (key === 'nodeEnv') return 'production';
      if (key === 'google.clientId') return '';
      return '';
    });
    verifier = new GoogleAuthVerifier(configService as ConfigService);

    await expect(verifier.verifyIdToken('live_token_attempt')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects token when audience does not match configured clientId', async () => {
    process.env.NODE_ENV = 'production';
    configService.get.mockImplementation((key: string) => {
      if (key === 'nodeEnv') return 'production';
      if (key === 'google.clientId') return 'expected-client-id.apps.googleusercontent.com';
      return '';
    });
    verifier = new GoogleAuthVerifier(configService as ConfigService);

    // Mock fetch response from Google tokeninfo endpoint
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        aud: 'attacker-client-id.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
        email: 'user@example.com',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    } as any);

    await expect(verifier.verifyIdToken('token_from_different_app')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects expired Google token', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        aud: 'app-client-id-1234.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
        email: 'user@example.com',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) - 60, // expired 60 seconds ago
      }),
    } as any);

    await expect(verifier.verifyIdToken('expired_token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects token when Google reports email is not verified', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        aud: 'app-client-id-1234.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
        email: 'unverified@example.com',
        email_verified: false,
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    } as any);

    await expect(verifier.verifyIdToken('unverified_email_token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('accepts valid, verified Google ID token with matching audience', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        aud: 'app-client-id-1234.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
        email: 'authentic@example.com',
        email_verified: true,
        name: 'Authentic User',
        given_name: 'Authentic',
        family_name: 'User',
        sub: 'google_123456789',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    } as any);

    const result = await verifier.verifyIdToken('valid_live_token');
    expect(result.email).toBe('authentic@example.com');
    expect(result.emailVerified).toBe(true);
    expect(result.sub).toBe('google_123456789');
  });
});

