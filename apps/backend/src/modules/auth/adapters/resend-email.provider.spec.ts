import { ConfigService } from '@nestjs/config';
import { ResendEmailProvider } from './resend-email.provider';
import { MockEmailProvider } from './mock-email.provider';
import { UnauthorizedException } from '@nestjs/common';

describe('ResendEmailProvider & Email Security', () => {
  let originalFetch: any;

  beforeAll(() => {
    originalFetch = global.fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  describe('ResendEmailProvider in Production Mode', () => {
    it('fails closed when API key is missing in production mode', async () => {
      const config = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'environment') return 'production';
          if (key === 'email.apiKey') return '';
          if (key === 'email.from') return 'YOTERS <noreply@yoters.com>';
          return def;
        }),
      } as unknown as ConfigService;

      const provider = new ResendEmailProvider(config);

      await expect(
        provider.sendVerificationEmail('customer@gmail.com', 'secret-token-123'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('fails closed when API key is a placeholder in production mode', async () => {
      const config = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'environment') return 'production';
          if (key === 'email.apiKey') return 're_placeholderKey12345';
          if (key === 'email.from') return 'YOTERS <noreply@yoters.com>';
          return def;
        }),
      } as unknown as ConfigService;

      const provider = new ResendEmailProvider(config);

      await expect(
        provider.sendPasswordResetEmail('customer@gmail.com', 'reset-token-456'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('dispatches email to Resend REST API when configured in non-production or production with valid key', async () => {
      const config = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'environment') return 'development';
          if (key === 'email.apiKey') return 're_live_test_api_key_valid';
          if (key === 'email.from') return 'YOTERS <noreply@yoters.com>';
          return def;
        }),
      } as unknown as ConfigService;

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'email_resend_mock_id' }),
      });

      const provider = new ResendEmailProvider(config);
      const result = await provider.sendVerificationEmail('testuser@example.com', 'verify-token-789');

      expect(result).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.resend.com/emails',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer re_live_test_api_key_valid',
            'Content-Type': 'application/json',
          }),
          body: expect.stringContaining('verify-token-789'),
        }),
      );
    });

    it('safely handles 4xx/5xx Resend provider errors without leaking tokens or throwing unhandled errors', async () => {
      const config = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'environment') return 'development';
          if (key === 'email.apiKey') return 're_invalid_key';
          return def;
        }),
      } as unknown as ConfigService;

      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 403,
        text: async () => 'Domain not verified in Resend',
      });

      const provider = new ResendEmailProvider(config);
      const result = await provider.sendTransactionalEmail(
        'customer@gmail.com',
        'Order Received',
        'Your order has been received',
      );

      expect(result).toBe(false);
    });
  });

  describe('MockEmailProvider Production Safeguards', () => {
    it('strictly rejects invocation in production environment', async () => {
      const config = {
        get: jest.fn((key: string) => {
          if (key === 'environment') return 'production';
          return null;
        }),
      } as unknown as ConfigService;

      const mockProvider = new MockEmailProvider(config);

      await expect(
        mockProvider.sendVerificationEmail('victim@gmail.com', 'token-123'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('allows mock email dispatch in development environment', async () => {
      const config = {
        get: jest.fn((key: string) => {
          if (key === 'environment') return 'development';
          return null;
        }),
      } as unknown as ConfigService;

      const mockProvider = new MockEmailProvider(config);
      const result = await mockProvider.sendVerificationEmail('dev@gmail.com', 'token-456');

      expect(result).toBe(true);
    });
  });
});

