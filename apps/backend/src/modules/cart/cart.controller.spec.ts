import { Test, TestingModule } from '@nestjs/testing';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { FulfilmentType } from '@prisma/client';

describe('CartController', () => {
  let controller: CartController;
  let cartService: any;

  const mockValidationResult = {
    isValid: true,
    priceMismatchDetected: false,
    unavailableItems: [],
    errors: [],
    restaurantErrors: [],
    itemErrors: [],
    breakdown: {
      restaurants: [],
      grandSubtotalPaise: 0,
      grandTaxPaise: 0,
      grandDeliveryFeePaise: 0,
      grandTotalAmountPaise: 0,
    },
  };

  beforeEach(async () => {
    cartService = {
      validateCart: jest.fn().mockResolvedValue(mockValidationResult),
      getCart: jest.fn().mockResolvedValue({ id: 'cart-1', restaurants: [], totalItems: 0 }),
      addItem: jest.fn().mockResolvedValue({ id: 'cart-1', restaurants: [], totalItems: 1 }),
      updateItemQuantity: jest.fn().mockResolvedValue({ id: 'cart-1', restaurants: [], totalItems: 2 }),
      removeItem: jest.fn().mockResolvedValue({ id: 'cart-1', restaurants: [], totalItems: 0 }),
      clearCart: jest.fn().mockResolvedValue({ message: 'Cart cleared successfully' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CartController],
      providers: [{ provide: CartService, useValue: cartService }],
    }).compile();

    controller = module.get<CartController>(CartController);
  });

  it('delegates GET /cart/validate to cartService.validateCart with customer ID', async () => {
    const res = await controller.validateServerCart('user-101');
    expect(cartService.validateCart).toHaveBeenCalledWith('user-101');
    expect(res).toBe(mockValidationResult);
  });

  it('delegates POST /cart/validate to cartService.validateCart with payload', async () => {
    const payload = {
      childOrders: [
        {
          restaurantId: 'rest-1',
          fulfilmentType: FulfilmentType.TAKEAWAY,
          items: [{ menuItemId: 'item-1', quantity: 2 }],
        },
      ],
    };
    const res = await controller.validateCartPayload('user-101', payload);
    expect(cartService.validateCart).toHaveBeenCalledWith('user-101', payload);
    expect(res).toBe(mockValidationResult);
  });

  it('delegates GET /cart to cartService.getCart', async () => {
    const res = await controller.getCart('user-101');
    expect(cartService.getCart).toHaveBeenCalledWith('user-101');
    expect(res.id).toBe('cart-1');
  });

  it('delegates POST /cart/items to cartService.addItem', async () => {
    const dto = { restaurantId: 'rest-1', menuItemId: 'item-1', quantity: 1 };
    await controller.addItem('user-101', dto);
    expect(cartService.addItem).toHaveBeenCalledWith('user-101', dto);
  });

  it('delegates PATCH /cart/items/:id to cartService.updateItemQuantity', async () => {
    await controller.updateItemQuantity('user-101', 'item-uuid-1', { quantity: 3 });
    expect(cartService.updateItemQuantity).toHaveBeenCalledWith('user-101', 'item-uuid-1', { quantity: 3 });
  });

  it('delegates DELETE /cart/items/:id to cartService.removeItem', async () => {
    await controller.removeItem('user-101', 'item-uuid-1');
    expect(cartService.removeItem).toHaveBeenCalledWith('user-101', 'item-uuid-1');
  });

  it('delegates DELETE /cart to cartService.clearCart', async () => {
    const res = await controller.clearCart('user-101');
    expect(cartService.clearCart).toHaveBeenCalledWith('user-101');
    expect(res.message).toBe('Cart cleared successfully');
  });
});
