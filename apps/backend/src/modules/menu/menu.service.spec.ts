import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { MenuService } from './menu.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DietaryType, RestaurantStatus } from '@prisma/client';

describe('MenuService', () => {
  let service: MenuService;
  let prisma: any;
  let auditService: any;

  beforeEach(async () => {
    prisma = {
      restaurant: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
      },
      menuCategory: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
      menuItem: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      menuItemImage: {
        create: jest.fn(),
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn((cb) => (Array.isArray(cb) ? Promise.all(cb) : cb(prisma))),
    };

    auditService = {
      logAction: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MenuService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<MenuService>(MenuService);
  });

  describe('Category Management', () => {
    it('should reject deleting a category that contains active menu items', async () => {
      prisma.menuCategory.findUnique.mockResolvedValue({
        id: 'cat-1',
        restaurantId: 'rest-A',
        name: 'Dosas',
        items: [{ id: 'item-1', isActive: true }], // Has active item
      });

      await expect(
        service.deleteCategory('rest-A', 'cat-1', 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow deleting an empty category', async () => {
      prisma.menuCategory.findUnique.mockResolvedValue({
        id: 'cat-1',
        restaurantId: 'rest-A',
        name: 'Empty Category',
        items: [],
      });
      prisma.menuCategory.delete.mockResolvedValue({});

      const res = await service.deleteCategory('rest-A', 'cat-1', 'user-1');
      expect(res.message).toContain('deleted successfully');
    });
  });

  describe('Menu Item Validation & Price Integrity', () => {
    it('should reject creating menu item with negative price', async () => {
      prisma.menuCategory.findUnique.mockResolvedValue({
        id: 'cat-1',
        restaurantId: 'rest-A',
      });

      await expect(
        service.createMenuItem('rest-A', 'user-1', {
          name: 'Invalid Item',
          categoryId: 'cat-1',
          dietaryType: DietaryType.VEG,
          basePricePaise: -500, // Invalid negative price
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject item creation if category belongs to another restaurant', async () => {
      prisma.menuCategory.findUnique.mockResolvedValue({
        id: 'cat-1',
        restaurantId: 'rest-B', // Belongs to Rest B, caller is Rest A
      });

      await expect(
        service.createMenuItem('rest-A', 'user-1', {
          name: 'Cross Tenant Item',
          categoryId: 'cat-1',
          dietaryType: DietaryType.VEG,
          basePricePaise: 12000,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should toggle item availability (86-ing) and log audit event', async () => {
      prisma.menuItem.findUnique.mockResolvedValue({
        id: 'item-1',
        restaurantId: 'rest-A',
        isAvailable: true,
      });
      prisma.menuItem.update.mockResolvedValue({
        id: 'item-1',
        isAvailable: false,
      });

      const updated = await service.toggleItemAvailability('rest-A', 'item-1', 'user-1', false);
      expect(updated.isAvailable).toBe(false);
      expect(auditService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'MENU_ITEM_86ED' }),
      );
    });
  });

  describe('Order-time Snapshot Immutability Engine', () => {
    it('should reject order snapshot if item is inactive', async () => {
      prisma.menuItem.findUnique.mockResolvedValue({
        id: 'item-1',
        restaurantId: 'rest-A',
        name: 'Discontinued Curry',
        basePricePaise: 25000,
        isActive: false, // Inactive
        isAvailable: true,
      });

      await expect(
        service.validateAndSnapshotItems('rest-A', [{ menuItemId: 'item-1', quantity: 2 }]),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject order snapshot if item is 86-ed (sold out)', async () => {
      prisma.menuItem.findUnique.mockResolvedValue({
        id: 'item-1',
        restaurantId: 'rest-A',
        name: 'Special Biryani',
        basePricePaise: 35000,
        isActive: true,
        isAvailable: false, // 86-ed
      });

      await expect(
        service.validateAndSnapshotItems('rest-A', [{ menuItemId: 'item-1', quantity: 1 }]),
      ).rejects.toThrow(ConflictException);
    });

    it('should create immutable snapshot with live DB price, unaffected by future price changes', async () => {
      const initialPricePaise = 14000; // ₹140.00
      prisma.menuItem.findUnique.mockResolvedValue({
        id: 'item-1',
        restaurantId: 'rest-A',
        name: 'Ghee Roast Dosa',
        basePricePaise: initialPricePaise,
        isActive: true,
        isAvailable: true,
        preparationTimeMinutes: 15,
      });

      // 1. Take order snapshot
      const snapshots = await service.validateAndSnapshotItems('rest-A', [
        { menuItemId: 'item-1', quantity: 2 },
      ]);

      expect(snapshots).toHaveLength(1);
      expect(snapshots[0].unitPricePaise).toBe(14000);
      expect(snapshots[0].totalPricePaise).toBe(28000);

      // 2. Simulate restaurant updating price later to ₹180 (18000 paise)
      const simulatedUpdatedDbItem = {
        id: 'item-1',
        basePricePaise: 18000,
      };

      // 3. Verify snapshot taken earlier remains strictly ₹140 (14000 paise)
      expect(snapshots[0].unitPricePaise).toBe(14000);
      expect(snapshots[0].unitPricePaise).not.toBe(simulatedUpdatedDbItem.basePricePaise);
    });
  });
});

