import { Test, TestingModule } from '@nestjs/testing';
import {
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { RestaurantsService } from './restaurants.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RestaurantUserRole } from '@prisma/client';

describe('RestaurantsService', () => {
  let service: RestaurantsService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      restaurant: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      restaurantUser: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        count: jest.fn(),
        delete: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RestaurantsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: AuditService,
          useValue: { logAction: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    service = module.get<RestaurantsService>(RestaurantsService);
  });

  describe('Onboarding', () => {
    it('should reject restaurant onboarding if FSSAI license is already registered', async () => {
      prisma.restaurant.findUnique.mockResolvedValue({ id: 'existing-id' });

      await expect(
        service.onboardRestaurant('user-1', {
          name: 'Test Kitchen',
          legalName: 'Test Legal',
          fssaiLicenseNumber: '11223344556677',
          phone: '+919876543210',
          email: 'test@kitchen.com',
          addressLine1: 'Address',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          latitude: 12.9716,
          longitude: 77.6412,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('Staff Permissions & Isolation', () => {
    it('should reject non-owners attempting to appoint a new OWNER', async () => {
      // Caller is a MANAGER
      prisma.restaurantUser.findUnique.mockResolvedValueOnce({
        role: RestaurantUserRole.MANAGER,
      });

      await expect(
        service.addStaff('rest-1', 'caller-manager-id', {
          userIdentifier: 'newowner@example.com',
          role: RestaurantUserRole.OWNER,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should prevent sole owner from removing themselves', async () => {
      // Caller is OWNER
      prisma.restaurantUser.findUnique.mockResolvedValueOnce({
        role: RestaurantUserRole.OWNER,
      });
      // Only 1 owner exists in restaurant
      prisma.restaurantUser.count.mockResolvedValue(1);

      await expect(
        service.removeStaff('rest-1', 'owner-id', 'owner-id'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject non-owner attempting to remove staff', async () => {
      // Caller is KITCHEN_STAFF
      prisma.restaurantUser.findUnique.mockResolvedValueOnce({
        role: RestaurantUserRole.KITCHEN_STAFF,
      });

      await expect(
        service.removeStaff('rest-1', 'staff-id', 'other-staff-id'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});

