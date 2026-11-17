import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsService } from './notifications.service';
import { PUSH_NOTIFICATION_PROVIDER_TOKEN } from './interfaces/push-notification-provider.interface';
import { MockPushAdapter } from './adapters/mock-push.adapter';

describe('NotificationsService — Phase 5.5 Order Lifecycle Notifications', () => {
  let service: NotificationsService;
  let mockPush: MockPushAdapter;

  beforeEach(async () => {
    mockPush = new MockPushAdapter();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: PUSH_NOTIFICATION_PROVIDER_TOKEN,
          useValue: mockPush,
        },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  afterEach(() => {
    mockPush.clear();
  });

  describe('1. notifyCheckoutCreated', () => {
    it('dispatches customer confirmation and individual restaurant alerts with tenant isolation', async () => {
      const result = await service.notifyCheckoutCreated({
        userId: 'user-cust-1',
        checkoutCode: 'CHK-2026-X01',
        totalAmountPaise: 42500, // ₹425
        customerDeviceToken: 'fcm-device-cust-token-1234567890',
        childOrders: [
          {
            id: 'ord-1',
            orderNumber: 'ORD-A01',
            restaurantId: 'rest-vidyarthi',
            restaurantName: 'Vidyarthi Bhavan',
            totalAmountPaise: 25000,
            itemsCount: 2,
          },
          {
            id: 'ord-2',
            orderNumber: 'ORD-B02',
            restaurantId: 'rest-truffles',
            restaurantName: 'Truffles',
            totalAmountPaise: 17500,
            itemsCount: 1,
          },
        ],
      });

      expect(result).toBe(true);

      // Verify Customer Message
      expect(mockPush.sentDeviceMessages).toHaveLength(1);
      const custMsg = mockPush.sentDeviceMessages[0];
      expect(custMsg.deviceToken).toBe('fcm-device-cust-token-1234567890');
      expect(custMsg.payload.title).toBe('Order Placed Successfully');
      expect(custMsg.payload.body).toContain('CHK-2026-X01');
      expect(custMsg.payload.body).toContain('₹425');
      expect(custMsg.payload.body).toContain('2 restaurants');

      // Verify Restaurant Messages (Strict Tenant Scoping)
      expect(mockPush.sentTopicMessages).toHaveLength(2);

      const vidyarthiMsg = mockPush.sentTopicMessages.find(
        (m) => m.topic === 'restaurant_rest-vidyarthi',
      );
      expect(vidyarthiMsg).toBeDefined();
      expect(vidyarthiMsg!.payload.title).toBe('New Order Received: #ORD-A01');
      expect(vidyarthiMsg!.payload.body).toContain('2 items');
      expect(vidyarthiMsg!.payload.body).toContain('₹250');
      expect(vidyarthiMsg!.payload.data?.restaurantId).toBe('rest-vidyarthi');

      const trufflesMsg = mockPush.sentTopicMessages.find(
        (m) => m.topic === 'restaurant_rest-truffles',
      );
      expect(trufflesMsg).toBeDefined();
      expect(trufflesMsg!.payload.title).toBe('New Order Received: #ORD-B02');
      expect(trufflesMsg!.payload.body).toContain('1 item');
      expect(trufflesMsg!.payload.body).toContain('₹175');
      expect(trufflesMsg!.payload.data?.restaurantId).toBe('rest-truffles');
    });

    it('safely handles missing customer device token by skipping device push and delivering restaurant topics', async () => {
      const result = await service.notifyCheckoutCreated({
        userId: 'user-cust-1',
        checkoutCode: 'CHK-2026-X02',
        totalAmountPaise: 15000,
        childOrders: [
          {
            id: 'ord-3',
            orderNumber: 'ORD-C03',
            restaurantId: 'rest-ctr',
            restaurantName: 'CTR',
            totalAmountPaise: 15000,
            itemsCount: 1,
          },
        ],
      });

      expect(result).toBe(true);
      expect(mockPush.sentDeviceMessages).toHaveLength(0);
      expect(mockPush.sentTopicMessages).toHaveLength(1);
      expect(mockPush.sentTopicMessages[0].topic).toBe('restaurant_rest-ctr');
    });

    it('guarantees fault isolation if push provider throws', async () => {
      jest
        .spyOn(mockPush, 'sendToTopic')
        .mockRejectedValueOnce(new Error('FCM Gateway Timeout'));

      const result = await service.notifyCheckoutCreated({
        userId: 'user-cust-1',
        checkoutCode: 'CHK-FAIL-01',
        totalAmountPaise: 10000,
        childOrders: [
          {
            id: 'ord-fail',
            orderNumber: 'ORD-F01',
            restaurantId: 'rest-fail',
            restaurantName: 'Fail Rest',
            totalAmountPaise: 10000,
            itemsCount: 1,
          },
        ],
      });

      // Must NOT throw exception to caller
      expect(result).toBe(false);
    });
  });

  describe('2. notifyOrderAccepted', () => {
    it('dispatches acceptance alert to customer with estimated prep time', async () => {
      const result = await service.notifyOrderAccepted({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        estimatedReadyMinutes: 20,
        customerDeviceToken: 'cust-token-abc',
      });

      expect(result).toBe(true);
      expect(mockPush.sentDeviceMessages).toHaveLength(1);
      const msg = mockPush.sentDeviceMessages[0];
      expect(msg.payload.title).toBe('Order Accepted: Vidyarthi Bhavan');
      expect(msg.payload.body).toContain('~20 mins');
      expect(msg.payload.data?.status).toBe('ACCEPTED');
    });

    it('returns false without throwing when device token is omitted', async () => {
      const result = await service.notifyOrderAccepted({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
      });

      expect(result).toBe(false);
      expect(mockPush.sentDeviceMessages).toHaveLength(0);
    });
  });

  describe('3. notifyOrderRejected', () => {
    it('dispatches rejection alert with reason and refund notification', async () => {
      const result = await service.notifyOrderRejected({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        reason: 'Kitchen is overwhelmed with peak dine-in rush',
        refundInitiated: true,
        customerDeviceToken: 'cust-token-abc',
      });

      expect(result).toBe(true);
      const msg = mockPush.sentDeviceMessages[0];
      expect(msg.payload.title).toBe('Order Update: Vidyarthi Bhavan');
      expect(msg.payload.body).toContain('Kitchen is overwhelmed');
      expect(msg.payload.body).toContain('refund has been automatically initiated');
      expect(msg.payload.data?.status).toBe('REJECTED');
    });
  });

  describe('4. notifyOrderPreparing', () => {
    it('dispatches food preparation alert to customer', async () => {
      const result = await service.notifyOrderPreparing({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        customerDeviceToken: 'cust-token-abc',
      });

      expect(result).toBe(true);
      const msg = mockPush.sentDeviceMessages[0];
      expect(msg.payload.title).toBe('Kitchen Preparing: Vidyarthi Bhavan');
      expect(msg.payload.body).toContain('being prepared');
    });
  });

  describe('5. notifyOrderReadyForPickup', () => {
    it('formats serving text for dine-in orders', async () => {
      await service.notifyOrderReadyForPickup({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        fulfilmentType: 'DINE_IN',
        customerDeviceToken: 'cust-token-abc',
      });

      const msg = mockPush.sentDeviceMessages[0];
      expect(msg.payload.body).toContain('ready to be served to your table');
    });

    it('formats pickup text for takeaway orders', async () => {
      await service.notifyOrderReadyForPickup({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        fulfilmentType: 'TAKEAWAY',
        customerDeviceToken: 'cust-token-abc',
      });

      const msg = mockPush.sentDeviceMessages[0];
      expect(msg.payload.body).toContain('ready for pickup at the counter');
    });
  });

  describe('6. notifyOrderOutForDelivery & notifyOrderFulfilled', () => {
    it('dispatches out for delivery alert', async () => {
      await service.notifyOrderOutForDelivery({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        customerDeviceToken: 'cust-token-abc',
      });

      const msg = mockPush.sentDeviceMessages[0];
      expect(msg.payload.title).toBe('Out for Delivery: Vidyarthi Bhavan');
    });

    it('dispatches fulfilled alert', async () => {
      await service.notifyOrderFulfilled({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        customerDeviceToken: 'cust-token-abc',
      });

      const msg = mockPush.sentDeviceMessages[0];
      expect(msg.payload.title).toBe('Order Completed: Vidyarthi Bhavan');
      expect(msg.payload.body).toContain('Enjoy your meal');
    });
  });

  describe('7. notifyOrderCancelledByCustomer', () => {
    it('notifies customer and immediately alerts restaurant kitchen topic not to prepare', async () => {
      const result = await service.notifyOrderCancelledByCustomer({
        orderId: 'ord-1',
        orderNumber: 'ORD-A01',
        restaurantId: 'rest-vidyarthi',
        restaurantName: 'Vidyarthi Bhavan',
        customerDeviceToken: 'cust-token-abc',
      });

      expect(result).toBe(true);

      // Customer message
      expect(mockPush.sentDeviceMessages).toHaveLength(1);
      expect(mockPush.sentDeviceMessages[0].payload.body).toContain('cancelled successfully');

      // Kitchen alert
      expect(mockPush.sentTopicMessages).toHaveLength(1);
      const kitchenMsg = mockPush.sentTopicMessages[0];
      expect(kitchenMsg.topic).toBe('restaurant_rest-vidyarthi');
      expect(kitchenMsg.payload.title).toBe('Order Cancelled: #ORD-A01');
      expect(kitchenMsg.payload.body).toContain('Do not prepare this order');
    });
  });

  describe('8. notifyParentCheckoutStatus', () => {
    it('notifies customer with humanized status descriptions', async () => {
      await service.notifyParentCheckoutStatus({
        checkoutId: 'chk-1',
        checkoutCode: 'CHK-999',
        newStatus: 'PARTIALLY_ACCEPTED',
        customerDeviceToken: 'cust-token-abc',
      });

      const msg = mockPush.sentDeviceMessages[0];
      expect(msg.payload.body).toContain('partially accepted by restaurants');
    });
  });
});
