import { ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCheckoutDto, OrderingChannel } from './dto/create-checkout.dto';
import { PaymentMethod, FulfilmentType } from '@prisma/client';

describe('Checkout Contract & DTO Validation Tests (Task 6 & Task 7)', () => {
  it('validates canonical CreateCheckoutDto with childOrders and ONLINE_RAZORPAY', async () => {
    const rawPayload = {
      idempotencyKey: '7c89f5a0-9988-4e12-b123-0192837465aa',
      channel: OrderingChannel.CUSTOMER_MOBILE_APP,
      paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
      childOrders: [
        {
          restaurantId: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
          fulfilmentType: FulfilmentType.DINE_IN,
          tableId: '8a1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6e',
          items: [
            {
              menuItemId: '7a1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6f',
              quantity: 2,
            },
          ],
        },
      ],
    };

    const instance = plainToInstance(CreateCheckoutDto, rawPayload);
    const errors = await validate(instance);

    expect(errors.length).toBe(0);
    expect(instance.paymentMethod).toBe(PaymentMethod.ONLINE_RAZORPAY);
    expect(instance.childOrders?.length).toBe(1);
    expect(instance.idempotencyKey).toBe('7c89f5a0-9988-4e12-b123-0192837465aa');
  });

  it('supports legacy "ONLINE" paymentMethod mapping to ONLINE_RAZORPAY transparently', async () => {
    const rawPayload = {
      paymentMethod: 'ONLINE', // legacy frontend value
      childOrders: [
        {
          restaurantId: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
          fulfilmentType: FulfilmentType.TAKEAWAY,
          items: [
            {
              menuItemId: '7a1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6f',
              quantity: 1,
            },
          ],
        },
      ],
    };

    const instance = plainToInstance(CreateCheckoutDto, rawPayload);
    const errors = await validate(instance);

    expect(errors.length).toBe(0);
    expect(instance.paymentMethod).toBe(PaymentMethod.ONLINE_RAZORPAY);
  });

  it('supports legacy "orders" alias alongside childOrders for backward compatibility', async () => {
    const rawPayload = {
      paymentMethod: PaymentMethod.CASH,
      orders: [
        {
          restaurantId: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
          fulfilmentType: FulfilmentType.TAKEAWAY,
          items: [
            {
              menuItemId: '7a1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6f',
              quantity: 1,
            },
          ],
        },
      ],
    };

    const instance = plainToInstance(CreateCheckoutDto, rawPayload);
    const errors = await validate(instance);

    expect(errors.length).toBe(0);
    expect(instance.orders?.length).toBe(1);
  });

  it('rejects invalid UUIDs or negative quantities', async () => {
    const rawPayload = {
      paymentMethod: PaymentMethod.CASH,
      childOrders: [
        {
          restaurantId: 'not-a-uuid',
          fulfilmentType: FulfilmentType.TAKEAWAY,
          items: [
            {
              menuItemId: 'invalid-uuid',
              quantity: -5,
            },
          ],
        },
      ],
    };

    const instance = plainToInstance(CreateCheckoutDto, rawPayload);
    const errors = await validate(instance);

    expect(errors.length).toBeGreaterThan(0);
  });
});

