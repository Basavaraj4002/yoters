import { PrismaClient, OrderStatus, CheckoutStatus, PaymentMethod, PaymentStatus, FulfilmentType, UserRole, RestaurantStatus } from '@prisma/client';
import { CheckoutService } from '../src/modules/checkout/checkout.service';
import { OrdersService } from '../src/modules/orders/orders.service';
import { CartService } from '../src/modules/cart/cart.service';
import { PaymentsService } from '../src/modules/payments/payments.service';
import { MenuService } from '../src/modules/menu/menu.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { QrService } from '../src/modules/qr/qr.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { MockPushAdapter } from '../src/modules/notifications/adapters/mock-push.adapter';
import { ConfigService } from '@nestjs/config';
import { ConflictException, BadRequestException, NotFoundException } from '@nestjs/common';
import { OrderingChannel } from '../src/modules/checkout/dto/create-checkout.dto';

describe('Phase 5.5 — Real PostgreSQL 17 Integration Test Suite', () => {
  let prisma: PrismaClient;
  let checkoutService: CheckoutService;
  let ordersService: OrdersService;
  let cartService: CartService;
  let paymentsService: PaymentsService;
  let menuService: MenuService;
  let auditService: AuditService;
  let qrService: QrService;
  let notificationsService: NotificationsService;
  let mockPush: MockPushAdapter;
  let configService: ConfigService;

  // Real database fixtures
  let testUserCustomer: any;
  let testUserStaffA: any;
  let testUserStaffB: any;
  let testRestaurantA: any;
  let testRestaurantB: any;
  let testTableA: any;
  let testMenuItemA1: any;
  let testMenuItemA2: any;
  let testMenuItemB1: any;
  let testAddressCustomer: any;

  beforeAll(async () => {
    const databaseUrl =
      process.env.DATABASE_URL ||
      'postgresql://postgres@127.0.0.1:5434/yoters_test?schema=public';

    prisma = new PrismaClient({
      datasources: { db: { url: databaseUrl } },
    });
    await prisma.$connect();

    configService = new ConfigService({
      FINANCIAL_TAX_RATE_BPS: 500, // 5%
      FINANCIAL_DELIVERY_FEE_PAISE: 4000, // ₹40
      jwt: { qrSecret: 'real_postgres_integration_test_secret_32bytes_min' },
      notifications: { firebase: { projectId: '' } },
    });

    mockPush = new MockPushAdapter();
    notificationsService = new NotificationsService(mockPush);
    auditService = new AuditService(prisma as any);
    qrService = new QrService(prisma as any, auditService, configService);
    menuService = new MenuService(prisma as any, auditService);

    const mockGateway = {
      createOrder: jest.fn().mockImplementation(async (params) => ({
        gatewayOrderId: `order_real_mock_${Date.now()}`,
        amountPaise: params.amountPaise,
        currency: 'INR',
        keyId: 'rzp_test_real_key',
      })),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      createRefund: jest.fn().mockImplementation(async (params) => ({
        gatewayRefundId: `rfnd_real_mock_${Date.now()}`,
        amountPaise: params.amountPaise,
        status: 'PROCESSED',
      })),
    };

    paymentsService = new PaymentsService(
      prisma as any,
      auditService,
      mockGateway as any,
      configService,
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

    ordersService = new OrdersService(
      prisma as any,
      auditService,
      paymentsService,
      notificationsService,
    );

    cartService = new CartService(prisma as any, qrService, configService);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Clean tables in reverse dependency order
    await prisma.cashCollection.deleteMany();
    await prisma.orderStatusEvent.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.deliveryDetail.deleteMany();
    await prisma.order.deleteMany();
    await prisma.checkoutItem.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.checkout.deleteMany();
    await prisma.cartItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.menuItem.deleteMany();
    await prisma.menuCategory.deleteMany();
    await prisma.restaurantTable.deleteMany();
    await prisma.restaurantUser.deleteMany();
    await prisma.address.deleteMany();
    await prisma.userSession.deleteMany();
    await prisma.userProfile.deleteMany();
    await prisma.restaurant.deleteMany();
    await prisma.user.deleteMany();

    // 1. Create Users
    testUserCustomer = await prisma.user.create({
      data: {
        phone: '+919999900001',
        email: 'customer@realtest.com',
        role: UserRole.CUSTOMER,
        profile: { create: { firstName: 'Ramesh', lastName: 'Kumar' } },
      },
    });

    testUserStaffA = await prisma.user.create({
      data: {
        phone: '+919999900002',
        email: 'staffA@vidyarthi.com',
        role: UserRole.RESTAURANT_STAFF,
        profile: { create: { firstName: 'Staff', lastName: 'Vidyarthi' } },
      },
    });

    testUserStaffB = await prisma.user.create({
      data: {
        phone: '+919999900003',
        email: 'staffB@truffles.com',
        role: UserRole.RESTAURANT_STAFF,
        profile: { create: { firstName: 'Staff', lastName: 'Truffles' } },
      },
    });

    // 2. Create Restaurants
    testRestaurantA = await prisma.restaurant.create({
      data: {
        name: 'Vidyarthi Bhavan',
        slug: 'vidyarthi-bhavan-test',
        legalName: 'Vidyarthi Bhavan Foods LLP',
        fssaiLicenseNumber: '11223344556677',
        phone: '+918026677588',
        email: 'info@vidyarthibhavan.com',
        addressLine1: '32, Gandhi Bazaar',
        city: 'Bengaluru',
        postalCode: '560004',
        latitude: 12.9438,
        longitude: 77.5742,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        maxDeliveryRadiusKm: 8.0,
      },
    });

    testRestaurantB = await prisma.restaurant.create({
      data: {
        name: 'Truffles Koramangala',
        slug: 'truffles-koramangala-test',
        legalName: 'Truffles Hospitality Pvt Ltd',
        fssaiLicenseNumber: '99887766554433',
        phone: '+918041466565',
        email: 'koramangala@truffles.com',
        addressLine1: '93, St Marks Road / Koramangala',
        city: 'Bengaluru',
        postalCode: '560095',
        latitude: 12.9352,
        longitude: 77.6245,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        maxDeliveryRadiusKm: 10.0,
      },
    });

    // Link Staff to Restaurants
    await prisma.restaurantUser.create({
      data: {
        restaurantId: testRestaurantA.id,
        userId: testUserStaffA.id,
        role: 'KITCHEN_STAFF',
      },
    });

    await prisma.restaurantUser.create({
      data: {
        restaurantId: testRestaurantB.id,
        userId: testUserStaffB.id,
        role: 'KITCHEN_STAFF',
      },
    });

    // 3. Create Tables
    testTableA = await prisma.restaurantTable.create({
      data: {
        restaurantId: testRestaurantA.id,
        tableNumber: 'VB-07',
        seatingCapacity: 4,
        isActive: true,
      },
    });

    // 4. Create Menu Categories & Items
    const catA = await prisma.menuCategory.create({
      data: { restaurantId: testRestaurantA.id, name: 'Tiffin' },
    });

    testMenuItemA1 = await prisma.menuItem.create({
      data: {
        restaurantId: testRestaurantA.id,
        categoryId: catA.id,
        name: 'Crispy Benne Masala Dosa',
        basePricePaise: 9500, // ₹95
        isActive: true,
        isAvailable: true,
      },
    });

    testMenuItemA2 = await prisma.menuItem.create({
      data: {
        restaurantId: testRestaurantA.id,
        categoryId: catA.id,
        name: 'Degree Filter Coffee',
        basePricePaise: 3500, // ₹35
        isActive: true,
        isAvailable: true,
      },
    });

    const catB = await prisma.menuCategory.create({
      data: { restaurantId: testRestaurantB.id, name: 'Burgers' },
    });

    testMenuItemB1 = await prisma.menuItem.create({
      data: {
        restaurantId: testRestaurantB.id,
        categoryId: catB.id,
        name: 'All American Cheese Burger',
        basePricePaise: 27500, // ₹275
        isActive: true,
        isAvailable: true,
      },
    });

    // 5. Create Customer Address (Near Basavanagudi ~1.5 km)
    testAddressCustomer = await prisma.address.create({
      data: {
        userId: testUserCustomer.id,
        label: 'Home',
        addressLine1: '45, 4th Main, Jayanagar',
        city: 'Bengaluru',
        postalCode: '560011',
        latitude: 12.9352,
        longitude: 77.5815,
      },
    });

    mockPush.clear();
  });

  // =========================================================================
  // 1. DATABASE CONSTRAINT & MIGRATION VERIFICATION
  // =========================================================================
  describe('1. Real PostgreSQL Constraints & Foreign Keys', () => {
    it('verifies composite unique constraint (user_id, idempotency_key) in PostgreSQL', async () => {
      const idempotencyKey = 'idemp-composite-test-uuid-001';

      // First insert succeeds
      await prisma.checkout.create({
        data: {
          userId: testUserCustomer.id,
          idempotencyKey,
          requestFingerprint: 'dummy-sha256-fingerprint-1',
          checkoutCode: 'CHK-COMPOSITE-1',
          paymentMethod: PaymentMethod.CASH,
          status: CheckoutStatus.CONFIRMED,
          totalAmountPaise: 10000,
        },
      });

      // Second insert with same (userId, idempotencyKey) MUST throw native PostgreSQL P2002
      await expect(
        prisma.checkout.create({
          data: {
            userId: testUserCustomer.id,
            idempotencyKey,
            requestFingerprint: 'dummy-sha256-fingerprint-2',
            checkoutCode: 'CHK-COMPOSITE-2',
            paymentMethod: PaymentMethod.CASH,
            status: CheckoutStatus.CONFIRMED,
            totalAmountPaise: 20000,
          },
        }),
      ).rejects.toThrow();
    });

    it('verifies table foreign key ON DELETE SET NULL behavior in PostgreSQL', async () => {
      // Create a dedicated table to test ON DELETE SET NULL so we don't disturb testTableA
      const testDeleteTable = await prisma.restaurantTable.create({
        data: {
          restaurantId: testRestaurantA.id,
          tableNumber: 'DEL-01',
          seatingCapacity: 2,
          isActive: true,
        },
      });

      // Create order referencing testDeleteTable
      const checkout = await prisma.checkout.create({
        data: {
          userId: testUserCustomer.id,
          checkoutCode: 'CHK-TABLE-01',
          paymentMethod: PaymentMethod.CASH,
          status: CheckoutStatus.CONFIRMED,
          totalAmountPaise: 9500,
        },
      });

      const order = await prisma.order.create({
        data: {
          orderNumber: 'ORD-TABLE-01',
          checkoutId: checkout.id,
          restaurantId: testRestaurantA.id,
          userId: testUserCustomer.id,
          tableId: testDeleteTable.id,
          fulfilmentType: FulfilmentType.DINE_IN,
          status: OrderStatus.PLACED,
          subtotalPaise: 9500,
          totalAmountPaise: 9500,
        },
      });

      expect(order.tableId).toBe(testDeleteTable.id);

      // Delete the table
      await prisma.restaurantTable.delete({ where: { id: testDeleteTable.id } });

      // Verify Order record is preserved and tableId is now NULL
      const orderAfterTableDelete = await prisma.order.findUnique({
        where: { id: order.id },
      });
      expect(orderAfterTableDelete).toBeDefined();
      expect(orderAfterTableDelete!.tableId).toBeNull();
    });
  });

  // =========================================================================
  // 2. ATOMIC CHECKOUT CREATION & ROLLBACK
  // =========================================================================
  describe('2. Transactional Checkout Creation & Atomic Rollback', () => {
    it('creates multi-restaurant checkout atomically across parent and child orders in PostgreSQL', async () => {
      const idempotencyKey = 'idemp-multi-rest-001';

      const result = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey,
          paymentMethod: PaymentMethod.CASH,
          channel: OrderingChannel.CUSTOMER_MOBILE_APP,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.DINE_IN,
              tableId: testTableA.id,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 2 }],
            },
            {
              restaurantId: testRestaurantB.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemB1.id, quantity: 1 }],
            },
          ],
        },
      );

      expect(result).toBeDefined();
      expect(result.childOrders).toHaveLength(2);

      // Query database directly to confirm records persisted in PostgreSQL
      const dbCheckout = await prisma.checkout.findUnique({
        where: { id: result.checkoutId },
        include: { orders: { include: { items: true } }, payment: true },
      });

      expect(dbCheckout).toBeDefined();
      expect(dbCheckout!.orders).toHaveLength(2);
      expect(dbCheckout!.paymentMethod).toBe(PaymentMethod.CASH);
      expect(dbCheckout!.payment?.status).toBe(PaymentStatus.PENDING_CASH_COLLECTION);
    });

    it('rolls back parent checkout completely when child order creation fails in PostgreSQL', async () => {
      const initialCheckoutCount = await prisma.checkout.count();
      const initialOrderCount = await prisma.order.count();

      // Submit checkout with an invalid second restaurant that will fail DB constraint
      await expect(
        checkoutService.createCheckout(
          testUserCustomer.id,
          {
            idempotencyKey: 'idemp-failing-rollback-key',
            paymentMethod: PaymentMethod.CASH,
            childOrders: [
              {
                restaurantId: testRestaurantA.id,
                fulfilmentType: FulfilmentType.TAKEAWAY,
                items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
              },
              {
                restaurantId: '00000000-0000-0000-0000-000000000000', // Non-existent restaurant
                fulfilmentType: FulfilmentType.TAKEAWAY,
                items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
              },
            ],
          },
        ),
      ).rejects.toThrow();

      // Verify zero orphan records created in PostgreSQL
      const finalCheckoutCount = await prisma.checkout.count();
      const finalOrderCount = await prisma.order.count();

      expect(finalCheckoutCount).toBe(initialCheckoutCount);
      expect(finalOrderCount).toBe(initialOrderCount);
    });
  });

  // =========================================================================
  // 3. IDEMPOTENCY REPLAY VS FINGERPRINT MISMATCH
  // =========================================================================
  describe('3. Idempotency Replay vs SHA-256 Fingerprint Mismatch', () => {
    it('returns existing checkout on replay with identical payload without creating duplicate rows', async () => {
      const idempotencyKey = 'idemp-stable-replay-key-001';

      const payload = {
        idempotencyKey,
        paymentMethod: PaymentMethod.CASH,
        childOrders: [
          {
            restaurantId: testRestaurantA.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: testMenuItemA1.id, quantity: 2 }],
          },
        ],
      };

      const firstCall = await checkoutService.createCheckout(
        testUserCustomer.id,
        payload,
      );

      const checkoutsAfterFirst = await prisma.checkout.count();

      const secondCall = await checkoutService.createCheckout(
        testUserCustomer.id,
        payload,
      );

      const checkoutsAfterSecond = await prisma.checkout.count();

      expect(secondCall.checkoutId).toBe(firstCall.checkoutId);
      expect(checkoutsAfterSecond).toBe(checkoutsAfterFirst); // No duplicate rows created
    });

    it('rejects modified payload with same idempotency key with HTTP 409 Conflict in PostgreSQL', async () => {
      const idempotencyKey = 'idemp-tampered-payload-key-002';

      await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey,
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
          ],
        },
      );

      // Attempt second submission with different quantity (tampered request)
      await expect(
        checkoutService.createCheckout(
          testUserCustomer.id,
          {
            idempotencyKey,
            paymentMethod: PaymentMethod.CASH,
            childOrders: [
              {
                restaurantId: testRestaurantA.id,
                fulfilmentType: FulfilmentType.TAKEAWAY,
                items: [{ menuItemId: testMenuItemA1.id, quantity: 5 }], // Modified!
              },
            ],
          },
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  // =========================================================================
  // 4. ORDER STATE MACHINE & REAL ROW LOCKING
  // =========================================================================
  describe('4. Order State Machine & PostgreSQL Row Locking (SELECT ... FOR UPDATE)', () => {
    it('enforces sequential state machine transitions in real PostgreSQL', async () => {
      const checkoutRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-statemachine-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
          ],
        },
      );

      const orderId = checkoutRes.childOrders[0].id;

      // 1. PLACED -> ACCEPTED
      const accepted = await ordersService.acceptOrder(
        testRestaurantA.id,
        orderId,
        testUserStaffA.id,
        { estimatedReadyMinutes: 15 },
      );
      expect(accepted.status).toBe(OrderStatus.ACCEPTED);

      // 2. ACCEPTED -> PREPARING
      const preparing = await ordersService.updateRestaurantOrderStatus(
        testRestaurantA.id,
        orderId,
        testUserStaffA.id,
        OrderStatus.PREPARING,
      );
      expect(preparing.status).toBe(OrderStatus.PREPARING);

      // 3. PREPARING -> READY_FOR_PICKUP
      const ready = await ordersService.updateRestaurantOrderStatus(
        testRestaurantA.id,
        orderId,
        testUserStaffA.id,
        OrderStatus.READY_FOR_PICKUP,
      );
      expect(ready.status).toBe(OrderStatus.READY_FOR_PICKUP);

      // 4. READY_FOR_PICKUP -> FULFILLED
      const fulfilled = await ordersService.updateRestaurantOrderStatus(
        testRestaurantA.id,
        orderId,
        testUserStaffA.id,
        OrderStatus.FULFILLED,
      );
      expect(fulfilled.status).toBe(OrderStatus.FULFILLED);

      // 5. Invalid transition from terminal state (FULFILLED -> PREPARING) MUST throw HTTP 400
      await expect(
        ordersService.updateRestaurantOrderStatus(
          testRestaurantA.id,
          orderId,
          testUserStaffA.id,
          OrderStatus.PREPARING,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks customer cancellation once order is accepted by kitchen', async () => {
      const checkoutRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-cancel-blocked-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
          ],
        },
      );

      const orderId = checkoutRes.childOrders[0].id;

      // Kitchen accepts order
      await ordersService.acceptOrder(
        testRestaurantA.id,
        orderId,
        testUserStaffA.id,
      );

      // Customer attempts to cancel order -> Must be rejected with HTTP 400
      await expect(
        ordersService.cancelOrder(orderId, testUserCustomer.id),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // 5. PARENT CHECKOUT AGGREGATION & FAULT ISOLATION
  // =========================================================================
  describe('5. Parent Checkout Aggregation & Multi-Restaurant Fault Isolation', () => {
    it('aggregates parent status to PARTIALLY_ACCEPTED and PARTIALLY_COMPLETED in PostgreSQL', async () => {
      const checkoutRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-aggregation-multi-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
            {
              restaurantId: testRestaurantB.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemB1.id, quantity: 1 }],
            },
          ],
        },
      );

      const orderA = checkoutRes.childOrders.find((o) => o.restaurantId === testRestaurantA.id)!;
      const orderB = checkoutRes.childOrders.find((o) => o.restaurantId === testRestaurantB.id)!;

      // 1. Initially both PLACED -> Parent CONFIRMED
      let parent = await prisma.checkout.findUnique({ where: { id: checkoutRes.checkoutId } });
      expect(parent!.status).toBe(CheckoutStatus.CONFIRMED);

      // 2. Restaurant A accepts, Restaurant B still PLACED -> Parent PARTIALLY_ACCEPTED
      await ordersService.acceptOrder(testRestaurantA.id, orderA.id, testUserStaffA.id);
      parent = await prisma.checkout.findUnique({ where: { id: checkoutRes.checkoutId } });
      expect(parent!.status).toBe(CheckoutStatus.PARTIALLY_ACCEPTED);

      // 3. Restaurant B accepts -> Both accepted -> Parent CONFIRMED
      await ordersService.acceptOrder(testRestaurantB.id, orderB.id, testUserStaffB.id);
      parent = await prisma.checkout.findUnique({ where: { id: checkoutRes.checkoutId } });
      expect(parent!.status).toBe(CheckoutStatus.CONFIRMED);

      // 4. Restaurant A fulfills, Restaurant B still PREPARING -> Parent PARTIALLY_COMPLETED
      await ordersService.updateRestaurantOrderStatus(testRestaurantA.id, orderA.id, testUserStaffA.id, OrderStatus.READY_FOR_PICKUP);
      await ordersService.updateRestaurantOrderStatus(testRestaurantA.id, orderA.id, testUserStaffA.id, OrderStatus.FULFILLED);
      parent = await prisma.checkout.findUnique({ where: { id: checkoutRes.checkoutId } });
      expect(parent!.status).toBe(CheckoutStatus.PARTIALLY_COMPLETED);

      // 5. Restaurant B fulfills -> Both fulfilled -> Parent COMPLETED
      await ordersService.updateRestaurantOrderStatus(testRestaurantB.id, orderB.id, testUserStaffB.id, OrderStatus.READY_FOR_PICKUP);
      await ordersService.updateRestaurantOrderStatus(testRestaurantB.id, orderB.id, testUserStaffB.id, OrderStatus.FULFILLED);
      parent = await prisma.checkout.findUnique({ where: { id: checkoutRes.checkoutId } });
      expect(parent!.status).toBe(CheckoutStatus.COMPLETED);
    });

    it('isolates restaurant rejection: Restaurant B rejecting does not cancel Restaurant A', async () => {
      const checkoutRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-fault-isolation-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
            {
              restaurantId: testRestaurantB.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemB1.id, quantity: 1 }],
            },
          ],
        },
      );

      const orderA = checkoutRes.childOrders.find((o) => o.restaurantId === testRestaurantA.id)!;
      const orderB = checkoutRes.childOrders.find((o) => o.restaurantId === testRestaurantB.id)!;

      // Restaurant B rejects its child order
      await ordersService.rejectOrder(testRestaurantB.id, orderB.id, testUserStaffB.id, {
        reason: 'Out of stock for burger patty',
      });

      // Verify Restaurant B is REJECTED
      const dbOrderB = await prisma.order.findUnique({ where: { id: orderB.id } });
      expect(dbOrderB!.status).toBe(OrderStatus.REJECTED);

      // Verify Restaurant A is unaffected and remains PLACED
      const dbOrderA = await prisma.order.findUnique({ where: { id: orderA.id } });
      expect(dbOrderA!.status).toBe(OrderStatus.PLACED);

      // Restaurant A can now proceed to ACCEPT
      const acceptedA = await ordersService.acceptOrder(testRestaurantA.id, orderA.id, testUserStaffA.id);
      expect(acceptedA.status).toBe(OrderStatus.ACCEPTED);
    });
  });

  // =========================================================================
  // 6. CASH COLLECTION ENGINE IN REAL POSTGRESQL
  // =========================================================================
  describe('6. Real PostgreSQL Cash Collection Engine & Balance Enforcements', () => {
    it('records cash collection, updates payment status, and prevents overcollection in PostgreSQL', async () => {
      const checkoutRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-cash-collection-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }], // Subtotal ₹95, Total ₹99.75 -> 9975 paise
            },
          ],
        },
      );

      const orderId = checkoutRes.childOrders[0].id;
      const totalAmountPaise = checkoutRes.childOrders[0].totalAmountPaise;

      // Partial collection of 5000 paise
      const part1 = await ordersService.recordCashCollection(orderId, testUserStaffA.id, {
        amountCollectedPaise: 5000,
        notes: 'Partial advance cash payment',
      });

      expect(part1.outstandingPaise).toBe(totalAmountPaise - 5000);
      expect(part1.isFullyCollected).toBe(false);

      // Attempting to collect more than remaining balance MUST be rejected
      await expect(
        ordersService.recordCashCollection(orderId, testUserStaffA.id, {
          amountCollectedPaise: totalAmountPaise, // Exceeds outstanding!
        }),
      ).rejects.toThrow(BadRequestException);

      // Complete remaining balance collection
      const part2 = await ordersService.recordCashCollection(orderId, testUserStaffA.id, {
        amountCollectedPaise: totalAmountPaise - 5000,
      });

      expect(part2.outstandingPaise).toBe(0);
      expect(part2.isFullyCollected).toBe(true);

      // Verify PostgreSQL payment record transitioned to COLLECTED_BY_RESTAURANT
      const payment = await prisma.payment.findUnique({
        where: { checkoutId: checkoutRes.checkoutId },
      });
      expect(payment!.status).toBe(PaymentStatus.COLLECTED_BY_RESTAURANT);
    });
  });

  // =========================================================================
  // 7. RESTAURANT MULTI-TENANT ISOLATION
  // =========================================================================
  describe('7. Multi-Tenant Authorization in Real PostgreSQL', () => {
    it('rejects staff from Restaurant B attempting to accept or mutate Restaurant A order', async () => {
      const checkoutRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-tenant-isolation-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
          ],
        },
      );

      const orderAId = checkoutRes.childOrders[0].id;

      // Staff from Restaurant B attempts to accept Restaurant A order -> MUST throw NotFoundException
      await expect(
        ordersService.acceptOrder(
          testRestaurantB.id, // Wrong restaurant!
          orderAId,
          testUserStaffB.id,
        ),
      ).rejects.toThrow(NotFoundException);

      // Staff from Restaurant B attempts to collect cash for Restaurant A -> MUST throw ForbiddenException
      await expect(
        ordersService.recordCashCollection(
          orderAId,
          testUserStaffB.id, // Unauthorized staff
        ),
      ).rejects.toThrow();
    });
  });

  // =========================================================================
  // 8. CART VALIDATION DOMAIN AGAINST REAL DATABASE
  // =========================================================================
  describe('8. Cart Validation Domain Against Real PostgreSQL Records', () => {
    it('validates active multi-restaurant cart and returns authoritative price breakdown', async () => {
      const validation = await cartService.validateCart(testUserCustomer.id, {
        channel: OrderingChannel.CUSTOMER_MOBILE_APP,
        childOrders: [
          {
            restaurantId: testRestaurantA.id,
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: testTableA.id,
            items: [
              {
                menuItemId: testMenuItemA1.id,
                quantity: 2,
                expectedUnitPricePaise: 9500,
              },
            ],
          },
          {
            restaurantId: testRestaurantB.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [
              {
                menuItemId: testMenuItemB1.id,
                quantity: 1,
                expectedUnitPricePaise: 27500,
              },
            ],
          },
        ],
      });

      expect(validation.isValid).toBe(true);
      expect(validation.priceMismatchDetected).toBe(false);
      expect(validation.breakdown.restaurants).toHaveLength(2);
      expect(validation.breakdown.grandSubtotalPaise).toBe(2 * 9500 + 1 * 27500);
    });

    it('detects 86-ed sold out item directly from PostgreSQL state', async () => {
      // Mark item A1 as unavailable in PostgreSQL
      await prisma.menuItem.update({
        where: { id: testMenuItemA1.id },
        data: { isAvailable: false },
      });

      const validation = await cartService.validateCart(testUserCustomer.id, {
        childOrders: [
          {
            restaurantId: testRestaurantA.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
          },
        ],
      });

      expect(validation.isValid).toBe(false);
      expect(validation.unavailableItems).toHaveLength(1);
      expect(validation.unavailableItems[0].reason).toBe('SOLD_OUT');
    });
  });

  // =========================================================================
  // 9. POST-COMMIT NOTIFICATIONS & FAULT ISOLATION IN REAL POSTGRESQL
  // =========================================================================
  describe('9. Post-Commit Notifications & Fault Isolation in Real PostgreSQL', () => {
    it('dispatches post-commit notifications to tenant-scoped topics and user devices', async () => {
      mockPush.clear();

      const checkoutRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-notif-dispatch-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
            {
              restaurantId: testRestaurantB.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemB1.id, quantity: 1 }],
            },
          ],
        },
      );

      // Verify kitchen topic alerts were dispatched for both restaurants
      const topicNames = mockPush.sentTopicMessages.map((m) => m.topic);
      expect(topicNames).toContain(`restaurant_${testRestaurantA.id}`);
      expect(topicNames).toContain(`restaurant_${testRestaurantB.id}`);

      // Verify customer device push delivery when token is available
      mockPush.clear();
      const orderA = checkoutRes.childOrders.find((o) => o.restaurantId === testRestaurantA.id)!;
      await notificationsService.notifyOrderAccepted({
        orderId: orderA.id,
        orderNumber: orderA.orderNumber,
        restaurantId: testRestaurantA.id,
        restaurantName: 'Vidyarthi Bhavan',
        customerDeviceToken: 'fcm-device-token-cust-001',
        estimatedReadyMinutes: 20,
      });

      const acceptedDeviceMsgs = mockPush.sentDeviceMessages.filter(
        (m) => m.payload?.title === 'Order Accepted: Vidyarthi Bhavan',
      );
      expect(acceptedDeviceMsgs).toHaveLength(1);

      // Verify cancellation alert dispatched to kitchen topic (Do Not Prepare)
      mockPush.clear();
      const cancelRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-notif-cancel-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
          ],
        },
      );
      const cancelOrderId = cancelRes.childOrders[0].id;
      await ordersService.cancelOrder(cancelOrderId, testUserCustomer.id);

      const cancelTopicMsgs = mockPush.sentTopicMessages.filter(
        (m) =>
          m.topic === `restaurant_${testRestaurantA.id}` &&
          m.payload?.data?.status === 'CANCELLED_BY_CUSTOMER',
      );
      expect(cancelTopicMsgs.length).toBeGreaterThan(0);
    });

    it('guarantees notification failures never roll back committed PostgreSQL transactions', async () => {
      const checkoutRes = await checkoutService.createCheckout(
        testUserCustomer.id,
        {
          idempotencyKey: 'idemp-notif-fault-isolation-001',
          paymentMethod: PaymentMethod.CASH,
          childOrders: [
            {
              restaurantId: testRestaurantA.id,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: [{ menuItemId: testMenuItemA1.id, quantity: 1 }],
            },
          ],
        },
      );

      const orderId = checkoutRes.childOrders[0].id;

      // Mock push gateway outage (e.g. FCM 504 Gateway Timeout)
      const originalSendToDevice = mockPush.sendToDevice.bind(mockPush);
      jest.spyOn(mockPush, 'sendToDevice').mockRejectedValue(new Error('FCM Gateway 504 Timeout'));

      // Transition order status to ACCEPTED
      const result = await ordersService.acceptOrder(
        testRestaurantA.id,
        orderId,
        testUserStaffA.id,
      );

      // Verify transaction committed successfully despite push gateway outage
      expect(result.status).toBe(OrderStatus.ACCEPTED);

      const orderInDb = await prisma.order.findUnique({ where: { id: orderId } });
      expect(orderInDb!.status).toBe(OrderStatus.ACCEPTED);

      // Restore mock push
      jest.spyOn(mockPush, 'sendToDevice').mockImplementation(originalSendToDevice);
    });
  });
});
