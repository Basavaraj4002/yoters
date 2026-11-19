import { randomUUID } from 'crypto';
import {
  PrismaClient,
  OrderStatus,
  CheckoutStatus,
  PaymentMethod,
  PaymentStatus,
  FulfilmentType,
  UserRole,
  RestaurantStatus,
} from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuditService } from '../src/modules/audit/audit.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { MockPushAdapter } from '../src/modules/notifications/adapters/mock-push.adapter';
import { PaymentsService } from '../src/modules/payments/payments.service';
import { OrdersService } from '../src/modules/orders/orders.service';
import { RestaurantsService } from '../src/modules/restaurants/restaurants.service';
import { MenuService } from '../src/modules/menu/menu.service';
import { QrService } from '../src/modules/qr/qr.service';
import { CartService } from '../src/modules/cart/cart.service';
import { CheckoutService } from '../src/modules/checkout/checkout.service';
import { OrderingChannel } from '../src/modules/checkout/dto/create-checkout.dto';

describe('Phase 7 — Real PostgreSQL 17 Fulfilment, Table Management, QR & Delivery Integration Test Suite', () => {
  let prisma: PrismaClient;
  let auditService: AuditService;
  let notificationsService: NotificationsService;
  let configService: ConfigService;
  let paymentsService: PaymentsService;
  let ordersService: OrdersService;
  let restaurantsService: RestaurantsService;
  let menuService: MenuService;
  let qrService: QrService;
  let cartService: CartService;
  let checkoutService: CheckoutService;
  let mockGateway: any;

  // Real database test fixtures
  let customerUser: any;
  let customerAddressInside: any;
  let customerAddressOutside: any;

  let restaurantOwnerA: any;
  let restaurantStaffA: any;
  let restaurantA: any; // Dine-In + Takeaway + Delivery enabled, radius 6 km
  let menuItemA1: any;

  let restaurantOwnerB: any;
  let restaurantB: any; // Takeaway only, delivery disabled
  let menuItemB1: any;

  let restaurantOwnerC: any;
  let restaurantC: any; // Full fulfilment
  let menuItemC1: any;

  let testParentCheckout: any;

  beforeAll(async () => {
    const databaseUrl =
      process.env.DATABASE_URL ||
      'postgresql://postgres:postgres@localhost:5434/yoters_test?schema=public';

    prisma = new PrismaClient({
      datasources: { db: { url: databaseUrl } },
    });
    await prisma.$connect();

    configService = new ConfigService({
      jwt: {
        qrSecret: 'test_qr_hmac_signing_secret_phase7_secure_2026',
      },
      delivery: {
        platformMaxRadiusKm: 15,
        defaultRestaurantRadiusKm: 5,
        defaultDeliveryFeePaise: 4000,
        maxAllowedFeePaise: 25000,
        policyApproved: true,
      },
      finance: {
        gstRateBps: 1800,
        taxPolicyApproved: true,
        defaultCommissionRateBps: 1000,
      },
      notifications: { firebase: { projectId: '' } },
    });

    auditService = new AuditService(prisma as any);
    const mockPush = new MockPushAdapter();
    notificationsService = new NotificationsService(mockPush);

    mockGateway = {
      createOrder: jest.fn().mockImplementation(async (params) => ({
        gatewayOrderId: `rzp_p7_ord_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        amountPaise: params.amountPaise,
        currency: 'INR',
        keyId: 'rzp_test_key_phase7',
      })),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
      createRefund: jest.fn().mockImplementation(async (params) => ({
        gatewayRefundId: `rzp_p7_rfnd_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        amountPaise: params.amountPaise,
        status: 'PROCESSED',
      })),
      fetchOrderPayments: jest.fn().mockResolvedValue([]),
    };

    paymentsService = new PaymentsService(
      prisma as any,
      auditService,
      mockGateway as any,
      configService,
    );

    restaurantsService = new RestaurantsService(
      prisma as any,
      auditService,
      configService,
    );

    menuService = new MenuService(prisma as any, auditService);

    qrService = new QrService(prisma as any, auditService, configService);

    cartService = new CartService(prisma as any, qrService, configService);

    ordersService = new OrdersService(
      prisma as any,
      auditService,
      paymentsService,
      notificationsService,
    );

    checkoutService = new CheckoutService(
      prisma as any,
      menuService,
      auditService,
      qrService,
      paymentsService,
      configService,
      notificationsService,
    );

    const suffix = Date.now().toString().slice(-6);

    // Seed test users
    customerUser = await prisma.user.create({
      data: {
        email: `customer_p7_${suffix}@test.yoters.com`,
        phone: `+9199${suffix}${Math.floor(1000 + Math.random() * 9000)}`,
        role: UserRole.CUSTOMER,
        phoneVerified: true,
        profile: {
          create: {
            firstName: 'Aarav',
            lastName: 'Patel',
          },
        },
      },
    });

    // Customer Delivery Address 1 (Indiranagar, Bangalore — ~2.5 km from Koramangala)
    customerAddressInside = await prisma.address.create({
      data: {
        userId: customerUser.id,
        label: 'Home',
        addressLine1: 'Flat 302, 12th Main Road, Indiranagar',
        city: 'Bengaluru',
        postalCode: '560038',
        latitude: 12.9719,
        longitude: 77.6412,
      },
    });

    // Customer Delivery Address 2 (Whitefield, Bangalore — ~18 km away, outside radius)
    customerAddressOutside = await prisma.address.create({
      data: {
        userId: customerUser.id,
        label: 'Office Far',
        addressLine1: 'ITPL Main Road, Whitefield',
        city: 'Bengaluru',
        postalCode: '560066',
        latitude: 12.9864,
        longitude: 77.7381,
      },
    });

    // Restaurant A: Owner & Staff (Koramangala, Bangalore: 12.9352, 77.6245)
    restaurantOwnerA = await prisma.user.create({
      data: {
        email: `owner_a_${suffix}@test.yoters.com`,
        phone: `+9198${suffix}${Math.floor(1000 + Math.random() * 9000)}`,
        role: UserRole.RESTAURANT_OWNER,
        phoneVerified: true,
      },
    });

    restaurantStaffA = await prisma.user.create({
      data: {
        email: `staff_a_${suffix}@test.yoters.com`,
        phone: `+9197${suffix}${Math.floor(1000 + Math.random() * 9000)}`,
        role: UserRole.RESTAURANT_STAFF,
        phoneVerified: true,
      },
    });

    restaurantA = await prisma.restaurant.create({
      data: {
        name: `Trattoria Bella Koramangala ${suffix}`,
        legalName: `Trattoria Bella Hospitality ${suffix}`,
        slug: `trattoria-bella-${suffix}`,
        fssaiLicenseNumber: `1234567890${suffix.slice(-4)}`,
        phone: `+9180${suffix}`,
        email: `bella_${suffix}@rest.yoters.com`,
        addressLine1: '80 Feet Road, 4th Block, Koramangala',
        city: 'Bengaluru',
        postalCode: '560034',
        latitude: 12.9352,
        longitude: 77.6245,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        isDeliveryEnabled: true,
        deliveryFeePaise: 3500, // ₹35 delivery fee
        maxDeliveryRadiusKm: 6.0,
        staff: {
          create: [
            { userId: restaurantOwnerA.id, role: 'OWNER' },
            { userId: restaurantStaffA.id, role: 'KITCHEN_STAFF' },
          ],
        },
      },
    });

    const categoryA = await prisma.menuCategory.create({
      data: {
        restaurantId: restaurantA.id,
        name: 'Pizzas & Pastas',
      },
    });

    menuItemA1 = await prisma.menuItem.create({
      data: {
        restaurantId: restaurantA.id,
        categoryId: categoryA.id,
        name: 'Woodfired Margherita Pizza',
        basePricePaise: 45000, // ₹450
        isAvailable: true,
        isActive: true,
        dietaryType: 'VEG',
        preparationTimeMinutes: 15,
      },
    });

    // Restaurant B: Takeaway only (Delivery Disabled)
    restaurantOwnerB = await prisma.user.create({
      data: {
        email: `owner_b_${suffix}@test.yoters.com`,
        phone: `+9196${suffix}${Math.floor(1000 + Math.random() * 9000)}`,
        role: UserRole.RESTAURANT_OWNER,
        phoneVerified: true,
      },
    });

    restaurantB = await prisma.restaurant.create({
      data: {
        name: `Bawarchi Biryani Takeaway ${suffix}`,
        legalName: `Bawarchi Biryani Hospitality ${suffix}`,
        slug: `bawarchi-biryani-${suffix}`,
        fssaiLicenseNumber: `2234567890${suffix.slice(-4)}`,
        phone: `+91809${suffix.slice(0, 5)}`,
        email: `bawarchi_${suffix}@rest.yoters.com`,
        addressLine1: 'BTM Layout 2nd Stage',
        city: 'Bengaluru',
        postalCode: '560076',
        latitude: 12.9165,
        longitude: 77.6101,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        isDeliveryEnabled: false, // DELIVERY DISABLED
        deliveryFeePaise: 0,
        maxDeliveryRadiusKm: 0,
        staff: {
          create: [{ userId: restaurantOwnerB.id, role: 'OWNER' }],
        },
      },
    });

    const categoryB = await prisma.menuCategory.create({
      data: {
        restaurantId: restaurantB.id,
        name: 'Biryanis',
      },
    });

    menuItemB1 = await prisma.menuItem.create({
      data: {
        restaurantId: restaurantB.id,
        categoryId: categoryB.id,
        name: 'Hyderabadi Dum Biryani',
        basePricePaise: 32000, // ₹320
        isAvailable: true,
        isActive: true,
        dietaryType: 'NON_VEG',
        preparationTimeMinutes: 20,
      },
    });

    // Restaurant C: Full Fulfilment
    restaurantOwnerC = await prisma.user.create({
      data: {
        email: `owner_c_${suffix}@test.yoters.com`,
        phone: `+9195${suffix}${Math.floor(1000 + Math.random() * 9000)}`,
        role: UserRole.RESTAURANT_OWNER,
        phoneVerified: true,
      },
    });

    restaurantC = await prisma.restaurant.create({
      data: {
        name: `Tokyo Ramen Bar ${suffix}`,
        legalName: `Tokyo Ramen Bar LLP ${suffix}`,
        slug: `tokyo-ramen-${suffix}`,
        fssaiLicenseNumber: `3234567890${suffix.slice(-4)}`,
        phone: `+91807${suffix.slice(0, 5)}`,
        email: `tokyo_${suffix}@rest.yoters.com`,
        addressLine1: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
        postalCode: '560038',
        latitude: 12.9698,
        longitude: 77.6395,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        isDeliveryEnabled: true,
        deliveryFeePaise: 4000, // ₹40 delivery fee
        maxDeliveryRadiusKm: 7.0,
        staff: {
          create: [{ userId: restaurantOwnerC.id, role: 'OWNER' }],
        },
      },
    });

    const categoryC = await prisma.menuCategory.create({
      data: {
        restaurantId: restaurantC.id,
        name: 'Ramen & Bowls',
      },
    });

    menuItemC1 = await prisma.menuItem.create({
      data: {
        restaurantId: restaurantC.id,
        categoryId: categoryC.id,
        name: 'Tonkotsu Ramen Bowl',
        basePricePaise: 48000, // ₹480
        isAvailable: true,
        isActive: true,
        dietaryType: 'NON_VEG',
        preparationTimeMinutes: 18,
      },
    });

    testParentCheckout = await prisma.checkout.create({
      data: {
        checkoutCode: `CHK-P7-${suffix}`,
        userId: customerUser.id,
        status: CheckoutStatus.CONFIRMED,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        totalAmountPaise: 125000,
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // =========================================================================
  // TASK 1: RESTAURANT TABLE CRUD & UNIQUE CONSTRAINT VERIFICATION
  // =========================================================================
  describe('Task 1 — Restaurant Table Management & Relational Integrity', () => {
    let createdTable1: any;
    let createdTable2: any;

    it('creates tables with table number, capacity, and section name', async () => {
      createdTable1 = await restaurantsService.createTable(
        restaurantA.id,
        restaurantOwnerA.id,
        {
          tableNumber: 'T101',
          seatingCapacity: 4,
          sectionName: 'Courtyard',
          isActive: true,
        },
      );

      expect(createdTable1).toBeDefined();
      expect(createdTable1.id).toBeDefined();
      expect(createdTable1.tableNumber).toBe('T101');
      expect(createdTable1.seatingCapacity).toBe(4);
      expect(createdTable1.sectionName).toBe('Courtyard');
      expect(createdTable1.isActive).toBe(true);
      expect(createdTable1.createdAt).toBeDefined();
      expect(createdTable1.updatedAt).toBeDefined();

      createdTable2 = await restaurantsService.createTable(
        restaurantA.id,
        restaurantOwnerA.id,
        {
          tableNumber: 'T102',
          seatingCapacity: 2,
          sectionName: 'Balcony',
          isActive: true,
        },
      );
      expect(createdTable2.tableNumber).toBe('T102');
    });

    it('rejects duplicate table number for the same restaurant with ConflictException', async () => {
      await expect(
        restaurantsService.createTable(restaurantA.id, restaurantOwnerA.id, {
          tableNumber: 'T101', // Duplicate of createdTable1
          seatingCapacity: 6,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('allows same table number in a different restaurant (composite unique scope)', async () => {
      const tableInRestB = await restaurantsService.createTable(
        restaurantB.id,
        restaurantOwnerB.id,
        {
          tableNumber: 'T101', // Allowed because restaurantId is different
          seatingCapacity: 4,
          sectionName: 'Main Dining',
        },
      );
      expect(tableInRestB).toBeDefined();
      expect(tableInRestB.tableNumber).toBe('T101');
      expect(tableInRestB.restaurantId).toBe(restaurantB.id);
    });

    it('updates table capacity and section name', async () => {
      const updated = await restaurantsService.updateTable(
        restaurantA.id,
        createdTable1.id,
        restaurantOwnerA.id,
        {
          seatingCapacity: 6,
          sectionName: 'VIP Courtyard',
        },
      );
      expect(updated.seatingCapacity).toBe(6);
      expect(updated.sectionName).toBe('VIP Courtyard');
    });

    it('toggles table status to inactive (out of service)', async () => {
      const statusUpdated = await restaurantsService.updateTableStatus(
        restaurantA.id,
        createdTable2.id,
        restaurantOwnerA.id,
        false, // Deactivate
      );
      expect(statusUpdated.isActive).toBe(false);

      const dbTable = await prisma.restaurantTable.findUnique({
        where: { id: createdTable2.id },
      });
      expect(dbTable?.isActive).toBe(false);
    });

    it('lists all tables for restaurant including status and tokens', async () => {
      const allTables = await restaurantsService.getAllRestaurantTables(
        restaurantA.id,
        restaurantOwnerA.id,
      );
      expect(allTables.length).toBeGreaterThanOrEqual(2);
      const t1 = allTables.find((t) => t.id === createdTable1.id);
      expect(t1).toBeDefined();
      expect(t1?.tableNumber).toBe('T101');
      expect(t1?.sectionName).toBe('VIP Courtyard');
    });

    it('deletes an unused table successfully', async () => {
      const tempTable = await restaurantsService.createTable(
        restaurantA.id,
        restaurantOwnerA.id,
        {
          tableNumber: 'T999',
          seatingCapacity: 2,
        },
      );

      const res = await restaurantsService.deleteTable(
        restaurantA.id,
        tempTable.id,
        restaurantOwnerA.id,
      );
      expect(res.message).toBeDefined();

      const check = await prisma.restaurantTable.findUnique({
        where: { id: tempTable.id },
      });
      expect(check).toBeNull();
    });
  });

  // =========================================================================
  // TASK 2: CRYPTOGRAPHIC HMAC TABLE QR CODE SECURITY & LIFECYCLE
  // =========================================================================
  describe('Task 2 — Cryptographic Table QR Code Token Lifecycle & Verification', () => {
    let testTable: any;
    let initialQr: any;

    beforeAll(async () => {
      testTable = await restaurantsService.createTable(
        restaurantA.id,
        restaurantOwnerA.id,
        {
          tableNumber: 'QR-TEST-01',
          seatingCapacity: 4,
          sectionName: 'Patio',
          isActive: true,
        },
      );
    });

    it('generates a cryptographically signed HMAC table QR token', async () => {
      initialQr = await qrService.generateTableQrToken(
        restaurantA.id,
        testTable.id,
        90,
        restaurantStaffA.id,
      );

      expect(initialQr).toBeDefined();
      expect(initialQr.token).toBeDefined();
      expect(initialQr.tableNumber).toBe('QR-TEST-01');

      // Verify token format: base64url(payload).hmac_sha256_base64url
      const parts = initialQr.token.split('.');
      expect(parts.length).toBe(2);
      expect(parts[0].length).toBeGreaterThan(10);
      expect(parts[1].length).toBeGreaterThanOrEqual(40);
    });

    it('validates authentic QR token and returns authoritative table details', async () => {
      const result = await qrService.validateQrToken(initialQr.token);
      expect(result.valid).toBe(true);
      expect(result.restaurantId).toBe(restaurantA.id);
      expect(result.tableId).toBe(testTable.id);
      expect(result.tableNumber).toBe('QR-TEST-01');
      expect(result.seatingCapacity).toBe(4);
    });

    it('rejects tampered QR payload or invalid signature with UnauthorizedException', async () => {
      const parts = initialQr.token.split('.');
      const tamperedPayload = parts[0].slice(0, -4) + 'AAAA';
      const tamperedToken = `${tamperedPayload}.${parts[1]}`;

      await expect(qrService.validateQrToken(tamperedToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects tampered HMAC signature', async () => {
      const parts = initialQr.token.split('.');
      const bogusSignature = '0'.repeat(64);
      const tamperedToken = `${parts[0]}.${bogusSignature}`;

      await expect(qrService.validateQrToken(tamperedToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('invalidates previous QR token upon generating a replacement (single active token)', async () => {
      const replacementQr = await qrService.generateTableQrToken(
        restaurantA.id,
        testTable.id,
        90,
        restaurantStaffA.id,
      );

      expect(replacementQr.token).toBeDefined();
      expect(replacementQr.token).not.toBe(initialQr.token);

      // Scanning replacement token SUCCEEDS
      const newValidation = await qrService.validateQrToken(replacementQr.token);
      expect(newValidation.valid).toBe(true);

      // Scanning OLD token FAILS with UnauthorizedException (REVOKED)
      await expect(qrService.validateQrToken(initialQr.token)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('revokes active QR token immediately when staff revokes it', async () => {
      const revokeResult = await qrService.revokeTableTokens(
        restaurantA.id,
        testTable.id,
        restaurantStaffA.id,
      );
      expect(revokeResult.revokedCount).toBeGreaterThanOrEqual(1);

      const status = await qrService.getTableQrStatus(restaurantA.id, testTable.id);
      expect(status.hasActiveToken).toBe(false);
      expect(status.activeTokenHash).toBeNull();
    });

    it('rejects QR validation when table is marked out of service (TABLE_INACTIVE)', async () => {
      const activeQr = await qrService.generateTableQrToken(
        restaurantA.id,
        testTable.id,
        90,
        restaurantStaffA.id,
      );

      await restaurantsService.updateTableStatus(
        restaurantA.id,
        testTable.id,
        restaurantOwnerA.id,
        false,
      );

      try {
        await expect(qrService.validateQrToken(activeQr.token)).rejects.toThrow(
          ConflictException,
        );
      } finally {
        await restaurantsService.updateTableStatus(
          restaurantA.id,
          testTable.id,
          restaurantOwnerA.id,
          true,
        );
      }
    });

    it('rejects QR validation when restaurant is suspended or closed', async () => {
      const activeQr = await qrService.generateTableQrToken(
        restaurantA.id,
        testTable.id,
        90,
        restaurantStaffA.id,
      );

      await prisma.restaurant.update({
        where: { id: restaurantA.id },
        data: { isAcceptingOrders: false },
      });

      try {
        await expect(qrService.validateQrToken(activeQr.token)).rejects.toThrow(
          ConflictException,
        );
      } finally {
        await prisma.restaurant.update({
          where: { id: restaurantA.id },
          data: { isAcceptingOrders: true, status: RestaurantStatus.ACTIVE },
        });
      }
    });
  });

  // =========================================================================
  // TASK 3: MULTI-RESTAURANT MIXED FULFILMENT CHECKOUT
  // =========================================================================
  describe('Task 3 — Multi-Restaurant Mixed Fulfilment Checkout & Creation', () => {
    let dineInTableA: any;
    let dineInQrToken: string;

    beforeAll(async () => {
      dineInTableA = await restaurantsService.createTable(
        restaurantA.id,
        restaurantOwnerA.id,
        {
          tableNumber: 'DINE-MIX-01',
          seatingCapacity: 4,
          sectionName: 'Terrace',
          isActive: true,
        },
      );

      const qrRes = await qrService.generateTableQrToken(
        restaurantA.id,
        dineInTableA.id,
        90,
        restaurantStaffA.id,
      );
      dineInQrToken = qrRes.token;
    });

    it('validates multi-restaurant cart with mixed fulfilment modes against backend cart service', async () => {
      const cartValidation = await cartService.validateCart(customerUser.id, {
        childOrders: [
          {
            restaurantId: restaurantA.id,
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: dineInTableA.id,
            qrToken: dineInQrToken,
            items: [
              {
                menuItemId: menuItemA1.id,
                quantity: 2,
              },
            ],
          },
          {
            restaurantId: restaurantB.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [
              {
                menuItemId: menuItemB1.id,
                quantity: 1,
              },
            ],
          },
          {
            restaurantId: restaurantC.id,
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: customerAddressInside.id,
            items: [
              {
                menuItemId: menuItemC1.id,
                quantity: 1,
              },
            ],
          },
        ],
      });

      expect(cartValidation.isValid).toBe(true);
      expect(cartValidation.breakdown.restaurants.length).toBe(3);

      const restA = cartValidation.breakdown.restaurants.find(
        (r) => r.restaurantId === restaurantA.id,
      );
      expect(restA).toBeDefined();
      expect(restA?.fulfilmentType).toBe(FulfilmentType.DINE_IN);
      expect(restA?.deliveryFeePaise).toBe(0);

      const restB = cartValidation.breakdown.restaurants.find(
        (r) => r.restaurantId === restaurantB.id,
      );
      expect(restB).toBeDefined();
      expect(restB?.fulfilmentType).toBe(FulfilmentType.TAKEAWAY);
      expect(restB?.deliveryFeePaise).toBe(0);

      const restC = cartValidation.breakdown.restaurants.find(
        (r) => r.restaurantId === restaurantC.id,
      );
      expect(restC).toBeDefined();
      expect(restC?.fulfilmentType).toBe(FulfilmentType.DELIVERY);
      expect(restC?.deliveryFeePaise).toBe(4000); // ₹40 delivery fee
    });

    it('creates multi-restaurant checkout with mixed fulfilment and links tables, pickup codes, and delivery addresses', async () => {
      const idempotencyKey = `p7_mixed_checkout_${Date.now()}`;

      const checkout = await checkoutService.createCheckout(
        customerUser.id,
        {
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          channel: OrderingChannel.DIRECT_API,
          childOrders: [
            {
              restaurantId: restaurantA.id,
              fulfilmentType: FulfilmentType.DINE_IN,
              tableId: dineInTableA.id,
              qrToken: dineInQrToken,
              items: [{ menuItemId: menuItemA1.id, quantity: 2 }],
            },
            {
              restaurantId: restaurantB.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: menuItemB1.id, quantity: 1 }],
            },
            {
              restaurantId: restaurantC.id,
              fulfilmentType: FulfilmentType.DELIVERY,
              addressId: customerAddressInside.id,
              items: [{ menuItemId: menuItemC1.id, quantity: 1 }],
            },
          ],
        },
        idempotencyKey,
      );

      expect(checkout).toBeDefined();
      expect(checkout.paymentStatus).toBe(PaymentStatus.PENDING);
      expect(checkout.orders.length).toBe(3);

      // Verify Child 1: Dine-In
      const orderA = checkout.orders.find((o) => o.restaurantId === restaurantA.id);
      expect(orderA).toBeDefined();
      expect(orderA?.fulfilmentType).toBe(FulfilmentType.DINE_IN);
      expect(orderA?.tableId).toBe(dineInTableA.id);
      expect(orderA?.status).toBe(OrderStatus.PLACED);

      // Verify Child 2: Takeaway
      const orderB = checkout.orders.find((o) => o.restaurantId === restaurantB.id);
      expect(orderB).toBeDefined();
      expect(orderB?.fulfilmentType).toBe(FulfilmentType.TAKEAWAY);
      expect(orderB?.pickupCode).toBeDefined();
      expect(orderB?.pickupCode?.length).toBeGreaterThanOrEqual(4);
      expect(orderB?.status).toBe(OrderStatus.PLACED);

      // Verify Child 3: Delivery
      const orderC = checkout.orders.find((o) => o.restaurantId === restaurantC.id);
      expect(orderC).toBeDefined();
      expect(orderC?.fulfilmentType).toBe(FulfilmentType.DELIVERY);
      expect(orderC?.status).toBe(OrderStatus.PLACED);

      // Verify delivery detail stamped in DB
      const deliveryRecord = await prisma.deliveryDetail.findUnique({
        where: { orderId: orderC?.id },
      });
      expect(deliveryRecord).toBeDefined();
      expect(deliveryRecord?.addressId).toBe(customerAddressInside.id);

      // Confirm payment to activate orders
      const paymentOrder = await prisma.payment.findUnique({
        where: { checkoutId: checkout.id },
      });
      expect(paymentOrder).toBeDefined();

      const webhookPayload = JSON.stringify({
        id: `evt_p7_${Date.now()}`,
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: `pay_p7_${Date.now()}`,
              order_id: paymentOrder?.gatewayOrderId,
              amount: paymentOrder?.amountPaise,
              status: 'captured',
            },
          },
        },
      });

      await paymentsService.processWebhook(webhookPayload, 'dummy_sig');

      const confirmedCheckout = await prisma.checkout.findUnique({
        where: { id: checkout.id },
        include: { orders: true, payment: true },
      });
      expect(confirmedCheckout?.status).toBe(CheckoutStatus.CONFIRMED);
      expect(confirmedCheckout?.payment?.status).toBe(PaymentStatus.CAPTURED);
    });
  });

  // =========================================================================
  // TASK 4: AUTHORITATIVE FULFILMENT LIFECYCLE & STATE MACHINE
  // =========================================================================
  describe('Task 4 — Fulfilment State Machine Transitions & Customer Cancellation Rules', () => {
    let dineInOrder: any;
    let takeawayOrder: any;
    let deliveryOrder: any;
    let tableForLifecycle: any;

    beforeAll(async () => {
      tableForLifecycle = await restaurantsService.createTable(
        restaurantA.id,
        restaurantOwnerA.id,
        {
          tableNumber: 'LIFECYCLE-01',
          seatingCapacity: 4,
          sectionName: 'Center',
        },
      );

      // Create Dine-In Order
      dineInOrder = await prisma.order.create({
        data: {
          orderNumber: `ORD-DINE-${Date.now()}`,
          checkoutId: testParentCheckout.id,
          userId: customerUser.id,
          restaurantId: restaurantA.id,
          fulfilmentType: FulfilmentType.DINE_IN,
          tableId: tableForLifecycle.id,
          status: OrderStatus.PLACED,
          subtotalPaise: 45000,
          totalAmountPaise: 45000,
          items: {
            create: [
              {
                menuItemId: menuItemA1.id,
                itemName: menuItemA1.name,
                unitPricePaise: menuItemA1.basePricePaise,
                quantity: 1,
                totalPricePaise: menuItemA1.basePricePaise,
              },
            ],
          },
        },
      });

      // Create Takeaway Order
      takeawayOrder = await prisma.order.create({
        data: {
          orderNumber: `ORD-TKP-${Date.now()}`,
          checkoutId: testParentCheckout.id,
          userId: customerUser.id,
          restaurantId: restaurantB.id,
          fulfilmentType: FulfilmentType.TAKEAWAY,
          pickupCode: '123456',
          status: OrderStatus.PLACED,
          subtotalPaise: 32000,
          totalAmountPaise: 32000,
          items: {
            create: [
              {
                menuItemId: menuItemB1.id,
                itemName: menuItemB1.name,
                unitPricePaise: menuItemB1.basePricePaise,
                quantity: 1,
                totalPricePaise: menuItemB1.basePricePaise,
              },
            ],
          },
        },
      });

      // Create Delivery Order
      deliveryOrder = await prisma.order.create({
        data: {
          orderNumber: `ORD-DELV-${Date.now()}`,
          checkoutId: testParentCheckout.id,
          userId: customerUser.id,
          restaurantId: restaurantC.id,
          fulfilmentType: FulfilmentType.DELIVERY,
          status: OrderStatus.PLACED,
          subtotalPaise: 48000,
          deliveryFeePaise: 4000,
          totalAmountPaise: 52000,
          deliveryDetail: {
            create: {
              addressId: customerAddressInside.id,
            },
          },
          items: {
            create: [
              {
                menuItemId: menuItemC1.id,
                itemName: menuItemC1.name,
                unitPricePaise: menuItemC1.basePricePaise,
                quantity: 1,
                totalPricePaise: menuItemC1.basePricePaise,
              },
            ],
          },
        },
      });
    });

    it('advances Dine-In order through full lifecycle: PLACED -> ACCEPTED -> PREPARING -> READY -> SERVED -> FULFILLED', async () => {
      // 1. Accept
      const accepted = await ordersService.acceptOrder(
        restaurantA.id,
        dineInOrder.id,
        restaurantStaffA.id,
        { estimatedReadyMinutes: 15 },
      );
      expect(accepted.status).toBe(OrderStatus.ACCEPTED);
      expect(accepted.estimatedReadyAt).toBeDefined();

      // 2. Start Preparing
      const preparing = await ordersService.updateRestaurantOrderStatus(
        restaurantA.id,
        dineInOrder.id,
        restaurantStaffA.id,
        OrderStatus.PREPARING,
      );
      expect(preparing.status).toBe(OrderStatus.PREPARING);

      // 3. Ready for Pickup / Table Service
      const ready = await ordersService.updateRestaurantOrderStatus(
        restaurantA.id,
        dineInOrder.id,
        restaurantStaffA.id,
        OrderStatus.READY_FOR_PICKUP,
      );
      expect(ready.status).toBe(OrderStatus.READY_FOR_PICKUP);

      // 4. Served to Table
      const served = await ordersService.updateRestaurantOrderStatus(
        restaurantA.id,
        dineInOrder.id,
        restaurantStaffA.id,
        OrderStatus.SERVED,
      );
      expect(served.status).toBe(OrderStatus.SERVED);

      // 5. Fulfilled / Bill Cleared
      const fulfilled = await ordersService.updateRestaurantOrderStatus(
        restaurantA.id,
        dineInOrder.id,
        restaurantStaffA.id,
        OrderStatus.FULFILLED,
      );
      expect(fulfilled.status).toBe(OrderStatus.FULFILLED);
    });

    it('advances Takeaway order through lifecycle: PLACED -> ACCEPTED -> PREPARING -> READY -> FULFILLED', async () => {
      await ordersService.acceptOrder(restaurantB.id, takeawayOrder.id, restaurantOwnerB.id, {
        estimatedReadyMinutes: 20,
      });

      await ordersService.updateRestaurantOrderStatus(
        restaurantB.id,
        takeawayOrder.id,
        restaurantOwnerB.id,
        OrderStatus.PREPARING,
      );

      await ordersService.updateRestaurantOrderStatus(
        restaurantB.id,
        takeawayOrder.id,
        restaurantOwnerB.id,
        OrderStatus.READY_FOR_PICKUP,
      );

      const fulfilled = await ordersService.updateRestaurantOrderStatus(
        restaurantB.id,
        takeawayOrder.id,
        restaurantOwnerB.id,
        OrderStatus.FULFILLED,
      );
      expect(fulfilled.status).toBe(OrderStatus.FULFILLED);
    });

    it('advances Delivery order with rider assignment and dispatched/delivered timestamps', async () => {
      await ordersService.acceptOrder(restaurantC.id, deliveryOrder.id, restaurantOwnerC.id, {
        estimatedReadyMinutes: 25,
      });

      await ordersService.updateRestaurantOrderStatus(
        restaurantC.id,
        deliveryOrder.id,
        restaurantOwnerC.id,
        OrderStatus.PREPARING,
      );

      await ordersService.updateRestaurantOrderStatus(
        restaurantC.id,
        deliveryOrder.id,
        restaurantOwnerC.id,
        OrderStatus.READY_FOR_PICKUP,
      );

      // Dispatch Delivery: stamp rider name, phone, dispatchedAt
      const dispatched = await ordersService.updateRestaurantOrderStatus(
        restaurantC.id,
        deliveryOrder.id,
        restaurantOwnerC.id,
        OrderStatus.OUT_FOR_DELIVERY,
        undefined,
        {
          riderName: 'Mahesh Sharma',
          riderPhone: '+919876543210',
        },
      );
      expect(dispatched.status).toBe(OrderStatus.OUT_FOR_DELIVERY);

      const dbDelivery = await prisma.deliveryDetail.findUnique({
        where: { orderId: deliveryOrder.id },
      });
      expect(dbDelivery?.riderName).toBe('Mahesh Sharma');
      expect(dbDelivery?.riderPhone).toBe('+919876543210');
      expect(dbDelivery?.dispatchedAt).toBeDefined();

      // Complete Delivery: stamps deliveredAt
      const delivered = await ordersService.updateRestaurantOrderStatus(
        restaurantC.id,
        deliveryOrder.id,
        restaurantOwnerC.id,
        OrderStatus.FULFILLED,
      );
      expect(delivered.status).toBe(OrderStatus.FULFILLED);

      const finalDelivery = await prisma.deliveryDetail.findUnique({
        where: { orderId: deliveryOrder.id },
      });
      expect(finalDelivery?.deliveredAt).toBeDefined();
    });

    it('allows customer cancellation while order is in PLACED state', async () => {
      const cancellableOrder = await prisma.order.create({
        data: {
          orderNumber: `ORD-CANCEL-OK-${Date.now()}`,
          checkoutId: testParentCheckout.id,
          userId: customerUser.id,
          restaurantId: restaurantA.id,
          fulfilmentType: FulfilmentType.TAKEAWAY,
          status: OrderStatus.PLACED,
          subtotalPaise: 45000,
          totalAmountPaise: 45000,
        },
      });

      const cancelled = await ordersService.cancelOrder(
        cancellableOrder.id,
        customerUser.id,
      );
      expect(cancelled.order.status).toBe(OrderStatus.CANCELLED_BY_CUSTOMER);
    });

    it('strictly blocks customer cancellation once restaurant has ACCEPTED the order', async () => {
      const lockedOrder = await prisma.order.create({
        data: {
          orderNumber: `ORD-LOCKED-${Date.now()}`,
          checkoutId: testParentCheckout.id,
          userId: customerUser.id,
          restaurantId: restaurantA.id,
          fulfilmentType: FulfilmentType.TAKEAWAY,
          status: OrderStatus.ACCEPTED, // Already accepted by kitchen
          subtotalPaise: 45000,
          totalAmountPaise: 45000,
        },
      });

      await expect(
        ordersService.cancelOrder(lockedOrder.id, customerUser.id),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // TASK 5: DELIVERY AVAILABILITY, GEOFENCING & PLATFORM RADIUS LIMITS
  // =========================================================================
  describe('Task 5 — Delivery Geofencing & Platform Radius Guardrails', () => {
    it('blocks delivery checkout when restaurant delivery is disabled (restaurantB)', async () => {
      await expect(
        checkoutService.createCheckout(
          customerUser.id,
          {
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            channel: OrderingChannel.DIRECT_API,
            childOrders: [
              {
                restaurantId: restaurantB.id, // isDeliveryEnabled: false
                fulfilmentType: FulfilmentType.DELIVERY,
                addressId: customerAddressInside.id,
                items: [{ menuItemId: menuItemB1.id, quantity: 1 }],
              },
            ],
          },
          `p7_disabled_delivery_${Date.now()}`,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('blocks delivery checkout when customer address is outside delivery radius', async () => {
      // customerAddressOutside is ~18 km away, but restaurantA radius is 6 km
      await expect(
        checkoutService.createCheckout(
          customerUser.id,
          {
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            channel: OrderingChannel.DIRECT_API,
            childOrders: [
              {
                restaurantId: restaurantA.id,
                fulfilmentType: FulfilmentType.DELIVERY,
                addressId: customerAddressOutside.id, // > 6 km
                items: [{ menuItemId: menuItemA1.id, quantity: 1 }],
              },
            ],
          },
          `p7_out_of_radius_${Date.now()}`,
        ),
      ).rejects.toThrow();
    });

    it('cart validation flags out-of-radius delivery address with clear error details', async () => {
      const res = await cartService.validateCart(customerUser.id, {
        childOrders: [
          {
            restaurantId: restaurantA.id,
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: customerAddressOutside.id,
            items: [
              {
                menuItemId: menuItemA1.id,
                quantity: 1,
              },
            ],
          },
        ],
      });

      expect(res.isValid).toBe(false);
      expect(res.errors.some((e) => e.includes('exceeding maximum delivery radius'))).toBe(true);
    });

    it('enforces platform maximum delivery radius cap on restaurant profile update', async () => {
      // Platform max radius is 15 km in configService
      await expect(
        restaurantsService.updateProfile(
          restaurantA.id,
          restaurantOwnerA.id,
          {
            maxDeliveryRadiusKm: 25.0, // Exceeds platform cap of 15 km
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('enforces platform maximum delivery fee cap on restaurant profile update', async () => {
      // Platform max fee is 25000 paise (₹250) in configService
      await expect(
        restaurantsService.updateProfile(
          restaurantA.id,
          restaurantOwnerA.id,
          {
            deliveryFeePaise: 30000, // ₹300 exceeds max allowed fee
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // TASK 6: PUBLIC ORDER TRACKING ENDPOINT
  // =========================================================================
  describe('Task 6 — Public Order Tracking Endpoint (Privacy & Status Stepper)', () => {
    let trackingOrder: any;

    beforeAll(async () => {
      trackingOrder = await prisma.order.create({
        data: {
          orderNumber: `ORD-TRACK-${Date.now()}`,
          checkoutId: testParentCheckout.id,
          userId: customerUser.id,
          restaurantId: restaurantC.id,
          fulfilmentType: FulfilmentType.DELIVERY,
          status: OrderStatus.OUT_FOR_DELIVERY,
          subtotalPaise: 48000,
          totalAmountPaise: 52000,
          deliveryDetail: {
            create: {
              addressId: customerAddressInside.id,
              riderName: 'Vijay Varma',
              riderPhone: '+919876543211',
              dispatchedAt: new Date(),
            },
          },
          items: {
            create: [
              {
                menuItemId: menuItemC1.id,
                itemName: menuItemC1.name,
                unitPricePaise: menuItemC1.basePricePaise,
                quantity: 2,
                totalPricePaise: menuItemC1.basePricePaise * 2,
              },
            ],
          },
        },
      });
    });

    it('returns real-time order status, restaurant info, and rider details without leaking customer PII', async () => {
      const tracking = await ordersService.getPublicOrderTracking(trackingOrder.orderNumber);

      expect(tracking).toBeDefined();
      expect(tracking.orderNumber).toBe(trackingOrder.orderNumber);
      expect(tracking.status).toBe(OrderStatus.OUT_FOR_DELIVERY);
      expect(tracking.fulfilmentType).toBe(FulfilmentType.DELIVERY);
      expect(tracking.restaurant.name).toContain('Tokyo Ramen Bar');
      expect(tracking.items.length).toBe(1);
      expect(tracking.items[0].itemName).toBe('Tonkotsu Ramen Bowl');
      expect(tracking.items[0].quantity).toBe(2);

      // Rider details present
      expect(tracking.deliveryDetail).toBeDefined();
      expect(tracking.deliveryDetail?.riderName).toBe('Vijay Varma');
      expect(tracking.deliveryDetail?.riderPhone).toBe('+919876543211');

      // Sensitive fields MUST NOT be exposed
      expect((tracking as any).userId).toBeUndefined();
      expect((tracking as any).user).toBeUndefined();
      expect((tracking as any).customerPhone).toBeUndefined();
    });

    it('throws NotFoundException for non-existent order number', async () => {
      await expect(
        ordersService.getPublicOrderTracking('ORD-NON-EXISTENT-999'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // =========================================================================
  // TASK 7: MULTI-TENANT ISOLATION & ACCESS CONTROL
  // =========================================================================
  describe('Task 7 — Multi-Tenant Isolation & Table Access Controls', () => {
    it('blocks staff from Restaurant A from accepting orders belonging to Restaurant B', async () => {
      const orderB = await prisma.order.create({
        data: {
          orderNumber: `ORD-ISOLATE-${Date.now()}`,
          checkoutId: testParentCheckout.id,
          userId: customerUser.id,
          restaurantId: restaurantB.id,
          fulfilmentType: FulfilmentType.TAKEAWAY,
          status: OrderStatus.PLACED,
          subtotalPaise: 32000,
          totalAmountPaise: 32000,
        },
      });

      // Staff of Rest A attempts to accept Rest B order scoped to Rest A -> NotFoundException
      await expect(
        ordersService.acceptOrder(
          restaurantA.id,
          orderB.id,
          restaurantStaffA.id,
        ),
      ).rejects.toThrow(NotFoundException);

      // Staff of Rest A attempts cash collection on Rest B order -> ForbiddenException
      await expect(
        ordersService.recordCashCollection(
          orderB.id,
          restaurantStaffA.id,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks checkout using Table from Restaurant A for Restaurant B', async () => {
      const tableA = await prisma.restaurantTable.findFirst({
        where: { restaurantId: restaurantA.id },
      });

      await expect(
        checkoutService.createCheckout(
          customerUser.id,
          {
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            channel: OrderingChannel.DIRECT_API,
            childOrders: [
              {
                restaurantId: restaurantB.id,
                fulfilmentType: FulfilmentType.DINE_IN,
                tableId: tableA?.id, // Belongs to Restaurant A!
                items: [{ menuItemId: menuItemB1.id, quantity: 1 }],
              },
            ],
          },
          `p7_cross_table_attack_${Date.now()}`,
        ),
      ).rejects.toThrow();
    });

    it('blocks customer from modifying table records or generating QR codes', async () => {
      const tableA = await prisma.restaurantTable.findFirst({
        where: { restaurantId: restaurantA.id },
      });

      await expect(
        restaurantsService.updateTable(
          restaurantA.id,
          tableA!.id,
          customerUser.id, // Regular customer!
          { seatingCapacity: 10 },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
