import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { TenantGuard } from './tenant.guard';
import { UserRole, RestaurantUserRole } from '@prisma/client';

describe('Security & Authorization Guards', () => {
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
  });

  describe('RolesGuard', () => {
    let guard: RolesGuard;

    beforeEach(() => {
      guard = new RolesGuard(reflector);
    });

    it('should allow access when no roles are required', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

      const context = {
        getHandler: jest.fn(),
        getClass: jest.fn(),
        switchToHttp: () => ({
          getRequest: () => ({ user: { role: UserRole.CUSTOMER } }),
        }),
      } as unknown as ExecutionContext;

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should throw ForbiddenException when user lacks required role', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.ADMIN]);

      const context = {
        getHandler: jest.fn(),
        getClass: jest.fn(),
        switchToHttp: () => ({
          getRequest: () => ({ user: { role: UserRole.CUSTOMER } }),
        }),
      } as unknown as ExecutionContext;

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should allow user with required role', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.ADMIN]);

      const context = {
        getHandler: jest.fn(),
        getClass: jest.fn(),
        switchToHttp: () => ({
          getRequest: () => ({ user: { role: UserRole.ADMIN } }),
        }),
      } as unknown as ExecutionContext;

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should allow SUPER_ADMIN access to any role-restricted endpoint', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.RESTAURANT_OWNER]);

      const context = {
        getHandler: jest.fn(),
        getClass: jest.fn(),
        switchToHttp: () => ({
          getRequest: () => ({ user: { role: UserRole.SUPER_ADMIN } }),
        }),
      } as unknown as ExecutionContext;

      expect(guard.canActivate(context)).toBe(true);
    });
  });

  describe('TenantGuard', () => {
    let guard: TenantGuard;
    let prisma: any;

    beforeEach(() => {
      prisma = {
        restaurantUser: {
          findUnique: jest.fn(),
        },
      };
      guard = new TenantGuard(prisma);
    });

    it('should allow ADMIN to bypass tenant check', async () => {
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { role: UserRole.ADMIN, id: 'admin-id' },
            params: { id: 'rest-123' },
          }),
        }),
      } as unknown as ExecutionContext;

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
      expect(prisma.restaurantUser.findUnique).not.toHaveBeenCalled();
    });

    it('should allow staff member belonging to that specific restaurant', async () => {
      prisma.restaurantUser.findUnique.mockResolvedValue({
        id: 'mem-1',
        restaurantId: 'rest-123',
        userId: 'staff-id',
        role: RestaurantUserRole.KITCHEN_STAFF,
      });

      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { role: UserRole.RESTAURANT_STAFF, id: 'staff-id' },
            params: { id: 'rest-123' },
          }),
        }),
      } as unknown as ExecutionContext;

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should throw ForbiddenException when user attempts to access a restaurant they do not belong to', async () => {
      prisma.restaurantUser.findUnique.mockResolvedValue(null);

      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { role: UserRole.RESTAURANT_STAFF, id: 'staff-from-other-restaurant' },
            params: { id: 'target-restaurant-id' },
          }),
        }),
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });
  });
});

