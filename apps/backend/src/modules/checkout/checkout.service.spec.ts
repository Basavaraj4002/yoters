import { Test, TestingModule } from '@nestjs/testing';
import { CheckoutService } from './checkout.service';
import { PrismaService } from '../database/prisma.service';
import { MenuService } from '../menu/menu.service';
import { AuditService } from '../audit/audit.service';
import { QrService } from '../qr/qr.service';
import { PaymentMethod, CheckoutStatus, FulfilmentType } from '@prisma/client';
import { BadRequestException, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { OrderingChannel } from './dto/create-checkout.dto';

describe('CheckoutService', () => {
  let service: CheckoutService;
  let prisma: any;
  let menuService: any;
  let auditService: any;
  let qrService: any;

  beforeEach(async () => {
    prisma = {
      restaurant: {
        findUnique: jest.fn(),
      },
      address: {
        findUnique: jest.fn(),
      },
      restaurantTable: {
        findUnique: jest.fn(),
      },
      checkout: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      order: {
        create: jest.fn(),
      },
      orderItem: {
        create: jest.fn(),
      },
      orderStatusEvent: {
        create: jest.fn(),
      },
      orderDeliveryDetail: {
        create: jest.fn(),
      },
      payment: {
        create: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    menuService = {
      validateAndSnapshotItems: jest.fn(),
    };

    auditService = {
      logAction: jest.fn().mockResolvedValue({}),
    };

    qrService = {
      validateQrToken: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CheckoutService,
        { provide: PrismaService, useValue: prisma },
        { provide: MenuService, useValue: menuService },
        { provide: AuditService, useValue: auditService },
        { provide: QrService, useValue: qrService },
      ],
    }).compile();

    service = module.get<CheckoutService>(CheckoutService);
  });

  describe('createCheckout - State Machine & Initialization', () => {
    const mockRestaurant = {
      id: 'rest-1',
      name: 'Vidyarthi Bhavan',
      isAcceptingOrders: true,
    };

    const mockItemSnapshots = [
      {
        menuItemId: 'item-1',
        itemName: 'Masala Dosa',
        unitPricePaise: 12000,
        quantity: 2,
        totalPricePaise: 24000,
      },
    ];

    it('initializes online Razorpay checkout with status PAYMENT_PENDING', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);

      let createdCheckoutData: any;
      prisma.checkout.create.mockImplementation(({ data }: any) => {
        createdCheckoutData = data;
        return { id: 'chk-1', ...data };
      });
      prisma.order.create.mockResolvedValue({ id: 'ord-1', orderNumber: 'ORD-123' });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-1', ...data }));

      const dto: any = {
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      const result = await service.createCheckout('user-1', dto);

      expect(createdCheckoutData.status).toEqual(CheckoutStatus.PAYMENT_PENDING);
      expect(createdCheckoutData.paymentMethod).toEqual(PaymentMethod.ONLINE_RAZORPAY);
      expect(result.paymentStatus).toEqual('PENDING');
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: 'PENDING',
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        }),
      });
    });

    it('initializes cash checkout with status CONFIRMED and PENDING_CASH_COLLECTION', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);

      let createdCheckoutData: any;
      prisma.checkout.create.mockImplementation(({ data }: any) => {
        createdCheckoutData = data;
        return { id: 'chk-cash-1', ...data };
      });
      prisma.order.create.mockResolvedValue({ id: 'ord-1', orderNumber: 'ORD-124' });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-cash-1', ...data }));

      const dto: any = {
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      const result = await service.createCheckout('user-1', dto);

      expect(createdCheckoutData.status).toEqual(CheckoutStatus.CONFIRMED);
      expect(createdCheckoutData.paymentMethod).toEqual(PaymentMethod.CASH);
      expect(result.paymentStatus).toEqual('PENDING_CASH_COLLECTION');
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: 'PENDING_CASH_COLLECTION',
          paymentMethod: PaymentMethod.CASH,
        }),
      });
    });

    it('validates table ownership and active state for mobile app DINE_IN orders', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.restaurantTable.findUnique.mockResolvedValue({
        id: 'table-wrong-rest',
        tableNumber: 'T-10',
        restaurantId: 'rest-different',
        isActive: true,
      });

      const dto: any = {
        channel: OrderingChannel.CUSTOMER_MOBILE_APP,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: 'table-wrong-rest',
            items: [{ menuItemId: 'item-1', quantity: 1 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects mobile app DINE_IN order if the selected table is inactive', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.restaurantTable.findUnique.mockResolvedValue({
        id: 'table-inactive',
        tableNumber: 'T-12',
        restaurantId: 'rest-1',
        isActive: false,
      });

      const dto: any = {
        channel: OrderingChannel.CUSTOMER_MOBILE_APP,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: 'table-inactive',
            items: [{ menuItemId: 'item-1', quantity: 1 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('rejects direct API DINE_IN requests that attempt to bypass channel authorization', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);

      const dto: any = {
        channel: OrderingChannel.DIRECT_API,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: 'table-1',
            items: [{ menuItemId: 'item-1', quantity: 1 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects QR web DINE_IN order if qrToken is missing', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);

      const dto: any = {
        channel: OrderingChannel.QR_WEB,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            items: [{ menuItemId: 'item-1', quantity: 1 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('successfully processes QR web DINE_IN order with cryptographically verified token', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);
      qrService.validateQrToken.mockResolvedValue({
        valid: true,
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        tableId: 'table-verified-1',
        tableNumber: 'T-05',
        seatingCapacity: 4,
      });

      prisma.checkout.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'chk-qr-1', ...data }));
      prisma.order.create.mockResolvedValue({ id: 'ord-qr-1', orderNumber: 'ORD-QR-123' });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-qr-1', ...data }));

      const dto: any = {
        channel: OrderingChannel.QR_WEB,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            qrToken: 'valid.signed.token',
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      const result = await service.createCheckout('user-1', dto);

      expect(result.orders.length).toEqual(1);
      expect(qrService.validateQrToken).toHaveBeenCalledWith('valid.signed.token');
    });

    it('rejects QR DINE_IN order when token belongs to another restaurant (cross-restaurant reuse attack)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      qrService.validateQrToken.mockResolvedValue({
        valid: true,
        restaurantId: 'rest-attacker-hotel',
        tableId: 'table-attacker-1',
      });

      const dto: any = {
        channel: OrderingChannel.QR_WEB,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1', // ordering from Vidyarthi Bhavan
            fulfilmentType: FulfilmentType.DINE_IN,
            qrToken: 'attacker.signed.token', // but presenting token for different restaurant
            items: [{ menuItemId: 'item-1', quantity: 1 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects QR DINE_IN order when token signature has been tampered with', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      qrService.validateQrToken.mockRejectedValueOnce(
        new UnauthorizedException('Invalid QR token cryptographic signature'),
      );

      const dto: any = {
        channel: OrderingChannel.QR_WEB,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            qrToken: 'tampered.token.sig',
            items: [{ menuItemId: 'item-1', quantity: 1 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects QR DINE_IN order when table QR code has been revoked', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      qrService.validateQrToken.mockRejectedValueOnce(
        new UnauthorizedException('This table QR code has been revoked or re-generated by restaurant staff'),
      );

      const dto: any = {
        channel: OrderingChannel.QR_WEB,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            qrToken: 'revoked.token.sig',
            items: [{ menuItemId: 'item-1', quantity: 1 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('creates multiple child orders under one parent checkout atomically', async () => {
      const mockRest2 = { id: 'rest-2', name: 'CTR Shri Sagar', isAcceptingOrders: true };
      prisma.restaurant.findUnique.mockImplementation(({ where }: any) => {
        if (where.id === 'rest-1') return Promise.resolve(mockRestaurant);
        if (where.id === 'rest-2') return Promise.resolve(mockRest2);
        return Promise.resolve(null);
      });

      menuService.validateAndSnapshotItems.mockImplementation((restId: string) => {
        if (restId === 'rest-1') return Promise.resolve(mockItemSnapshots);
        return Promise.resolve([
          {
            menuItemId: 'item-2',
            itemName: 'Benne Dosa',
            unitPricePaise: 11000,
            quantity: 1,
            totalPricePaise: 11000,
          },
        ]);
      });

      prisma.checkout.create.mockResolvedValue({ id: 'parent-chk-1', status: CheckoutStatus.PAYMENT_PENDING });
      prisma.order.create
        .mockResolvedValueOnce({ id: 'child-ord-1', restaurantId: 'rest-1' })
        .mockResolvedValueOnce({ id: 'child-ord-2', restaurantId: 'rest-2' });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-1', ...data }));

      const dto: any = {
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
          {
            restaurantId: 'rest-2',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-2', quantity: 1 }],
          },
        ],
      };

      const result = await service.createCheckout('user-1', dto);

      expect(prisma.order.create).toHaveBeenCalledTimes(2);
      expect(result.orders.length).toEqual(2);
      expect(auditService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CHECKOUT_CREATED',
          resourceType: 'checkout',
        }),
      );
    });
  });

  describe('getCheckoutById - Ownership Isolation', () => {
    it('rejects access when checkout belongs to another customer', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-other',
        userId: 'victim-user-id',
      });

      await expect(service.getCheckoutById('chk-other', 'attacker-user-id')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns checkout when requested by the owning customer', async () => {
      const mockChk = {
        id: 'chk-own',
        userId: 'legit-user-id',
        orders: [],
      };
      prisma.checkout.findUnique.mockResolvedValue(mockChk);

      const res = await service.getCheckoutById('chk-own', 'legit-user-id');
      expect(res.id).toEqual('chk-own');
    });
  });
});
