import { Test, TestingModule } from '@nestjs/testing';
import { CheckoutService } from './checkout.service';
import { PrismaService } from '../database/prisma.service';
import { MenuService } from '../menu/menu.service';
import { AuditService } from '../audit/audit.service';
import { QrService } from '../qr/qr.service';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ConfigService } from '@nestjs/config';
import { PaymentMethod, CheckoutStatus, FulfilmentType } from '@prisma/client';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { OrderingChannel } from './dto/create-checkout.dto';

describe('CheckoutService - Phase 5.2 Hardening', () => {
  let service: CheckoutService;
  let prisma: any;
  let menuService: any;
  let auditService: any;
  let qrService: any;
  let paymentsService: any;
  let configService: any;

  const mockRestaurant = {
    id: 'rest-1',
    name: 'Vidyarthi Bhavan',
    latitude: 12.9427,
    longitude: 77.5739,
    maxDeliveryRadiusKm: 8.0,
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
      checkoutItem: {
        create: jest.fn(),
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
      deliveryDetail: {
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

    paymentsService = {
      createPaymentOrder: jest.fn().mockResolvedValue({
        gatewayOrderId: 'order_rzp_mock_123',
        amountPaise: 24000,
        currency: 'INR',
        keyId: 'rzp_test_placeholderKey',
      }),
    };

    configService = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === 'FINANCIAL_TAX_RATE_BPS') return 500; // 5% GST
        if (key === 'FINANCIAL_DELIVERY_FEE_PAISE') return 4000; // ₹40 delivery fee
        if (key === 'razorpay.keyId') return 'rzp_test_placeholderKey';
        return defaultValue;
      }),
    };

    const mockNotificationsService = {
      notifyCheckoutCreated: jest.fn().mockResolvedValue(true),
      notifyOrderAccepted: jest.fn().mockResolvedValue(true),
      notifyOrderRejected: jest.fn().mockResolvedValue(true),
      notifyOrderPreparing: jest.fn().mockResolvedValue(true),
      notifyOrderReadyForPickup: jest.fn().mockResolvedValue(true),
      notifyOrderOutForDelivery: jest.fn().mockResolvedValue(true),
      notifyOrderFulfilled: jest.fn().mockResolvedValue(true),
      notifyOrderCancelledByCustomer: jest.fn().mockResolvedValue(true),
      notifyParentCheckoutStatus: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CheckoutService,
        { provide: PrismaService, useValue: prisma },
        { provide: MenuService, useValue: menuService },
        { provide: AuditService, useValue: auditService },
        { provide: QrService, useValue: qrService },
        { provide: PaymentsService, useValue: paymentsService },
        { provide: ConfigService, useValue: configService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get<CheckoutService>(CheckoutService);
  });

  describe('Task 2 — Checkout Idempotency & Concurrency', () => {
    it('returns existing checkout on retry with same idempotency key and same normalized payload (T1)', async () => {
      const existingCheckout = {
        id: 'chk-existing-1',
        checkoutCode: 'YOT-1234',
        userId: 'user-1',
        idempotencyKey: 'idemp-stable-key-1',
        requestFingerprint: '',
        totalAmountPaise: 25200,
        totalTaxPaise: 1200,
        totalDeliveryFeePaise: 0,
        paymentMethod: PaymentMethod.CASH,
        payment: { status: 'PENDING_CASH_COLLECTION' },
        orders: [{ id: 'ord-1', totalAmountPaise: 25200 }],
      };

      const dto: any = {
        idempotencyKey: 'idemp-stable-key-1',
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      existingCheckout.requestFingerprint = service.computeRequestFingerprint(dto);
      prisma.checkout.findUnique.mockResolvedValue(existingCheckout);

      const result = await service.createCheckout('user-1', dto);

      expect(result.checkoutId).toEqual('chk-existing-1');
      expect(prisma.checkout.create).not.toHaveBeenCalled();
      expect(prisma.order.create).not.toHaveBeenCalled();
    });

    it('rejects with 409 Conflict when same idempotency key is reused with different payload (T2)', async () => {
      const existingCheckout = {
        id: 'chk-existing-1',
        userId: 'user-1',
        idempotencyKey: 'idemp-stable-key-1',
        requestFingerprint: 'different-sha256-hash',
        totalAmountPaise: 25200,
        orders: [],
      };

      const dto: any = {
        idempotencyKey: 'idemp-stable-key-1',
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-1', quantity: 5 }], // altered quantity
          },
        ],
      };

      prisma.checkout.findUnique.mockResolvedValue(existingCheckout);

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(ConflictException);
    });

    it('handles concurrent P2002 conflict safely and retrieves committed checkout (T3)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);

      const dto: any = {
        idempotencyKey: 'idemp-concurrent-key',
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      const fingerprint = service.computeRequestFingerprint(dto);

      // Pre-check finds nothing (concurrent race)
      prisma.checkout.findUnique
        .mockResolvedValueOnce(null) // pre-check
        .mockResolvedValueOnce({    // post-conflict lookup
          id: 'chk-won-race',
          checkoutCode: 'YOT-RACE',
          userId: 'user-1',
          idempotencyKey: 'idemp-concurrent-key',
          requestFingerprint: fingerprint,
          totalAmountPaise: 25200,
          totalTaxPaise: 1200,
          totalDeliveryFeePaise: 0,
          paymentMethod: PaymentMethod.CASH,
          payment: { status: 'PENDING_CASH_COLLECTION' },
          orders: [],
        });

      // Transaction throws P2002 unique constraint error
      const p2002Err: any = new Error('Unique constraint failed on the fields: (user_id, idempotency_key)');
      p2002Err.code = 'P2002';
      prisma.$transaction.mockRejectedValueOnce(p2002Err);

      const result = await service.createCheckout('user-1', dto);
      expect(result.checkoutId).toEqual('chk-won-race');
    });

    it('scopes idempotency strictly to customer so different users do not collide (T4)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);

      prisma.checkout.create.mockImplementation(({ data }: any) => ({ id: 'chk-user-2', ...data }));
      prisma.order.create.mockResolvedValue({ id: 'ord-1', orderNumber: 'ORD-1' });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-1', ...data }));

      // User 2 uses same idempotency key as user 1
      prisma.checkout.findUnique.mockResolvedValue(null);

      const dto: any = {
        idempotencyKey: 'shared-idemp-string-123',
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      const result = await service.createCheckout('user-2', dto);
      expect(result.checkoutId).toEqual('chk-user-2');
      expect(prisma.checkout.findUnique).toHaveBeenCalledWith({
        where: {
          userId_idempotencyKey: {
            userId: 'user-2',
            idempotencyKey: 'shared-idemp-string-123',
          },
        },
        include: expect.any(Object),
      });
    });
  });

  describe('Task 3 — Dine-In Table Persistence', () => {
    it('persists tableId on DINE_IN child orders when verified via mobile app (T6)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.restaurantTable.findUnique.mockResolvedValue({
        id: 'table-uuid-101',
        restaurantId: 'rest-1',
        tableNumber: 'T-04',
        isActive: true,
      });
      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);

      let createdOrderData: any;
      prisma.checkout.create.mockImplementation(({ data }: any) => ({ id: 'chk-1', ...data }));
      prisma.order.create.mockImplementation(({ data }: any) => {
        createdOrderData = data;
        return { id: 'ord-1', orderNumber: 'ORD-101', ...data };
      });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-1', ...data }));

      const dto: any = {
        channel: OrderingChannel.CUSTOMER_MOBILE_APP,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: 'table-uuid-101',
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      await service.createCheckout('user-1', dto);

      expect(createdOrderData.tableId).toEqual('table-uuid-101');
      expect(createdOrderData.fulfilmentType).toEqual(FulfilmentType.DINE_IN);
    });

    it('rejects DINE_IN order when selected table does not belong to the restaurant (T7)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.restaurantTable.findUnique.mockResolvedValue({
        id: 'table-uuid-101',
        restaurantId: 'rest-OTHER', // mismatch
        tableNumber: 'T-04',
        isActive: true,
      });

      const dto: any = {
        channel: OrderingChannel.CUSTOMER_MOBILE_APP,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: 'table-uuid-101',
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(BadRequestException);
    });

    it('persists cryptographically verified tableId on QR web DINE_IN orders (T8)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);
      qrService.validateQrToken.mockResolvedValue({
        valid: true,
        restaurantId: 'rest-1',
        tableId: 'table-qr-verified-99',
        tableNumber: 'T-12',
      });

      let createdOrderData: any;
      prisma.checkout.create.mockImplementation(({ data }: any) => ({ id: 'chk-1', ...data }));
      prisma.order.create.mockImplementation(({ data }: any) => {
        createdOrderData = data;
        return { id: 'ord-1', orderNumber: 'ORD-101', ...data };
      });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-1', ...data }));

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

      await service.createCheckout('user-1', dto);

      expect(createdOrderData.tableId).toEqual('table-qr-verified-99');
    });
  });

  describe('Task 4 — Delivery Geofencing (Haversine Distance)', () => {
    it('accepts delivery address within restaurant maximum delivery radius (T9)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue({
        id: 'rest-1',
        name: 'Vidyarthi Bhavan',
        latitude: 12.9427,
        longitude: 77.5739,
        maxDeliveryRadiusKm: 8.0,
        isAcceptingOrders: true,
      });

      // Address ~2.8 km away in Jayanagar
      prisma.address.findUnique.mockResolvedValue({
        id: 'addr-nearby',
        userId: 'user-1',
        latitude: 12.9250,
        longitude: 77.5838,
      });

      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);
      prisma.checkout.create.mockImplementation(({ data }: any) => ({ id: 'chk-1', ...data }));
      prisma.order.create.mockResolvedValue({ id: 'ord-1', orderNumber: 'ORD-1' });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-1', ...data }));

      const dto: any = {
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: 'addr-nearby',
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      const result = await service.createCheckout('user-1', dto);
      expect(result.orders.length).toEqual(1);
    });

    it('rejects delivery address exceeding restaurant maximum delivery radius with 422 Unprocessable Entity (T10)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue({
        id: 'rest-1',
        name: 'Vidyarthi Bhavan',
        latitude: 12.9427,
        longitude: 77.5739,
        maxDeliveryRadiusKm: 8.0,
        isAcceptingOrders: true,
      });

      // Address ~16 km away in Whitefield
      prisma.address.findUnique.mockResolvedValue({
        id: 'addr-faraway',
        userId: 'user-1',
        latitude: 12.9698,
        longitude: 77.7500,
      });

      const dto: any = {
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: 'addr-faraway',
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(UnprocessableEntityException);
    });

    it('rejects invalid or missing GPS coordinates with 400 Bad Request (T11)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.address.findUnique.mockResolvedValue({
        id: 'addr-invalid',
        userId: 'user-1',
        latitude: 999.0, // out of range
        longitude: 77.5739,
      });

      const dto: any = {
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: 'addr-invalid',
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
        ],
      };

      await expect(service.createCheckout('user-1', dto)).rejects.toThrow(BadRequestException);
    });
  });

  describe('Task 5 — Financial Aggregation & Reconciliation', () => {
    it('aggregates taxes, delivery fees, and subtotals accurately onto parent checkout (T12, T13, T14)', async () => {
      const mockRest2 = {
        id: 'rest-2',
        name: 'CTR Shri Sagar',
        latitude: 12.9982,
        longitude: 77.5709,
        maxDeliveryRadiusKm: 8.0,
        isAcceptingOrders: true,
      };

      prisma.restaurant.findUnique.mockImplementation(({ where }: any) => {
        if (where.id === 'rest-1') return Promise.resolve(mockRestaurant);
        if (where.id === 'rest-2') return Promise.resolve(mockRest2);
        return Promise.resolve(null);
      });

      prisma.address.findUnique.mockResolvedValue({
        id: 'addr-close',
        userId: 'user-1',
        latitude: 12.9500,
        longitude: 77.5700,
      });

      menuService.validateAndSnapshotItems.mockImplementation((restId: string) => {
        if (restId === 'rest-1') {
          return Promise.resolve([
            { menuItemId: 'item-1', itemName: 'Masala Dosa', unitPricePaise: 10000, quantity: 2, totalPricePaise: 20000 },
          ]);
        }
        return Promise.resolve([
          { menuItemId: 'item-2', itemName: 'Filter Coffee', unitPricePaise: 5000, quantity: 1, totalPricePaise: 5000 },
        ]);
      });

      let parentCheckoutCreated: any;
      prisma.checkout.create.mockImplementation(({ data }: any) => {
        parentCheckoutCreated = data;
        return { id: 'chk-multi-fin', ...data };
      });
      prisma.order.create
        .mockResolvedValueOnce({ id: 'ord-1', totalAmountPaise: 21000 })
        .mockResolvedValueOnce({ id: 'ord-2', totalAmountPaise: 9250 });
      prisma.payment.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'pay-1', ...data }));

      const dto: any = {
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: 'rest-1',
            fulfilmentType: FulfilmentType.TAKEAWAY, // subtotal 20000, tax 5% (1000), delivery 0 = 21000
            items: [{ menuItemId: 'item-1', quantity: 2 }],
          },
          {
            restaurantId: 'rest-2',
            fulfilmentType: FulfilmentType.DELIVERY, // subtotal 5000, tax 5% (250), delivery 4000 = 9250
            addressId: 'addr-close',
            items: [{ menuItemId: 'item-2', quantity: 1 }],
          },
        ],
      };

      const result = await service.createCheckout('user-1', dto);

      // Parent reconciliation:
      // Subtotal = 20000 + 5000 = 25000
      // Tax = 1000 + 250 = 1250
      // Delivery = 0 + 4000 = 4000
      // Total = 25000 + 1250 + 4000 = 30250
      expect(parentCheckoutCreated.totalAmountPaise).toEqual(30250);
      expect(parentCheckoutCreated.totalTaxPaise).toEqual(1250);
      expect(parentCheckoutCreated.totalDeliveryFeePaise).toEqual(4000);
      expect(result.totalAmountPaise).toEqual(30250);
      expect(prisma.checkoutItem.create).toHaveBeenCalledTimes(2); // populated checkout_items
    });
  });

  describe('Task 6 — Razorpay Transaction Separation', () => {
    it('commits checkout transaction before calling Razorpay and safely initializes gateway order (T5)', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      menuService.validateAndSnapshotItems.mockResolvedValue(mockItemSnapshots);

      prisma.checkout.create.mockImplementation(({ data }: any) => ({ id: 'chk-rzp-sep', ...data }));
      prisma.order.create.mockResolvedValue({ id: 'ord-1', orderNumber: 'ORD-1' });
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

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(paymentsService.createPaymentOrder).toHaveBeenCalledWith('chk-rzp-sep', 'user-1');
      expect(result.gatewayOrder).toBeDefined();
      expect(result.gatewayOrder.gatewayOrderId).toEqual('order_rzp_mock_123');
    });
  });
});
