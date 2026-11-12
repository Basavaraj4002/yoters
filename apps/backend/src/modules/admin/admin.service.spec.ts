import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AdminService } from './admin.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RestaurantStatus } from '@prisma/client';

describe('AdminService', () => {
  let service: AdminService;
  let prisma: any;
  let auditService: any;

  beforeEach(async () => {
    prisma = {
      restaurant: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      user: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      auditLog: {
        findMany: jest.fn(),
      },
    };

    auditService = {
      logAction: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<AdminService>(AdminService);
  });

  it('should approve restaurant and set active', async () => {
    prisma.restaurant.findUnique.mockResolvedValue({ id: 'rest-1', status: RestaurantStatus.SUBMITTED });
    prisma.restaurant.update.mockResolvedValue({
      id: 'rest-1',
      status: RestaurantStatus.VERIFIED,
      isActive: true,
      isAcceptingOrders: true,
    });

    const result = await service.approveRestaurant('rest-1', 'admin-1', {
      commissionRatePercentage: 12.0,
      notes: 'Approved KYC',
    });

    expect(result.status).toBe(RestaurantStatus.VERIFIED);
    expect(result.isActive).toBe(true);
    expect(prisma.restaurant.update).toHaveBeenCalledWith({
      where: { id: 'rest-1' },
      data: {
        status: RestaurantStatus.VERIFIED,
        isActive: true,
        isAcceptingOrders: true,
        commissionRatePercentage: 12.0,
      },
    });
    expect(auditService.logAction).toHaveBeenCalled();
  });

  it('should suspend restaurant and deactivate', async () => {
    prisma.restaurant.findUnique.mockResolvedValue({ id: 'rest-1', status: RestaurantStatus.VERIFIED });
    prisma.restaurant.update.mockResolvedValue({
      id: 'rest-1',
      status: RestaurantStatus.SUSPENDED,
      isActive: false,
      isAcceptingOrders: false,
    });

    const result = await service.suspendRestaurant('rest-1', 'admin-1', {
      reason: 'FSSAI expired',
    });

    expect(result.status).toBe(RestaurantStatus.SUSPENDED);
    expect(result.isActive).toBe(false);
  });

  it('should throw NotFoundException when restaurant does not exist', async () => {
    prisma.restaurant.findUnique.mockResolvedValue(null);

    await expect(
      service.approveRestaurant('non-existent-id', 'admin-1', {}),
    ).rejects.toThrow(NotFoundException);
  });
});

