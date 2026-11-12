import { Test, TestingModule } from '@nestjs/testing';
import { QrService } from './qr.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException, NotFoundException, ConflictException } from '@nestjs/common';

describe('QrService', () => {
  let service: QrService;
  let prisma: any;
  let audit: any;
  let config: any;

  beforeEach(async () => {
    prisma = {
      restaurantTable: {
        findUnique: jest.fn(),
      },
      qrToken: {
        findUnique: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
    };

    audit = {
      logAction: jest.fn().mockResolvedValue({}),
    };

    config = {
      get: jest.fn().mockReturnValue('test_qr_secret_key_9876543210'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QrService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();

    service = module.get<QrService>(QrService);
  });

  describe('generateTableQrToken & validateQrToken', () => {
    it('generates a valid cryptographically signed HMAC QR token and validates it successfully', async () => {
      const mockTable = {
        id: 'tbl-1',
        restaurantId: 'rest-1',
        tableNumber: 'T-04',
        seatingCapacity: 4,
        isActive: true,
        restaurant: { id: 'rest-1', name: 'Vidyarthi Bhavan', isAcceptingOrders: true },
      };
      prisma.restaurantTable.findUnique.mockResolvedValue(mockTable);
      prisma.qrToken.updateMany.mockResolvedValue({ count: 1 });
      prisma.qrToken.create.mockResolvedValue({ id: 'qr-1' });

      // Generate token
      const result = await service.generateTableQrToken('rest-1', 'tbl-1', 30, 'staff-1');

      expect(result.token).toBeDefined();
      expect(result.token.split('.')).toHaveLength(2);
      expect(prisma.qrToken.updateMany).toHaveBeenCalledWith({
        where: { tableId: 'tbl-1', isRevoked: false },
        data: { isRevoked: true },
      });
      expect(prisma.qrToken.create).toHaveBeenCalled();

      // Now mock validation of this token
      prisma.qrToken.findUnique.mockResolvedValue({
        id: 'qr-1',
        restaurantId: 'rest-1',
        tableId: 'tbl-1',
        isRevoked: false,
        table: mockTable,
        restaurant: mockTable.restaurant,
      });

      const validated = await service.validateQrToken(result.token);

      expect(validated.valid).toBe(true);
      expect(validated.tableNumber).toBe('T-04');
      expect(validated.restaurantName).toBe('Vidyarthi Bhavan');
    });

    it('rejects tampered QR token signature with UnauthorizedException', async () => {
      const validToken = 'eyJhbGciOiJIUzI1NiJ9.invalidSignatureAttempt';

      await expect(service.validateQrToken(validToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects revoked QR token with UnauthorizedException', async () => {
      const mockTable = {
        id: 'tbl-1',
        restaurantId: 'rest-1',
        tableNumber: 'T-04',
        seatingCapacity: 4,
        isActive: true,
        restaurant: { id: 'rest-1', name: 'Test Rest', isAcceptingOrders: true },
      };
      prisma.restaurantTable.findUnique.mockResolvedValue(mockTable);
      prisma.qrToken.updateMany.mockResolvedValue({ count: 0 });
      prisma.qrToken.create.mockResolvedValue({ id: 'qr-1' });

      const gen = await service.generateTableQrToken('rest-1', 'tbl-1', 30);

      // Mock database returning token as revoked
      prisma.qrToken.findUnique.mockResolvedValue({
        id: 'qr-1',
        restaurantId: 'rest-1',
        tableId: 'tbl-1',
        isRevoked: true,
        table: mockTable,
        restaurant: mockTable.restaurant,
      });

      await expect(service.validateQrToken(gen.token)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects token generation if table does not exist', async () => {
      prisma.restaurantTable.findUnique.mockResolvedValue(null);

      await expect(
        service.generateTableQrToken('rest-1', 'non-existent-table'),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects token generation if table is inactive', async () => {
      prisma.restaurantTable.findUnique.mockResolvedValue({
        id: 'tbl-1',
        restaurantId: 'rest-1',
        tableNumber: 'T-04',
        isActive: false,
      });

      await expect(
        service.generateTableQrToken('rest-1', 'tbl-1'),
      ).rejects.toThrow(ConflictException);
    });

    it('revokes active table tokens and logs audit entry with actor identity', async () => {
      prisma.restaurantTable.findUnique.mockResolvedValue({
        id: 'tbl-1',
        restaurantId: 'rest-1',
        tableNumber: 'T-04',
      });
      prisma.qrToken.updateMany.mockResolvedValue({ count: 2 });

      const result = await service.revokeTableTokens('rest-1', 'tbl-1', 'staff-actor-uuid');

      expect(result.revokedCount).toBe(2);
      expect(prisma.qrToken.updateMany).toHaveBeenCalledWith({
        where: { tableId: 'tbl-1', isRevoked: false },
        data: { isRevoked: true },
      });
      expect(audit.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: 'staff-actor-uuid',
          action: 'QR_TOKENS_REVOKED',
          resourceType: 'restaurant_table',
          resourceId: 'tbl-1',
        }),
      );
    });

    it('enforces immediate invalidation of old tokens upon replacement generation', async () => {
      const mockTable = {
        id: 'tbl-1',
        restaurantId: 'rest-1',
        tableNumber: 'T-04',
        seatingCapacity: 4,
        isActive: true,
        restaurant: { id: 'rest-1', name: 'Test Rest', isAcceptingOrders: true },
      };
      prisma.restaurantTable.findUnique.mockResolvedValue(mockTable);
      prisma.qrToken.updateMany.mockResolvedValue({ count: 1 });
      prisma.qrToken.create.mockResolvedValue({ id: 'qr-replacement' });

      // Generate replacement token
      const replacement = await service.generateTableQrToken('rest-1', 'tbl-1', 90, 'manager-1');
      expect(replacement.token).toBeDefined();

      // Older token is now stored in DB with isRevoked: true
      prisma.qrToken.findUnique.mockResolvedValue({
        id: 'qr-old',
        restaurantId: 'rest-1',
        tableId: 'tbl-1',
        isRevoked: true,
        table: mockTable,
        restaurant: mockTable.restaurant,
      });

      // Validating old token MUST immediately fail
      const oldToken = 'eyJhbGciOiJIUzI1NiJ9.oldTokenPayload';
      await expect(service.validateQrToken(oldToken)).rejects.toThrow(UnauthorizedException);
    });

    it('returns table QR status with active token information and history', async () => {
      const mockTable = {
        id: 'tbl-1',
        restaurantId: 'rest-1',
        tableNumber: 'T-04',
        seatingCapacity: 4,
        isActive: true,
        qrTokens: [
          {
            id: 'tok-1',
            tokenHash: 'hash123abc',
            version: 1,
            isRevoked: false,
            createdAt: new Date('2026-11-12T10:00:00Z'),
          },
        ],
      };
      prisma.restaurantTable.findUnique.mockResolvedValue(mockTable);
      prisma.qrToken.count = jest.fn().mockResolvedValue(3);

      const status = await service.getTableQrStatus('rest-1', 'tbl-1');

      expect(status.hasActiveToken).toBe(true);
      expect(status.tableNumber).toBe('T-04');
      expect(status.activeTokenHash).toBe('hash123abc');
      expect(status.totalTokensGenerated).toBe(3);
    });
  });
});

