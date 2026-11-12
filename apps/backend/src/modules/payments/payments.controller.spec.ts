import { Test, TestingModule } from '@nestjs/testing';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { BadRequestException } from '@nestjs/common';

describe('PaymentsController', () => {
  let controller: PaymentsController;
  let service: any;

  beforeEach(async () => {
    service = {
      createPaymentOrder: jest.fn().mockResolvedValue({
        gatewayOrderId: 'order_mock_123',
        amountPaise: 50000,
        currency: 'INR',
        keyId: 'rzp_test_mock',
      }),
      verifyPaymentSignature: jest.fn().mockResolvedValue({
        success: true,
        message: 'Payment verified and captured successfully',
        checkoutId: 'chk-1',
        status: 'CAPTURED',
      }),
      processWebhook: jest.fn().mockResolvedValue({
        received: true,
        processed: true,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [{ provide: PaymentsService, useValue: service }],
    }).compile();

    controller = module.get<PaymentsController>(PaymentsController);
  });

  it('delegates createPaymentOrder to service', async () => {
    const result = await controller.createPaymentOrder('user-1', {
      checkoutId: 'chk-1',
    });
    expect(result.gatewayOrderId).toBe('order_mock_123');
    expect(service.createPaymentOrder).toHaveBeenCalledWith('chk-1', 'user-1');
  });

  it('delegates verifyPayment to service', async () => {
    const result = await controller.verifyPayment('user-1', {
      checkoutId: 'chk-1',
      gatewayOrderId: 'order_123',
      gatewayPaymentId: 'pay_123',
      gatewaySignature: 'sig_123',
    });
    expect(result.success).toBe(true);
    expect(service.verifyPaymentSignature).toHaveBeenCalledWith('user-1', {
      checkoutId: 'chk-1',
      gatewayOrderId: 'order_123',
      gatewayPaymentId: 'pay_123',
      gatewaySignature: 'sig_123',
    });
  });

  it('rejects webhook without signature header', async () => {
    const req: any = { rawBody: Buffer.from('{}') };
    await expect(controller.handleRazorpayWebhook(req, undefined as any)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('delegates valid webhook to service with raw body and signature', async () => {
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured' }));
    const req: any = { rawBody };
    const result = await controller.handleRazorpayWebhook(req, 'valid_signature');
    expect(result).toEqual({ received: true, processed: true });
    expect(service.processWebhook).toHaveBeenCalledWith(rawBody, 'valid_signature');
  });
});
