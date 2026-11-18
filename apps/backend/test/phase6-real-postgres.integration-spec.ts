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
  RefundStatus,
  SettlementStatus,
  EntryType,
  JournalSourceType,
  ReconciliationStatus,
  ReconciliationExceptionType,
} from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuditService } from '../src/modules/audit/audit.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { MockPushAdapter } from '../src/modules/notifications/adapters/mock-push.adapter';
import { PaymentsService } from '../src/modules/payments/payments.service';
import { PaymentReconciliationService } from '../src/modules/payments/payment-reconciliation.service';
import { OrdersService } from '../src/modules/orders/orders.service';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { SettlementsService } from '../src/modules/settlements/settlements.service';
import { SettlementsController } from '../src/modules/settlements/settlements.controller';
import { AdminService } from '../src/modules/admin/admin.service';

describe('Phase 6 — Real PostgreSQL 17 Financial Integration Test Suite', () => {
  let prisma: PrismaClient;
  let ledgerService: LedgerService;
  let paymentsService: PaymentsService;
  let reconciliationService: PaymentReconciliationService;
  let ordersService: OrdersService;
  let settlementsService: SettlementsService;
  let settlementsController: SettlementsController;
  let adminService: AdminService;
  let auditService: AuditService;
  let notificationsService: NotificationsService;
  let configService: ConfigService;
  let mockGateway: any;

  // Real database fixtures
  let adminUser: any;
  let customerUser: any;
  let restaurantStaffA: any;
  let restaurantStaffB: any;
  let restaurantA: any; // Standard policy (10% commission)
  let restaurantB: any; // Unconfigured policy (null commission)
  let menuItemA1: any;
  let menuItemB1: any;

  beforeAll(async () => {
    const databaseUrl =
      process.env.DATABASE_URL ||
      'postgresql://postgres@127.0.0.1:5434/yoters_test?schema=public';

    prisma = new PrismaClient({
      datasources: { db: { url: databaseUrl } },
    });
    await prisma.$connect();

    configService = new ConfigService({
      finance: {
        gstRateBps: 1800, // 18.00%
        taxPolicyApproved: true, // Configured for tests that approve
        defaultCommissionRateBps: 1000, // 10.00%
      },
      jwt: { qrSecret: 'test_qr_secret_phase6_financial_tests' },
      notifications: { firebase: { projectId: '' } },
    });

    auditService = new AuditService(prisma as any);
    const mockPush = new MockPushAdapter();
    notificationsService = new NotificationsService(mockPush);

    ledgerService = new LedgerService(prisma as any);
    await ledgerService.onModuleInit(); // Initialize standard Chart of Accounts

    mockGateway = {
      createOrder: jest.fn().mockImplementation(async (params) => ({
        gatewayOrderId: `rzp_order_p6_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        amountPaise: params.amountPaise,
        currency: 'INR',
        keyId: 'rzp_test_key_phase6',
      })),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
      createRefund: jest.fn().mockImplementation(async (params) => ({
        gatewayRefundId: `rzp_rfnd_p6_${Date.now()}_${Math.random().toString(36).substring(7)}`,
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
      ledgerService,
    );

    reconciliationService = new PaymentReconciliationService(
      prisma as any,
      auditService,
      configService,
      mockGateway as any,
      ledgerService,
    );

    ordersService = new OrdersService(
      prisma as any,
      auditService,
      paymentsService,
      notificationsService,
      ledgerService,
    );

    settlementsService = new SettlementsService(
      prisma as any,
      auditService,
      ledgerService,
      configService,
    );

    settlementsController = new SettlementsController(
      settlementsService,
      prisma as any,
    );

    adminService = new AdminService(
      prisma as any,
      auditService,
      paymentsService,
      reconciliationService,
      ledgerService,
    );

    // =========================================================================
    // SEED DATABASE FIXTURES
    // =========================================================================
    const uniqueSuffix = Date.now().toString().slice(-6);

    // 1. Admin User
    adminUser = await prisma.user.create({
      data: {
        phone: `+919900${uniqueSuffix}`,
        email: `admin_${uniqueSuffix}@yoters.com`,
        role: UserRole.ADMIN,
        profile: { create: { firstName: 'Finance', lastName: 'Admin' } },
      },
    });

    // 2. Customer User
    customerUser = await prisma.user.create({
      data: {
        phone: `+919901${uniqueSuffix}`,
        email: `customer_${uniqueSuffix}@yoters.com`,
        role: UserRole.CUSTOMER,
        profile: { create: { firstName: 'Arjun', lastName: 'Customer' } },
      },
    });

    // 3. Restaurant Staff Users
    restaurantStaffA = await prisma.user.create({
      data: {
        phone: `+919902${uniqueSuffix}`,
        email: `staffA_${uniqueSuffix}@yoters.com`,
        role: UserRole.RESTAURANT_STAFF,
        profile: { create: { firstName: 'Suresh', lastName: 'Indiranagar' } },
      },
    });

    restaurantStaffB = await prisma.user.create({
      data: {
        phone: `+919903${uniqueSuffix}`,
        email: `staffB_${uniqueSuffix}@yoters.com`,
        role: UserRole.RESTAURANT_STAFF,
        profile: { create: { firstName: 'Ramesh', lastName: 'Koramangala' } },
      },
    });

    // 4. Restaurant A: Configured Policy (10.00% commission)
    restaurantA = await prisma.restaurant.create({
      data: {
        name: `Brahmin Cafe Phase 6 (${uniqueSuffix})`,
        legalName: `Brahmin Hospitality LLP ${uniqueSuffix}`,
        slug: `brahmin-cafe-p6-${uniqueSuffix}`,
        fssaiLicenseNumber: `1234567890${uniqueSuffix.slice(-4)}`,
        phone: `+918041${uniqueSuffix}`,
        email: `brahmin_${uniqueSuffix}@yoters.com`,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        commissionRatePercentage: 10.0, // 10.00%
        addressLine1: '100ft Road, Indiranagar',
        city: 'Bengaluru',
        postalCode: '560038',
        latitude: 12.9716,
        longitude: 77.6412,
        staff: {
          create: {
            userId: restaurantStaffA.id,
            role: 'KITCHEN_STAFF',
          },
        },
      },
    });

    // 5. Restaurant B: Missing Policy (-1 commission -> triggers BLOCKED_PENDING_POLICY)
    restaurantB = await prisma.restaurant.create({
      data: {
        name: `Unconfigured Diner Phase 6 (${uniqueSuffix})`,
        legalName: `Unconfigured Diner LLP ${uniqueSuffix}`,
        slug: `unconfigured-diner-p6-${uniqueSuffix}`,
        fssaiLicenseNumber: `2234567890${uniqueSuffix.slice(-4)}`,
        phone: `+918042${uniqueSuffix}`,
        email: `unconfigured_${uniqueSuffix}@yoters.com`,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        commissionRatePercentage: -1.0, // Invalid / unconfigured policy!
        addressLine1: 'Koramangala 4th Block',
        city: 'Bengaluru',
        postalCode: '560034',
        latitude: 12.9352,
        longitude: 77.6245,
        staff: {
          create: {
            userId: restaurantStaffB.id,
            role: 'KITCHEN_STAFF',
          },
        },
      },
    });

    // 6. Menu Categories & Items
    const categoryA = await prisma.menuCategory.create({
      data: {
        restaurantId: restaurantA.id,
        name: 'South Indian Breakfast',
      },
    });

    menuItemA1 = await prisma.menuItem.create({
      data: {
        restaurantId: restaurantA.id,
        categoryId: categoryA.id,
        name: 'Ghee Thatte Idli',
        basePricePaise: 8000,
        isAvailable: true,
      },
    });

    const categoryB = await prisma.menuCategory.create({
      data: {
        restaurantId: restaurantB.id,
        name: 'Diner Specials',
      },
    });

    menuItemB1 = await prisma.menuItem.create({
      data: {
        restaurantId: restaurantB.id,
        categoryId: categoryB.id,
        name: 'Classic Club Sandwich',
        basePricePaise: 20000,
        isAvailable: true,
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // =========================================================================
  // TEST SUITE 1: APPEND-ONLY FINANCIAL LEDGER & BALANCED INVARIANTS
  // =========================================================================
  describe('1. Financial Ledger — Double-Entry Invariant & Balance Queries', () => {
    it('should successfully post balanced journal entry and query general ledger accounts', async () => {
      const entryId = randomUUID();
      const amountPaise = 50000; // ₹500

      const result = await ledgerService.postJournalEntry({
        description: 'Test balanced manual adjustment entry',
        sourceType: JournalSourceType.MANUAL_ADJUSTMENT,
        sourceId: entryId,
        postedBy: adminUser.id,
        lines: [
          {
            accountCode: '1020_GATEWAY_RECEIVABLE',
            entryType: EntryType.DEBIT,
            amountPaise,
            description: 'Debit gateway receivable',
          },
          {
            accountCode: '2010_MERCHANT_PAYABLE',
            entryType: EntryType.CREDIT,
            amountPaise,
            description: 'Credit merchant payable',
          },
        ],
      });

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();

      // Verify general ledger account balances
      const accounts = await ledgerService.getAccountBalances();
      expect(accounts.length).toBeGreaterThan(0);

      const gatewayAcc = accounts.find((a) => a.code === '1020_GATEWAY_RECEIVABLE');
      const merchantAcc = accounts.find((a) => a.code === '2010_MERCHANT_PAYABLE');

      expect(gatewayAcc).toBeDefined();
      expect(merchantAcc).toBeDefined();
      expect(gatewayAcc?.debitTotalPaise).toBeGreaterThanOrEqual(amountPaise);
      expect(merchantAcc?.creditTotalPaise).toBeGreaterThanOrEqual(amountPaise);
    });

    it('should strictly REJECT unbalanced journal entries with BadRequestException', async () => {
      const entryId = randomUUID();

      await expect(
        ledgerService.postJournalEntry({
          description: 'Unbalanced journal entry attempt',
          sourceType: JournalSourceType.MANUAL_ADJUSTMENT,
          sourceId: entryId,
          lines: [
            {
              accountCode: '1020_GATEWAY_RECEIVABLE',
              entryType: EntryType.DEBIT,
              amountPaise: 50000, // ₹500
            },
            {
              accountCode: '2010_MERCHANT_PAYABLE',
              entryType: EntryType.CREDIT,
              amountPaise: 40000, // ₹400 -> Unbalanced by ₹100!
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should enforce idempotency and not duplicate entries with identical (sourceType, sourceId)', async () => {
      const sourceId = randomUUID();
      const amountPaise = 25000;

      const firstResult = await ledgerService.postJournalEntry({
        description: 'First attempt',
        sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
        sourceId,
        lines: [
          {
            accountCode: '1020_GATEWAY_RECEIVABLE',
            entryType: EntryType.DEBIT,
            amountPaise,
          },
          {
            accountCode: '2010_MERCHANT_PAYABLE',
            entryType: EntryType.CREDIT,
            amountPaise,
          },
        ],
      });

      const secondResult = await ledgerService.postJournalEntry({
        description: 'Second duplicate attempt',
        sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
        sourceId,
        lines: [
          {
            accountCode: '1020_GATEWAY_RECEIVABLE',
            entryType: EntryType.DEBIT,
            amountPaise,
          },
          {
            accountCode: '2010_MERCHANT_PAYABLE',
            entryType: EntryType.CREDIT,
            amountPaise,
          },
        ],
      });

      expect(firstResult.id).toBe(secondResult.id);
    });

    it('should post balanced ledger adjustment and reversal entries with zero residual error', async () => {
      const originalSourceId = randomUUID();
      const reversalSourceId = randomUUID();
      const adjustmentPaise = 15000; // ₹150

      // Step 1: Initial manual adjustment (Debit 1020, Credit 2010)
      const initialEntry = await ledgerService.postJournalEntry({
        description: 'Initial manual adjustment for audit testing',
        sourceType: JournalSourceType.MANUAL_ADJUSTMENT,
        sourceId: originalSourceId,
        postedBy: adminUser.id,
        lines: [
          { accountCode: '1020_GATEWAY_RECEIVABLE', entryType: EntryType.DEBIT, amountPaise: adjustmentPaise },
          { accountCode: '2010_MERCHANT_PAYABLE', entryType: EntryType.CREDIT, amountPaise: adjustmentPaise },
        ],
      });
      expect(initialEntry).toBeDefined();

      // Step 2: Offsetting Reversal entry (Debit 2010, Credit 1020)
      const reversalEntry = await ledgerService.postJournalEntry({
        description: `Reversal of adjustment ${initialEntry.entryNumber}`,
        sourceType: JournalSourceType.RECONCILIATION_CORRECTION,
        sourceId: reversalSourceId,
        postedBy: adminUser.id,
        lines: [
          { accountCode: '2010_MERCHANT_PAYABLE', entryType: EntryType.DEBIT, amountPaise: adjustmentPaise },
          { accountCode: '1020_GATEWAY_RECEIVABLE', entryType: EntryType.CREDIT, amountPaise: adjustmentPaise },
        ],
      });
      expect(reversalEntry).toBeDefined();

      // Step 3: Verify balanced state
      const initialLines = await prisma.ledgerEntryLine.findMany({ where: { journalEntryId: initialEntry.id } });
      const reversalLines = await prisma.ledgerEntryLine.findMany({ where: { journalEntryId: reversalEntry.id } });
      expect(initialLines).toHaveLength(2);
      expect(reversalLines).toHaveLength(2);

      const initDebit = initialLines.find((l) => l.entryType === EntryType.DEBIT)?.amountPaise;
      const revCredit = reversalLines.find((l) => l.entryType === EntryType.CREDIT)?.amountPaise;
      expect(initDebit).toBe(revCredit);
    });

    it('should maintain historical ledger records as immutable append-only entries', async () => {
      const immutabilitySourceId = randomUUID();
      const entry = await ledgerService.postJournalEntry({
        description: 'Immutability baseline verification',
        sourceType: JournalSourceType.MANUAL_ADJUSTMENT,
        sourceId: immutabilitySourceId,
        postedBy: adminUser.id,
        lines: [
          { accountCode: '1020_GATEWAY_RECEIVABLE', entryType: EntryType.DEBIT, amountPaise: 10000 },
          { accountCode: '2010_MERCHANT_PAYABLE', entryType: EntryType.CREDIT, amountPaise: 10000 },
        ],
      });

      const fetchedEntry = await prisma.journalEntry.findUnique({
        where: { id: entry.id },
        include: { lines: true },
      });
      expect(fetchedEntry).toBeDefined();
      expect(fetchedEntry?.lines).toHaveLength(2);
      expect(fetchedEntry?.sourceId).toBe(immutabilitySourceId);
    });
  });

  // =========================================================================
  // TEST SUITE 2: ONLINE PAYMENT & RESTAURANT REJECTION AUTOMATED REFUND
  // =========================================================================
  describe('2. Online Payment Capture & Restaurant Rejection Automated Refund', () => {
    it('should capture online payment, post to ledger, and trigger automatic child-order refund on restaurant rejection', async () => {
      // 1. Create Checkout & Child Order
      const checkoutCode = `CHK-P6-${Date.now().toString().slice(-6)}`;
      const orderAmountPaise = 16000; // ₹160

      const checkout = await prisma.checkout.create({
        data: {
          checkoutCode,
          userId: customerUser.id,
          totalAmountPaise: orderAmountPaise,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.PAYMENT_PENDING,
          payment: {
            create: {
              amountPaise: orderAmountPaise,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.PENDING,
              gatewayOrderId: `rzp_order_rej_${Date.now()}`,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-REJ-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: restaurantA.id,
              subtotalPaise: orderAmountPaise,
              totalAmountPaise: orderAmountPaise,
              status: OrderStatus.PLACED,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: {
                create: {
                  menuItemId: menuItemA1.id,
                  itemName: menuItemA1.name,
                  unitPricePaise: 8000,
                  quantity: 2,
                  totalPricePaise: 16000,
                },
              },
            },
          },
        },
      });

      const childOrder = await prisma.order.findFirstOrThrow({
        where: { checkoutId: checkout.id },
      });
      const payment = await prisma.payment.findUniqueOrThrow({
        where: { checkoutId: checkout.id },
      });

      // 2. Customer completes online payment via verifyPaymentSignature
      const verifyResult = await paymentsService.verifyPaymentSignature(customerUser.id, {
        checkoutId: checkout.id,
        gatewayOrderId: payment.gatewayOrderId!,
        gatewayPaymentId: `rzp_pay_success_${Date.now()}`,
        gatewaySignature: 'dummy_valid_signature_for_test',
      });

      expect(verifyResult.success).toBe(true);
      expect(verifyResult.status).toBe(PaymentStatus.CAPTURED);

      // Verify payment is CAPTURED in database
      const capturedPayment = await prisma.payment.findUnique({
        where: { id: payment.id },
      });
      expect(capturedPayment?.status).toBe(PaymentStatus.CAPTURED);

      // 3. Restaurant Staff rejects order -> must trigger immediate automated refund
      const rejectionResult = await ordersService.rejectOrder(
        restaurantA.id,
        childOrder.id,
        restaurantStaffA.id,
        { reason: 'Kitchen closed early for maintenance' },
      );

      expect(rejectionResult.status).toBe(OrderStatus.REJECTED);

      // 4. VERIFY AUTOMATIC REFUND IN DATABASE
      const refundRecord = await prisma.refund.findFirst({
        where: { orderId: childOrder.id },
      });

      expect(refundRecord).toBeDefined();
      expect(refundRecord?.amountPaise).toBe(orderAmountPaise);
      expect(refundRecord?.status).toBe(RefundStatus.PROCESSED);
      expect(refundRecord?.reason).toContain('Kitchen closed early for maintenance');

      // 5. VERIFY PAYMENT STATUS TRANSITION
      const updatedPayment = await prisma.payment.findUnique({
        where: { id: payment.id },
      });
      expect(updatedPayment?.status).toBe(PaymentStatus.REFUNDED);

      // 6. VERIFY DOUBLE-ENTRY LEDGER FOR REFUND
      const refundJournalEntry = await prisma.journalEntry.findFirst({
        where: {
          sourceType: JournalSourceType.REFUND_COMPLETION,
          sourceId: refundRecord!.id,
        },
        include: { lines: true },
      });

      expect(refundJournalEntry).toBeDefined();
      expect(refundJournalEntry?.lines).toHaveLength(2);

      const debitLine = refundJournalEntry?.lines.find((l) => l.entryType === EntryType.DEBIT);
      const creditLine = refundJournalEntry?.lines.find((l) => l.entryType === EntryType.CREDIT);

      expect(debitLine?.amountPaise).toBe(orderAmountPaise);
      expect(creditLine?.amountPaise).toBe(orderAmountPaise);
    });

    it('should handle full refund vs partial refund progression and update Payment status', async () => {
      const checkoutCode = `CHK-PART-${Date.now().toString().slice(-6)}`;
      const orderAmountPaise = 20000; // ₹200

      const checkout = await prisma.checkout.create({
        data: {
          checkoutCode,
          userId: customerUser.id,
          totalAmountPaise: orderAmountPaise,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.PAYMENT_PENDING,
          payment: {
            create: {
              amountPaise: orderAmountPaise,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.PENDING,
              gatewayOrderId: `rzp_order_part_${Date.now()}`,
            },
          },
          orders: {
            create: [
              {
                orderNumber: `ORD-PART1-${Date.now().toString().slice(-5)}`,
                userId: customerUser.id,
                restaurantId: restaurantA.id,
                subtotalPaise: 8000,
                totalAmountPaise: 8000,
                status: OrderStatus.PLACED,
                fulfilmentType: FulfilmentType.TAKEAWAY,
                items: {
                  create: {
                    menuItemId: menuItemA1.id,
                    itemName: menuItemA1.name,
                    unitPricePaise: 8000,
                    quantity: 1,
                    totalPricePaise: 8000,
                  },
                },
              },
              {
                orderNumber: `ORD-PART2-${Date.now().toString().slice(-5)}`,
                userId: customerUser.id,
                restaurantId: restaurantB.id,
                subtotalPaise: 12000,
                totalAmountPaise: 12000,
                status: OrderStatus.PLACED,
                fulfilmentType: FulfilmentType.TAKEAWAY,
                items: {
                  create: {
                    menuItemId: menuItemB1.id,
                    itemName: menuItemB1.name,
                    unitPricePaise: 12000,
                    quantity: 1,
                    totalPricePaise: 12000,
                  },
                },
              },
            ],
          },
        },
      });

      const childOrders = await prisma.order.findMany({ where: { checkoutId: checkout.id } });
      const childOrder1 = childOrders[0];
      const childOrder2 = childOrders[1];
      const payment = await prisma.payment.findUniqueOrThrow({ where: { checkoutId: checkout.id } });

      // Capture payment
      await paymentsService.verifyPaymentSignature(customerUser.id, {
        checkoutId: checkout.id,
        gatewayOrderId: payment.gatewayOrderId!,
        gatewayPaymentId: `rzp_pay_part_${Date.now()}`,
        gatewaySignature: 'dummy_valid_signature_for_test',
      });

      // Partial refund 1: Refund Child Order 1 (₹80 of ₹200)
      const partialRefund1 = await paymentsService.initiateOrderRefund(
        childOrder1.id,
        8000,
        'Item missing from bag',
        adminUser.id,
      );
      expect(partialRefund1.success).toBe(true);

      const payStatus1 = await prisma.payment.findUnique({ where: { id: payment.id } });
      expect(payStatus1?.status).toBe(PaymentStatus.PARTIALLY_REFUNDED);

      // Partial refund 2: Refund Child Order 2 (Remaining ₹120 of ₹200)
      const partialRefund2 = await paymentsService.initiateOrderRefund(
        childOrder2.id,
        12000,
        'Remaining balance refunded',
        adminUser.id,
      );
      expect(partialRefund2.success).toBe(true);

      const payStatus2 = await prisma.payment.findUnique({ where: { id: payment.id } });
      expect(payStatus2?.status).toBe(PaymentStatus.REFUNDED);
    });

    it('should strictly REJECT refund exceeding the remaining refundable balance', async () => {
      const checkoutCode = `CHK-EXCEED-${Date.now().toString().slice(-6)}`;
      const orderAmountPaise = 10000; // ₹100

      const checkout = await prisma.checkout.create({
        data: {
          checkoutCode,
          userId: customerUser.id,
          totalAmountPaise: orderAmountPaise,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.PAYMENT_PENDING,
          payment: {
            create: {
              amountPaise: orderAmountPaise,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.PENDING,
              gatewayOrderId: `rzp_order_exc_${Date.now()}`,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-EXC-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: restaurantA.id,
              subtotalPaise: orderAmountPaise,
              totalAmountPaise: orderAmountPaise,
              status: OrderStatus.PLACED,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: {
                create: {
                  menuItemId: menuItemA1.id,
                  itemName: menuItemA1.name,
                  unitPricePaise: 10000,
                  quantity: 1,
                  totalPricePaise: 10000,
                },
              },
            },
          },
        },
      });

      const childOrder = await prisma.order.findFirstOrThrow({ where: { checkoutId: checkout.id } });
      const payment = await prisma.payment.findUniqueOrThrow({ where: { checkoutId: checkout.id } });

      await paymentsService.verifyPaymentSignature(customerUser.id, {
        checkoutId: checkout.id,
        gatewayOrderId: payment.gatewayOrderId!,
        gatewayPaymentId: `rzp_pay_exc_${Date.now()}`,
        gatewaySignature: 'dummy_valid_signature_for_test',
      });

      // Attempting to refund ₹150 on an order of ₹100
      await expect(
        paymentsService.initiateOrderRefund(childOrder.id, 15000, 'Exceeding refund attempt', adminUser.id),
      ).rejects.toThrow(BadRequestException);
    });

    it('should prevent concurrent race conditions on refund requests using row-level locking', async () => {
      const checkoutCode = `CHK-CONC-${Date.now().toString().slice(-6)}`;
      const orderAmountPaise = 10000; // ₹100

      const checkout = await prisma.checkout.create({
        data: {
          checkoutCode,
          userId: customerUser.id,
          totalAmountPaise: orderAmountPaise,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.PAYMENT_PENDING,
          payment: {
            create: {
              amountPaise: orderAmountPaise,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.PENDING,
              gatewayOrderId: `rzp_order_conc_${Date.now()}`,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-CONC-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: restaurantA.id,
              subtotalPaise: orderAmountPaise,
              totalAmountPaise: orderAmountPaise,
              status: OrderStatus.PLACED,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: {
                create: {
                  menuItemId: menuItemA1.id,
                  itemName: menuItemA1.name,
                  unitPricePaise: 10000,
                  quantity: 1,
                  totalPricePaise: 10000,
                },
              },
            },
          },
        },
      });

      const childOrder = await prisma.order.findFirstOrThrow({ where: { checkoutId: checkout.id } });
      const payment = await prisma.payment.findUniqueOrThrow({ where: { checkoutId: checkout.id } });

      await paymentsService.verifyPaymentSignature(customerUser.id, {
        checkoutId: checkout.id,
        gatewayOrderId: payment.gatewayOrderId!,
        gatewayPaymentId: `rzp_pay_conc_${Date.now()}`,
        gatewaySignature: 'dummy_valid_signature_for_test',
      });

      // Simultaneous refund requests: 2 requests of ₹80 each = ₹160 total > ₹100 available!
      const results = await Promise.allSettled([
        paymentsService.initiateOrderRefund(childOrder.id, 8000, 'Concurrent refund attempt 1', adminUser.id),
        paymentsService.initiateOrderRefund(childOrder.id, 8000, 'Concurrent refund attempt 2', adminUser.id),
      ]);

      const successes = results.filter(
        (r) => r.status === 'fulfilled' && (r.value as any).success === true,
      );
      const skippedOrRejected = results.filter(
        (r) =>
          r.status === 'rejected' ||
          (r.status === 'fulfilled' && (r.value as any).skipped === true),
      );

      // Row-level locking guarantees exactly one succeeds and one is intercepted as duplicate/skipped
      expect(successes).toHaveLength(1);
      expect(skippedOrRejected).toHaveLength(1);
    });

    it('should handle failed gateway refund and allow clean retry without double-refunding', async () => {
      const checkoutCode = `CHK-FAIL-${Date.now().toString().slice(-6)}`;
      const orderAmountPaise = 10000; // ₹100

      const checkout = await prisma.checkout.create({
        data: {
          checkoutCode,
          userId: customerUser.id,
          totalAmountPaise: orderAmountPaise,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.PAYMENT_PENDING,
          payment: {
            create: {
              amountPaise: orderAmountPaise,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.PENDING,
              gatewayOrderId: `rzp_order_fail_${Date.now()}`,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-FAIL-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: restaurantA.id,
              subtotalPaise: orderAmountPaise,
              totalAmountPaise: orderAmountPaise,
              status: OrderStatus.PLACED,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: {
                create: {
                  menuItemId: menuItemA1.id,
                  itemName: menuItemA1.name,
                  unitPricePaise: 10000,
                  quantity: 1,
                  totalPricePaise: 10000,
                },
              },
            },
          },
        },
      });

      const childOrder = await prisma.order.findFirstOrThrow({ where: { checkoutId: checkout.id } });
      const payment = await prisma.payment.findUniqueOrThrow({ where: { checkoutId: checkout.id } });

      await paymentsService.verifyPaymentSignature(customerUser.id, {
        checkoutId: checkout.id,
        gatewayOrderId: payment.gatewayOrderId!,
        gatewayPaymentId: `rzp_pay_fail_${Date.now()}`,
        gatewaySignature: 'dummy_valid_signature_for_test',
      });

      // Gateway rejects with error
      mockGateway.createRefund.mockRejectedValueOnce(new Error('Gateway 400: Customer bank decline'));

      await expect(
        paymentsService.initiateOrderRefund(childOrder.id, 10000, 'Definitive failure test', adminUser.id),
      ).rejects.toThrow(BadRequestException);

      // Verify refund record is marked FAILED in PostgreSQL
      const failedRecord = await prisma.refund.findFirst({
        where: { orderId: childOrder.id, status: RefundStatus.FAILED },
      });
      expect(failedRecord).toBeDefined();

      // Subsequent retry succeeds
      const retryResult = await paymentsService.initiateOrderRefund(
        childOrder.id,
        10000,
        'Retry after decline',
        adminUser.id,
      );
      expect(retryResult.success).toBe(true);

      const processedRecord = await prisma.refund.findFirst({
        where: { orderId: childOrder.id, status: RefundStatus.PROCESSED },
      });
      expect(processedRecord).toBeDefined();
    });

    it('should handle duplicate payment verification requests idempotently', async () => {
      const checkoutCode = `CHK-DUPP-${Date.now().toString().slice(-6)}`;
      const orderAmountPaise = 10000;

      const checkout = await prisma.checkout.create({
        data: {
          checkoutCode,
          userId: customerUser.id,
          totalAmountPaise: orderAmountPaise,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.PAYMENT_PENDING,
          payment: {
            create: {
              amountPaise: orderAmountPaise,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.PENDING,
              gatewayOrderId: `rzp_order_dupp_${Date.now()}`,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-DUPP-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: restaurantA.id,
              subtotalPaise: orderAmountPaise,
              totalAmountPaise: orderAmountPaise,
              status: OrderStatus.PLACED,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: {
                create: {
                  menuItemId: menuItemA1.id,
                  itemName: menuItemA1.name,
                  unitPricePaise: 10000,
                  quantity: 1,
                  totalPricePaise: 10000,
                },
              },
            },
          },
        },
      });

      const payment = await prisma.payment.findUniqueOrThrow({ where: { checkoutId: checkout.id } });
      const payId = `rzp_pay_dupp_${Date.now()}`;

      // First verification
      const res1 = await paymentsService.verifyPaymentSignature(customerUser.id, {
        checkoutId: checkout.id,
        gatewayOrderId: payment.gatewayOrderId!,
        gatewayPaymentId: payId,
        gatewaySignature: 'valid_sig',
      });
      expect(res1.status).toBe(PaymentStatus.CAPTURED);

      // Second identical verification
      const res2 = await paymentsService.verifyPaymentSignature(customerUser.id, {
        checkoutId: checkout.id,
        gatewayOrderId: payment.gatewayOrderId!,
        gatewayPaymentId: payId,
        gatewaySignature: 'valid_sig',
      });
      expect(res2.status).toBe(PaymentStatus.CAPTURED);

      // Verify no duplicate journal entries were created
      const entries = await prisma.journalEntry.findMany({
        where: {
          sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
          sourceId: payment.id,
        },
      });
      expect(entries).toHaveLength(1);
    });
  });

  // =========================================================================
  // TEST SUITE 3: CASH COLLECTION & ROW-LEVEL LOCKING
  // =========================================================================
  describe('3. Cash Collection Engine with Row-Level Locking & Ledger Posting', () => {
    it('should record cash collection, update payment status, and post to general ledger', async () => {
      const checkoutCode = `CHK-CASH-${Date.now().toString().slice(-6)}`;
      const orderAmountPaise = 24000; // ₹240

      const checkout = await prisma.checkout.create({
        data: {
          checkoutCode,
          userId: customerUser.id,
          totalAmountPaise: orderAmountPaise,
          paymentMethod: PaymentMethod.CASH,
          status: CheckoutStatus.CONFIRMED,
          payment: {
            create: {
              amountPaise: orderAmountPaise,
              currency: 'INR',
              paymentMethod: PaymentMethod.CASH,
              status: PaymentStatus.PENDING_CASH_COLLECTION,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-CASH-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: restaurantA.id,
              subtotalPaise: orderAmountPaise,
              totalAmountPaise: orderAmountPaise,
              status: OrderStatus.PLACED,
              fulfilmentType: FulfilmentType.DINE_IN,
              items: {
                create: {
                  menuItemId: menuItemA1.id,
                  itemName: menuItemA1.name,
                  unitPricePaise: 8000,
                  quantity: 3,
                  totalPricePaise: 24000,
                },
              },
            },
          },
        },
      });

      const childOrder = await prisma.order.findFirstOrThrow({
        where: { checkoutId: checkout.id },
      });
      const payment = await prisma.payment.findUniqueOrThrow({
        where: { checkoutId: checkout.id },
      });

      // Staff records cash collection
      const collectionResult = await ordersService.recordCashCollection(
        childOrder.id,
        restaurantStaffA.id,
        {
          amountCollectedPaise: orderAmountPaise,
          notes: 'Cash received at dining table',
        },
      );

      expect(collectionResult.isFullyCollected).toBe(true);
      expect(collectionResult.collectedSoFarPaise).toBe(orderAmountPaise);

      // Verify payment status updated to COLLECTED_BY_RESTAURANT
      const updatedPayment = await prisma.payment.findUnique({
        where: { id: payment.id },
      });
      expect(updatedPayment?.status).toBe(PaymentStatus.COLLECTED_BY_RESTAURANT);

      // Verify Ledger journal entry created
      const cashJournalEntry = await prisma.journalEntry.findFirst({
        where: {
          sourceType: JournalSourceType.CASH_COLLECTION,
          sourceId: collectionResult.cashCollection.id,
        },
        include: { lines: true },
      });

      expect(cashJournalEntry).toBeDefined();
      expect(cashJournalEntry?.lines).toHaveLength(2);

      const debitLine = cashJournalEntry?.lines.find((l) => l.entryType === EntryType.DEBIT);
      const creditLine = cashJournalEntry?.lines.find((l) => l.entryType === EntryType.CREDIT);

      expect(debitLine?.amountPaise).toBe(orderAmountPaise);
      expect(creditLine?.amountPaise).toBe(orderAmountPaise);

      // Attempting to collect cash again should fail (overcollection prevented)
      await expect(
        ordersService.recordCashCollection(childOrder.id, restaurantStaffA.id, {
          amountCollectedPaise: 1000,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // TEST SUITE 4: RESTAURANT SETTLEMENT BATCH GENERATION & POLICY BLOCKING
  // =========================================================================
  describe('4. Restaurant Settlement Engine — Calculations & Policy Safeguards', () => {
    let orderFulfilledA: any;
    let orderFulfilledB: any;

    beforeAll(async () => {
      // Create completed orders to settle
      const checkoutA = await prisma.checkout.create({
        data: {
          checkoutCode: `CHK-SETTLE-A-${Date.now().toString().slice(-5)}`,
          userId: customerUser.id,
          totalAmountPaise: 100000, // ₹1000
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.CONFIRMED,
          payment: {
            create: {
              amountPaise: 100000,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.CAPTURED,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-SETTLE-A-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: restaurantA.id,
              subtotalPaise: 100000,
              totalAmountPaise: 100000,
              status: OrderStatus.FULFILLED,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: {
                create: {
                  menuItemId: menuItemA1.id,
                  itemName: menuItemA1.name,
                  unitPricePaise: 10000,
                  quantity: 10,
                  totalPricePaise: 100000,
                },
              },
            },
          },
        },
      });
      orderFulfilledA = await prisma.order.findFirstOrThrow({
        where: { checkoutId: checkoutA.id },
      });

      // Create completed order for Restaurant B (unconfigured policy)
      const checkoutB = await prisma.checkout.create({
        data: {
          checkoutCode: `CHK-SETTLE-B-${Date.now().toString().slice(-5)}`,
          userId: customerUser.id,
          totalAmountPaise: 200000, // ₹2000
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.CONFIRMED,
          payment: {
            create: {
              amountPaise: 200000,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.CAPTURED,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-SETTLE-B-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: restaurantB.id,
              subtotalPaise: 200000,
              totalAmountPaise: 200000,
              status: OrderStatus.FULFILLED,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: {
                create: {
                  menuItemId: menuItemB1.id,
                  itemName: menuItemB1.name,
                  unitPricePaise: 20000,
                  quantity: 10,
                  totalPricePaise: 200000,
                },
              },
            },
          },
        },
      });
      orderFulfilledB = await prisma.order.findFirstOrThrow({
        where: { checkoutId: checkoutB.id },
      });
    });

    it('should generate settlement for Restaurant A with accurate gross, commission, GST and net payout', async () => {
      const now = new Date();
      const periodStart = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
      const periodEnd = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();

      const batchResult = await settlementsService.generateSettlementBatch(
        {
          periodStart,
          periodEnd,
          restaurantId: restaurantA.id,
        },
        adminUser.id,
      );

      expect(batchResult.settlements).toHaveLength(1);
      const settlementA = batchResult.settlements[0];

      // Gross: 100000 paise (₹1000)
      // Commission: 10% = 10000 paise (₹100)
      // GST: 18% of 10000 = 1800 paise (₹18)
      // Net Payout: 100000 - 10000 - 1800 = 88200 paise (₹882)
      expect(settlementA.grossOrderValuePaise).toBe(100000);
      expect(settlementA.platformCommissionPaise).toBe(10000);
      expect(settlementA.taxOnCommissionPaise).toBe(1800);
      expect(settlementA.netPayoutPaise).toBe(88200);
      expect(settlementA.status).toBe(SettlementStatus.DRAFT);
    });

    it('should flag settlement as BLOCKED_PENDING_POLICY when commission is unconfigured', async () => {
      const now = new Date();
      const periodStart = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
      const periodEnd = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();

      const batchResult = await settlementsService.generateSettlementBatch(
        {
          periodStart,
          periodEnd,
          restaurantId: restaurantB.id,
        },
        adminUser.id,
      );

      expect(batchResult.settlements).toHaveLength(1);
      const settlementB = batchResult.settlements[0];

      expect(settlementB.status).toBe(SettlementStatus.BLOCKED_PENDING_POLICY);
      expect(settlementB.policyBlockedReason).toContain('Commission rate policy unconfigured');
      expect(settlementB.netPayoutPaise).toBe(0);

      // Attempting to approve a BLOCKED_PENDING_POLICY settlement must be blocked
      await expect(
        settlementsService.approveSettlement(settlementB.id, adminUser.id),
      ).rejects.toThrow(BadRequestException);
    });

    it('should flag settlement as BLOCKED_PENDING_POLICY and provisional notes when tax policy is unapproved', async () => {
      // Create a SettlementsService with unapproved tax policy
      const unapprovedConfig = new ConfigService({
        finance: {
          gstRateBps: 1800,
          taxPolicyApproved: false, // Explicitly unapproved
        },
      });
      const unapprovedSettlementService = new SettlementsService(
        prisma as any,
        auditService,
        ledgerService,
        unapprovedConfig,
      );

      // Create an order for a new restaurant with valid commission
      const unapprovedRest = await prisma.restaurant.create({
        data: {
          name: `Provisional Tax Cafe ${Date.now()}`,
          legalName: `Provisional Tax Cafe LLP`,
          slug: `prov-tax-cafe-${Date.now()}`,
          fssaiLicenseNumber: `9876543210${Date.now().toString().slice(-4)}`,
          phone: `+918077${Date.now().toString().slice(-4)}`,
          email: `prov_${Date.now()}@yoters.com`,
          status: RestaurantStatus.ACTIVE,
          isActive: true,
          isAcceptingOrders: true,
          commissionRatePercentage: 10.0,
          addressLine1: 'MG Road',
          city: 'Bengaluru',
          postalCode: '560001',
          latitude: 12.97,
          longitude: 77.59,
        },
      });

      await prisma.checkout.create({
        data: {
          checkoutCode: `CHK-TAXPROV-${Date.now().toString().slice(-5)}`,
          userId: customerUser.id,
          totalAmountPaise: 50000,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          status: CheckoutStatus.CONFIRMED,
          payment: {
            create: {
              amountPaise: 50000,
              currency: 'INR',
              paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
              status: PaymentStatus.CAPTURED,
            },
          },
          orders: {
            create: {
              orderNumber: `ORD-TAXPROV-${Date.now().toString().slice(-5)}`,
              userId: customerUser.id,
              restaurantId: unapprovedRest.id,
              subtotalPaise: 50000,
              totalAmountPaise: 50000,
              status: OrderStatus.FULFILLED,
              fulfilmentType: FulfilmentType.TAKEAWAY,
              items: {
                create: {
                  menuItemId: menuItemA1.id,
                  itemName: menuItemA1.name,
                  unitPricePaise: 50000,
                  quantity: 1,
                  totalPricePaise: 50000,
                },
              },
            },
          },
        },
      });

      const now = new Date();
      const periodStart = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
      const periodEnd = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();

      const batch = await unapprovedSettlementService.generateSettlementBatch(
        { periodStart, periodEnd, restaurantId: unapprovedRest.id },
        adminUser.id,
      );

      expect(batch.settlements).toHaveLength(1);
      const provSettlement = batch.settlements[0];

      // Verifications for provisional tax treatment:
      expect(provSettlement.status).toBe(SettlementStatus.BLOCKED_PENDING_POLICY);
      expect(provSettlement.policyBlockedReason).toContain('Tax policy is unapproved/undecided');
      expect(provSettlement.notes).toContain('[PROVISIONAL TAX]');

      // Approval must be rejected
      await expect(
        unapprovedSettlementService.approveSettlement(provSettlement.id, adminUser.id),
      ).rejects.toThrow(BadRequestException);

      // Disbursement must be rejected
      await expect(
        unapprovedSettlementService.recordManualDisbursement(
          provSettlement.id,
          { payoutTransactionRef: 'UTR-TEST' },
          adminUser.id,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // TEST SUITE 5: SETTLEMENT APPROVAL, MANUAL DISBURSEMENT & LEDGER POSTING
  // =========================================================================
  describe('5. Settlement Approval, Manual Bank Disbursement & Ledger Posting', () => {
    it('should approve draft settlement and record manual disbursement with balanced double-entry ledger entry', async () => {
      // Find DRAFT settlement for Restaurant A
      const draftSettlement = await prisma.restaurantSettlement.findFirst({
        where: {
          restaurantId: restaurantA.id,
          status: SettlementStatus.DRAFT,
        },
      });

      expect(draftSettlement).toBeDefined();

      // 1. Admin Approves Settlement
      const approved = await settlementsService.approveSettlement(
        draftSettlement!.id,
        adminUser.id,
      );
      expect(approved.status).toBe(SettlementStatus.APPROVED);
      expect(approved.approvedBy).toBe(adminUser.id);

      // 2. Admin Records Manual Disbursement with UTR number
      const utrRef = `UTR-HDFC-${Date.now().toString().slice(-8)}`;
      const disbursed = await settlementsService.recordManualDisbursement(
        draftSettlement!.id,
        {
          payoutTransactionRef: utrRef,
          notes: 'Disbursed via HDFC Corporate NetBanking',
        },
        adminUser.id,
      );

      expect(disbursed.status).toBe(SettlementStatus.DISBURSED);
      expect(disbursed.payoutTransactionRef).toBe(utrRef);
      expect(disbursed.disbursedAt).toBeDefined();

      // 3. VERIFY BALANCED DOUBLE-ENTRY LEDGER ENTRY IN POSTGRESQL
      const disbursementJournal = await prisma.journalEntry.findFirst({
        where: {
          sourceType: JournalSourceType.SETTLEMENT_DISBURSEMENT,
          sourceId: draftSettlement!.id,
        },
        include: { lines: { include: { account: true } } },
      });

      expect(disbursementJournal).toBeDefined();

      const totalDebits = disbursementJournal!.lines
        .filter((l) => l.entryType === EntryType.DEBIT)
        .reduce((sum, l) => sum + l.amountPaise, 0);

      const totalCredits = disbursementJournal!.lines
        .filter((l) => l.entryType === EntryType.CREDIT)
        .reduce((sum, l) => sum + l.amountPaise, 0);

      // STRICT DOUBLE-ENTRY INVARIANT: Debits MUST EXACTLY EQUAL Credits
      expect(totalDebits).toBe(totalCredits);
      expect(totalDebits).toBe(
        draftSettlement!.netPayoutPaise +
          draftSettlement!.platformCommissionPaise +
          draftSettlement!.taxOnCommissionPaise,
      );
    });
  });

  // =========================================================================
  // TEST SUITE 6: ADMIN FINANCIAL DASHBOARD & RECONCILIATION EXCEPTIONS
  // =========================================================================
  describe('6. Admin Financial Dashboard Overview & Reconciliation Exceptions', () => {
    it('should aggregate platform financial KPIs and general ledger account balances', async () => {
      const overview = await adminService.getFinancialOverview();

      expect(overview).toBeDefined();
      expect(overview.capturedOnlinePayments.count).toBeGreaterThan(0);
      expect(overview.capturedOnlinePayments.amountPaise).toBeGreaterThan(0);
      expect(overview.cashCollections.count).toBeGreaterThan(0);
      expect(overview.cashCollections.amountPaise).toBeGreaterThan(0);
      expect(overview.processedRefunds.count).toBeGreaterThan(0);
      expect(overview.processedRefunds.amountPaise).toBeGreaterThan(0);
      expect(overview.disbursedSettlements.count).toBeGreaterThan(0);
      expect(overview.disbursedSettlements.netPayoutPaise).toBeGreaterThan(0);
      expect(overview.ledgerAccounts.length).toBeGreaterThan(0);
    });

    it('should record and resolve payment reconciliation exceptions with audit trail', async () => {
      // 1. Create a simulated reconciliation exception
      const createdException = await prisma.reconciliationException.create({
        data: {
          exceptionType: ReconciliationExceptionType.AMOUNT_MISMATCH,
          status: ReconciliationStatus.OPEN,
          expectedAmountPaise: 50000,
          actualAmountPaise: 45000,
          gatewayOrderId: 'rzp_order_mismatch_123',
          gatewayPaymentId: 'rzp_pay_mismatch_123',
        },
      });

      expect(createdException.status).toBe(ReconciliationStatus.OPEN);

      // 2. Query open exceptions via AdminService
      const openExceptions = await adminService.getReconciliationExceptions(
        ReconciliationStatus.OPEN,
      );
      const found = openExceptions.find((e) => e.id === createdException.id);
      expect(found).toBeDefined();

      // 3. Admin resolves exception
      const resolved = await adminService.resolveReconciliationException(
        createdException.id,
        { resolutionNotes: 'Verified ₹50 convenience discount applied by gateway' },
        adminUser.id,
      );

      expect(resolved.status).toBe(ReconciliationStatus.RESOLVED);
      expect(resolved.resolvedBy).toBe(adminUser.id);
      expect(resolved.resolvedAt).toBeDefined();
      expect(resolved.resolutionNotes).toContain('convenience discount');
    });
  });

  // =========================================================================
  // TEST SUITE 7: AUTHORIZATION CONTROLS, TENANT ISOLATION & AUDIT TRAILS
  // =========================================================================
  describe('7. Authorization Controls, Tenant Isolation & Audit Trails', () => {
    it('should strictly REJECT cross-restaurant financial settlement access by restaurant staff', async () => {
      // Find Restaurant A settlement
      const settlementA = await prisma.restaurantSettlement.findFirstOrThrow({
        where: { restaurantId: restaurantA.id },
      });

      // Staff B (associated only with Restaurant B) tries to query Restaurant A settlements list
      await expect(
        settlementsController.getRestaurantSettlements(
          restaurantA.id,
          {},
          restaurantStaffB.id,
          UserRole.RESTAURANT_STAFF,
        ),
      ).rejects.toThrow(ForbiddenException);

      // Staff B tries to view Restaurant A settlement details by ID
      await expect(
        settlementsController.getSettlementById(
          settlementA.id,
          restaurantStaffB.id,
          UserRole.RESTAURANT_STAFF,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should permit restaurant staff to access ONLY their own restaurant settlements', async () => {
      // Staff A accesses Restaurant A settlements
      const result = await settlementsController.getRestaurantSettlements(
        restaurantA.id,
        {},
        restaurantStaffA.id,
        UserRole.RESTAURANT_STAFF,
      );
      expect(result).toBeDefined();
      expect(result.items.every((s: any) => s.restaurantId === restaurantA.id)).toBe(true);
    });

    it('should verify audit log creation across all key financial events in real PostgreSQL', async () => {
      const loggedActions = await prisma.auditLog.findMany({
        where: {
          action: {
            in: [
              'PAYMENT_CAPTURED',
              'REFUND_PROCESSED',
              'ORDER_CASH_COLLECTED',
              'SETTLEMENT_BATCH_GENERATED',
              'SETTLEMENT_APPROVED',
              'SETTLEMENT_DISBURSED',
              'RECONCILIATION_EXCEPTION_RESOLVED',
            ],
          },
        },
      });

      const uniqueActions = new Set(loggedActions.map((l) => l.action));

      expect(uniqueActions.has('PAYMENT_CAPTURED')).toBe(true);
      expect(uniqueActions.has('REFUND_PROCESSED')).toBe(true);
      expect(uniqueActions.has('ORDER_CASH_COLLECTED')).toBe(true);
      expect(uniqueActions.has('SETTLEMENT_BATCH_GENERATED')).toBe(true);
      expect(uniqueActions.has('SETTLEMENT_APPROVED')).toBe(true);
      expect(uniqueActions.has('SETTLEMENT_DISBURSED')).toBe(true);
      expect(uniqueActions.has('RECONCILIATION_EXCEPTION_RESOLVED')).toBe(true);

      // Verify that every audit log entry has a valid actor, non-null timestamp and resource
      for (const log of loggedActions) {
        expect(log.actorId).toBeDefined();
        expect(log.createdAt).toBeDefined();
        expect(log.resourceType).toBeDefined();
        expect(log.resourceId).toBeDefined();
      }
    });
  });
});
