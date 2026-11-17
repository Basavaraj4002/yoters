import { Test, TestingModule } from '@nestjs/testing';
import { CartService } from './cart.service';
import { PrismaService } from '../database/prisma.service';
import { QrService } from '../qr/qr.service';
import { ConfigService } from '@nestjs/config';
import { FulfilmentType, RestaurantStatus } from '@prisma/client';
import { OrderingChannel } from '../checkout/dto/create-checkout.dto';

describe('CartService — Phase 5.4 Backend Cart Validation Domain', () => {
  let service: CartService;
  let prisma: any;
  let qrService: any;
  let configService: any;

  const mockRestaurant = {
    id: 'rest-uuid-1',
    name: 'Vidyarthi Bhavan',
    status: RestaurantStatus.ACTIVE,
    isActive: true,
    isAcceptingOrders: true,
    latitude: 12.9438,
    longitude: 77.5742,
    maxDeliveryRadiusKm: 8.0,
  };

  const mockMenuItem1 = {
    id: 'item-uuid-1',
    restaurantId: 'rest-uuid-1',
    name: 'Crispy Benne Masala Dosa',
    basePricePaise: 9500,
    isActive: true,
    isAvailable: true,
    preparationTimeMinutes: 12,
  };

  const mockMenuItem2 = {
    id: 'item-uuid-2',
    restaurantId: 'rest-uuid-1',
    name: 'Degree Filter Coffee',
    basePricePaise: 3500,
    isActive: true,
    isAvailable: true,
    preparationTimeMinutes: 5,
  };

  beforeEach(async () => {
    prisma = {
      restaurant: {
        findUnique: jest.fn(),
      },
      menuItem: {
        findUnique: jest.fn(),
      },
      address: {
        findUnique: jest.fn(),
      },
      restaurantTable: {
        findUnique: jest.fn(),
      },
      cart: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      cartItem: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
      platformConfiguration: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    };

    qrService = {
      validateQrToken: jest.fn(),
    };

    configService = {
      get: jest.fn((key: string, defaultVal: any) => {
        if (key === 'FINANCIAL_TAX_RATE_BPS') return 500; // 5%
        if (key === 'FINANCIAL_DELIVERY_FEE_PAISE') return 4000; // ₹40
        return defaultVal;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CartService,
        { provide: PrismaService, useValue: prisma },
        { provide: QrService, useValue: qrService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<CartService>(CartService);
  });

  // =========================================================================
  // 1. Valid Cart
  // =========================================================================
  describe('Criterion 1: Valid cart', () => {
    it('returns isValid: true and authoritative price breakdown for valid multi-restaurant items', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockImplementation(({ where }: any) => {
        if (where.id === mockMenuItem1.id) return Promise.resolve(mockMenuItem1);
        if (where.id === mockMenuItem2.id) return Promise.resolve(mockMenuItem2);
        return Promise.resolve(null);
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [
              { menuItemId: mockMenuItem1.id, quantity: 2, expectedUnitPricePaise: 9500 },
              { menuItemId: mockMenuItem2.id, quantity: 1, expectedUnitPricePaise: 3500 },
            ],
          },
        ],
      });

      expect(result.isValid).toBe(true);
      expect(result.priceMismatchDetected).toBe(false);
      expect(result.errors).toHaveLength(0);
      expect(result.unavailableItems).toHaveLength(0);
      expect(result.breakdown.restaurants).toHaveLength(1);

      const rBreakdown = result.breakdown.restaurants[0];
      expect(rBreakdown.subtotalPaise).toBe(2 * 9500 + 1 * 3500); // 19000 + 3500 = 22500
      expect(rBreakdown.taxPaise).toBe(Math.round((22500 * 500) / 10000)); // 1125 paise
      expect(rBreakdown.deliveryFeePaise).toBe(0); // Takeaway
      expect(rBreakdown.totalAmountPaise).toBe(22500 + 1125);
    });
  });

  // =========================================================================
  // 2. Empty Cart
  // =========================================================================
  describe('Criterion 2: Empty cart', () => {
    it('returns isValid: false and clear error message when cart is empty', async () => {
      prisma.cart.findUnique.mockResolvedValue(null);

      const result = await service.validateCart('user-1', { childOrders: [] });

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Cart is empty. Please add items before validating.');
      expect(result.breakdown.grandTotalAmountPaise).toBe(0);
    });
  });

  // =========================================================================
  // 3. Invalid Restaurant
  // =========================================================================
  describe('Criterion 3: Invalid restaurant', () => {
    it('returns isValid: false when restaurant does not exist', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(null);

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: 'non-existent-rest',
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: 'item-1', quantity: 1 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.restaurantErrors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ reason: 'RESTAURANT_NOT_FOUND' }),
        ]),
      );
    });
  });

  // =========================================================================
  // 4. Restaurant Not Accepting Orders
  // =========================================================================
  describe('Criterion 4: Restaurant not accepting orders', () => {
    it('returns isValid: false and RESTAURANT_CLOSED when restaurant is closed', async () => {
      prisma.restaurant.findUnique.mockResolvedValue({
        ...mockRestaurant,
        isAcceptingOrders: false,
      });
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1);

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.restaurantErrors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ reason: 'RESTAURANT_CLOSED' }),
        ]),
      );
    });
  });

  // =========================================================================
  // 5. Unavailable Menu Item (86-ed)
  // =========================================================================
  describe('Criterion 5: Unavailable menu item', () => {
    it('flags unavailable 86-ed items in unavailableItems and sets isValid: false', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue({
        ...mockMenuItem1,
        isAvailable: false, // 86-ed
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.unavailableItems).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            menuItemId: mockMenuItem1.id,
            reason: 'SOLD_OUT',
          }),
        ]),
      );
    });
  });

  // =========================================================================
  // 6. Deleted / Inactive Menu Item
  // =========================================================================
  describe('Criterion 6: Deleted menu item', () => {
    it('flags discontinued menu items in unavailableItems and sets isValid: false', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue({
        ...mockMenuItem1,
        isActive: false, // Discontinued
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.unavailableItems).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            menuItemId: mockMenuItem1.id,
            reason: 'DISCONTINUED',
          }),
        ]),
      );
    });
  });

  // =========================================================================
  // 7. Changed Menu Price
  // =========================================================================
  describe('Criterion 7: Changed menu price', () => {
    it('detects price mismatch when client price differs from authoritative DB price', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue({
        ...mockMenuItem1,
        basePricePaise: 11000, // Price updated to ₹110
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [
              {
                menuItemId: mockMenuItem1.id,
                quantity: 1,
                expectedUnitPricePaise: 9500, // Client thought it was ₹95
              },
            ],
          },
        ],
      });

      expect(result.priceMismatchDetected).toBe(true);
      expect(result.isValid).toBe(false);
      expect(result.breakdown.restaurants[0].items[0].priceChanged).toBe(true);
      expect(result.breakdown.restaurants[0].items[0].unitPricePaise).toBe(11000);
      expect(result.breakdown.restaurants[0].items[0].previousPricePaise).toBe(9500);
    });
  });

  // =========================================================================
  // 8. Invalid Quantity
  // =========================================================================
  describe('Criterion 8: Invalid quantity', () => {
    it('rejects items with non-positive quantities', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1);

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: mockMenuItem1.id, quantity: 0 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.itemErrors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ reason: 'INVALID_QUANTITY' }),
        ]),
      );
    });
  });

  // =========================================================================
  // 9. Quantity Exceeding Limits
  // =========================================================================
  describe('Criterion 9: Quantity exceeding limits', () => {
    it('rejects items exceeding maximum allowed quantity limit of 50', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1);

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: mockMenuItem1.id, quantity: 51 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.itemErrors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ reason: 'QUANTITY_LIMIT_EXCEEDED' }),
        ]),
      );
    });
  });

  // =========================================================================
  // 10. Unsupported Fulfilment Type / Inactive Dine-in Table
  // =========================================================================
  describe('Criterion 10: Unsupported fulfilment type / Dine-in table out of service', () => {
    it('rejects dine-in orders when selected table is out of service', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1);
      prisma.restaurantTable.findUnique.mockResolvedValue({
        id: 'table-1',
        restaurantId: mockRestaurant.id,
        tableNumber: 'T-10',
        isActive: false, // Inactive
      });

      const result = await service.validateCart('user-1', {
        channel: OrderingChannel.CUSTOMER_MOBILE_APP,
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: 'table-1',
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(
        `Table T-10 at ${mockRestaurant.name} is currently out of service`,
      );
    });
  });

  // =========================================================================
  // 11. Minimum Order Not Reached
  // =========================================================================
  describe('Criterion 11: Minimum order not reached', () => {
    it('sets isValid: false when order subtotal is below configured minimum order', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem2); // ₹35
      prisma.platformConfiguration.findUnique.mockResolvedValue({
        key: 'MINIMUM_ORDER_SUBTOTAL_PAISE',
        value: 10000, // ₹100 min order
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: mockMenuItem2.id, quantity: 1 }], // Subtotal ₹35
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.restaurantErrors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ reason: 'MINIMUM_ORDER_NOT_MET' }),
        ]),
      );
    });
  });

  // =========================================================================
  // 12. Invalid Delivery Address
  // =========================================================================
  describe('Criterion 12: Invalid delivery address', () => {
    it('rejects delivery orders when address does not belong to customer', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1);
      prisma.address.findUnique.mockResolvedValue({
        id: 'addr-attacker',
        userId: 'other-user', // Not owned
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: 'addr-attacker',
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.restaurantErrors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ reason: 'INVALID_FULFILMENT' }),
        ]),
      );
    });
  });

  // =========================================================================
  // 13. Delivery Outside Radius
  // =========================================================================
  describe('Criterion 13: Delivery outside radius', () => {
    it('rejects delivery address exceeding restaurant maximum delivery radius', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant); // 12.9438, 77.5742 (Basavanagudi)
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1);
      prisma.address.findUnique.mockResolvedValue({
        id: 'addr-far',
        userId: 'user-1',
        latitude: 13.0827, // ~19 km away (Hebbal / Yelahanka)
        longitude: 77.5877,
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: 'addr-far',
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1 }],
          },
        ],
      });

      expect(result.isValid).toBe(false);
      expect(result.restaurantErrors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ reason: 'INVALID_FULFILMENT' }),
        ]),
      );
    });
  });

  // =========================================================================
  // 14. Valid Delivery
  // =========================================================================
  describe('Criterion 14: Valid delivery', () => {
    it('approves delivery order within radius and applies delivery fee', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant); // Basavanagudi
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1);
      prisma.address.findUnique.mockResolvedValue({
        id: 'addr-near',
        userId: 'user-1',
        latitude: 12.9352, // ~1.5 km away (Jayanagar)
        longitude: 77.5815,
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: 'addr-near',
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1, expectedUnitPricePaise: 9500 }],
          },
        ],
      });

      expect(result.isValid).toBe(true);
      expect(result.breakdown.restaurants[0].deliveryFeePaise).toBe(4000);
      expect(result.breakdown.grandDeliveryFeePaise).toBe(4000);
    });
  });

  // =========================================================================
  // 15. Approved Financial Charges
  // =========================================================================
  describe('Criterion 15: Approved financial charges', () => {
    it('calculates totals strictly in integer paise without inventing unapproved charges', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1); // 9500 paise

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: mockMenuItem1.id, quantity: 2, expectedUnitPricePaise: 9500 }],
          },
        ],
      });

      const subtotal = 19000;
      const tax = Math.round((subtotal * 500) / 10000); // 950 paise
      expect(result.breakdown.grandSubtotalPaise).toBe(subtotal);
      expect(result.breakdown.grandTaxPaise).toBe(tax);
      expect(result.breakdown.grandTotalAmountPaise).toBe(subtotal + tax);
      expect(Number.isInteger(result.breakdown.grandTotalAmountPaise)).toBe(true);
    });
  });

  // =========================================================================
  // 16. Missing Financial Configuration Fallback
  // =========================================================================
  describe('Criterion 16: Missing financial configuration', () => {
    it('safely defaults fee calculations to 0 paise when configuration is unconfigured', async () => {
      configService.get.mockImplementation((_key: string, defVal: any) => defVal);
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue(mockMenuItem1);

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.DELIVERY,
            addressId: 'addr-near',
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1, expectedUnitPricePaise: 9500 }],
          },
        ],
      });

      expect(result.breakdown.grandTaxPaise).toBe(0);
      expect(result.breakdown.grandDeliveryFeePaise).toBe(0);
      expect(result.breakdown.grandTotalAmountPaise).toBe(9500);
    });
  });

  // =========================================================================
  // 17. Cart Changed Between Validation and Checkout
  // =========================================================================
  describe('Criterion 17: Cart changed detection', () => {
    it('flags price changes when item price was updated in database', async () => {
      prisma.restaurant.findUnique.mockResolvedValue(mockRestaurant);
      prisma.menuItem.findUnique.mockResolvedValue({
        ...mockMenuItem1,
        basePricePaise: 12000, // Price went up
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1, expectedUnitPricePaise: 9500 }],
          },
        ],
      });

      expect(result.priceMismatchDetected).toBe(true);
      expect(result.isValid).toBe(false);
    });
  });

  // =========================================================================
  // 18. Server-Stored Cart Retrieval
  // =========================================================================
  describe('Criterion 18: Server cart retrieval and manipulation', () => {
    it('retrieves and aggregates server-stored multi-restaurant cart', async () => {
      prisma.cart.findUnique.mockResolvedValue({
        id: 'cart-1',
        userId: 'user-1',
        items: [
          {
            id: 'ci-1',
            restaurantId: mockRestaurant.id,
            menuItemId: mockMenuItem1.id,
            quantity: 2,
            restaurant: mockRestaurant,
            menuItem: mockMenuItem1,
          },
        ],
      });

      const cart = await service.getCart('user-1');
      expect(cart.totalItems).toBe(2);
      expect(cart.grandSubtotalPaise).toBe(19000);
      expect(cart.restaurants).toHaveLength(1);
    });
  });

  // =========================================================================
  // 19. Multi-Restaurant Grouping
  // =========================================================================
  describe('Criterion 19: Multi-restaurant grouping', () => {
    it('validates multi-restaurant cart groups independently', async () => {
      const rest2 = {
        ...mockRestaurant,
        id: 'rest-uuid-2',
        name: 'Truffles',
      };
      const itemRest2 = {
        id: 'item-uuid-20',
        restaurantId: 'rest-uuid-2',
        name: 'Burger',
        basePricePaise: 25000,
        isActive: true,
        isAvailable: true,
      };

      prisma.restaurant.findUnique.mockImplementation(({ where }: any) => {
        if (where.id === mockRestaurant.id) return Promise.resolve(mockRestaurant);
        if (where.id === rest2.id) return Promise.resolve(rest2);
        return Promise.resolve(null);
      });

      prisma.menuItem.findUnique.mockImplementation(({ where }: any) => {
        if (where.id === mockMenuItem1.id) return Promise.resolve(mockMenuItem1);
        if (where.id === itemRest2.id) return Promise.resolve(itemRest2);
        return Promise.resolve(null);
      });

      const result = await service.validateCart('user-1', {
        childOrders: [
          {
            restaurantId: mockRestaurant.id,
            fulfilmentType: FulfilmentType.DINE_IN,
            tableId: 'table-1',
            items: [{ menuItemId: mockMenuItem1.id, quantity: 1, expectedUnitPricePaise: 9500 }],
          },
          {
            restaurantId: rest2.id,
            fulfilmentType: FulfilmentType.TAKEAWAY,
            items: [{ menuItemId: itemRest2.id, quantity: 1, expectedUnitPricePaise: 25000 }],
          },
        ],
      });

      expect(result.breakdown.restaurants).toHaveLength(2);
      expect(result.breakdown.grandSubtotalPaise).toBe(9500 + 25000);
    });
  });

  // =========================================================================
  // 20. Add Item Quantity Constraints
  // =========================================================================
  describe('Criterion 20: Add item quantity constraints', () => {
    it('rejects adding items when requested quantity exceeds 50', async () => {
      await expect(
        service.addItem('user-1', {
          restaurantId: mockRestaurant.id,
          menuItemId: mockMenuItem1.id,
          quantity: 51,
        }),
      ).rejects.toThrow('Quantity must be between 1 and 50');
    });
  });
});
