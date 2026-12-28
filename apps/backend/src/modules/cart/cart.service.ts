import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { QrService } from '../qr/qr.service';
import {
  ValidateCartDto,
  ValidateCartChildOrderDto,
  CartValidationResultDto,
  ValidatedRestaurantBreakdown,
  ValidatedItemBreakdown,
  UnavailableItemReport,
  RestaurantErrorReport,
  ItemErrorReport,
  AddCartItemDto,
  UpdateCartItemDto,
} from './dto/validate-cart.dto';
import { FulfilmentType, RestaurantStatus } from '@prisma/client';
import { OrderingChannel } from '../checkout/dto/create-checkout.dto';

@Injectable()
export class CartService {
  private readonly logger = new Logger(CartService.name);
  private static readonly MAX_QUANTITY_PER_ITEM = 50;

  constructor(
    private readonly prisma: PrismaService,
    private readonly qrService: QrService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Computes great-circle distance between two GPS coordinates using Haversine formula.
   */
  calculateHaversineDistanceKm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371; // Earth mean radius in kilometers
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c).toFixed(2));
  }

  // =========================================================================
  // AUTHORITATIVE CART VALIDATION ENGINE (Phase 5.4 Step 3 & 4)
  // =========================================================================

  async validateCart(
    userId: string,
    dto?: ValidateCartDto,
  ): Promise<CartValidationResultDto> {
    let childOrdersToValidate: ValidateCartChildOrderDto[] = [];

    if (dto?.childOrders && dto.childOrders.length > 0) {
      childOrdersToValidate = dto.childOrders;
    } else {
      // Load user's server-stored database cart
      const serverCart = await this.prisma.cart.findUnique({
        where: { userId },
        include: {
          items: {
            include: {
              menuItem: true,
              restaurant: true,
            },
          },
        },
      });

      if (serverCart && serverCart.items.length > 0) {
        // Group server cart items by restaurant
        const grouped = new Map<string, ValidateCartChildOrderDto>();
        for (const item of serverCart.items) {
          if (!grouped.has(item.restaurantId)) {
            grouped.set(item.restaurantId, {
              restaurantId: item.restaurantId,
              fulfilmentType: FulfilmentType.TAKEAWAY, // default for server cart items without explicit selection
              items: [],
            });
          }
          grouped.get(item.restaurantId)!.items.push({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
            expectedUnitPricePaise: item.menuItem.basePricePaise,
          });
        }
        childOrdersToValidate = Array.from(grouped.values());
      }
    }

    const errors: string[] = [];
    const restaurantErrors: RestaurantErrorReport[] = [];
    const itemErrors: ItemErrorReport[] = [];
    const unavailableItems: UnavailableItemReport[] = [];
    let priceMismatchDetected = false;
    let isValid = true;

    if (childOrdersToValidate.length === 0) {
      return {
        isValid: false,
        priceMismatchDetected: false,
        unavailableItems: [],
        errors: ['Cart is empty. Please add items before validating.'],
        restaurantErrors: [],
        itemErrors: [],
        breakdown: {
          restaurants: [],
          grandSubtotalPaise: 0,
          grandTaxPaise: 0,
          grandDeliveryFeePaise: 0,
          grandPlatformFeePaise: 0,
          grandTotalAmountPaise: 0,
        },
      };
    }

    const envTaxRateBps = this.configService.get<number>(
      'FINANCIAL_TAX_RATE_BPS',
      0,
    );
    const envDeliveryFeePaise = this.configService.get<number>(
      'FINANCIAL_DELIVERY_FEE_PAISE',
      0,
    );

    const feeSettingsRows = await this.prisma.setting
      ?.findMany({
        where: {
          key: {
            in: [
              'platform.feePaise',
              'platform.gstRateBps',
              'platform.defaultDeliveryFeePaise',
              'platform.overrideDeliveryFee',
            ],
          },
        },
      })
      .catch(() => []) ?? [];
    const feeMap: Record<string, number> = {};
    let overrideDeliveryFee = false;
    let hasExplicitOverrideSetting = false;
    for (const row of feeSettingsRows || []) {
      if (row.key === 'platform.overrideDeliveryFee') {
        hasExplicitOverrideSetting = true;
        overrideDeliveryFee = row.value === 'true';
        continue;
      }
      const parsed = Number(row.value);
      if (Number.isFinite(parsed) && parsed >= 0) {
        feeMap[row.key] = Math.round(parsed);
      }
    }
    if (!hasExplicitOverrideSetting && feeMap['platform.defaultDeliveryFeePaise'] !== undefined) {
      overrideDeliveryFee = true;
    }

    const configuredTaxRateBps = feeMap['platform.gstRateBps'] ?? envTaxRateBps;
    const configuredDeliveryFeePaise =
      feeMap['platform.defaultDeliveryFeePaise'] ?? envDeliveryFeePaise;
    const configuredPlatformFeePaise = feeMap['platform.feePaise'] ?? 0;

    const restaurantBreakdowns: ValidatedRestaurantBreakdown[] = [];
    let grandSubtotalPaise = 0;
    let grandTaxPaise = 0;
    let grandDeliveryFeePaise = 0;
    let grandPlatformFeePaise = 0;
    let grandTotalAmountPaise = 0;

    for (const childDto of childOrdersToValidate) {
      let isChildValid = true;
      const childErrors: string[] = [];

      // 1. Restaurant Existence
      const restaurant = await this.prisma.restaurant.findUnique({
        where: { id: childDto.restaurantId },
      });

      if (!restaurant) {
        isValid = false;
        isChildValid = false;
        const msg = `Restaurant ${childDto.restaurantId} not found`;
        errors.push(msg);
        childErrors.push(msg);
        restaurantErrors.push({
          restaurantId: childDto.restaurantId,
          reason: 'RESTAURANT_NOT_FOUND',
        });

        restaurantBreakdowns.push({
          restaurantId: childDto.restaurantId,
          restaurantName: 'Unknown Restaurant',
          isValid: false,
          fulfilmentType: childDto.fulfilmentType,
          subtotalPaise: 0,
          taxPaise: 0,
          deliveryFeePaise: 0,
          platformFeePaise: 0,
          totalAmountPaise: 0,
          errors: childErrors,
          items: [],
        });
        continue;
      }

      // 2. Restaurant Active Status
      const isStatusActive =
        restaurant.status === RestaurantStatus.ACTIVE ||
        restaurant.status === RestaurantStatus.VERIFIED;

      if (!isStatusActive || !restaurant.isActive) {
        isValid = false;
        isChildValid = false;
        const msg = `Restaurant "${restaurant.name}" is currently inactive`;
        errors.push(msg);
        childErrors.push(msg);
        restaurantErrors.push({
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          reason: 'RESTAURANT_INACTIVE',
        });
      }

      // 3. Restaurant Order Acceptance
      if (!restaurant.isAcceptingOrders) {
        isValid = false;
        isChildValid = false;
        const msg = `Restaurant "${restaurant.name}" is currently closed and not accepting orders`;
        errors.push(msg);
        childErrors.push(msg);
        restaurantErrors.push({
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          reason: 'RESTAURANT_CLOSED',
        });
      }

      // 4. Fulfilment Eligibility & Geofencing
      if (childDto.fulfilmentType === FulfilmentType.DELIVERY) {
        if (restaurant.isDeliveryEnabled === false) {
          isValid = false;
          isChildValid = false;
          const msg = `Delivery is currently not offered by "${restaurant.name}"`;
          errors.push(msg);
          childErrors.push(msg);
          restaurantErrors.push({
            restaurantId: restaurant.id,
            restaurantName: restaurant.name,
            reason: 'DELIVERY_UNAVAILABLE',
            details: { message: msg },
          });
        }

        if (!childDto.addressId) {
          isValid = false;
          isChildValid = false;
          const msg = `Delivery address is mandatory for delivery orders at ${restaurant.name}`;
          errors.push(msg);
          childErrors.push(msg);
          restaurantErrors.push({
            restaurantId: restaurant.id,
            restaurantName: restaurant.name,
            reason: 'INVALID_FULFILMENT',
            details: { field: 'addressId', message: 'Address required' },
          });
        } else {
          const address = await this.prisma.address.findUnique({
            where: { id: childDto.addressId },
          });

          if (!address || address.userId !== userId) {
            isValid = false;
            isChildValid = false;
            const msg = `Selected delivery address not found or not owned by customer for ${restaurant.name}`;
            errors.push(msg);
            childErrors.push(msg);
            restaurantErrors.push({
              restaurantId: restaurant.id,
              restaurantName: restaurant.name,
              reason: 'INVALID_FULFILMENT',
              details: { field: 'addressId', message: 'Unauthorized address' },
            });
          } else {
            const restLat = Number(restaurant.latitude);
            const restLon = Number(restaurant.longitude);
            const addrLat = Number(address.latitude);
            const addrLon = Number(address.longitude);

            if (
              isNaN(restLat) || isNaN(restLon) ||
              isNaN(addrLat) || isNaN(addrLon) ||
              addrLat < -90 || addrLat > 90 ||
              addrLon < -180 || addrLon > 180
            ) {
              isValid = false;
              isChildValid = false;
              const msg = `Invalid GPS coordinates for delivery address or restaurant`;
              errors.push(msg);
              childErrors.push(msg);
            } else {
              const distanceKm = this.calculateHaversineDistanceKm(
                restLat,
                restLon,
                addrLat,
                addrLon,
              );
              const platformMaxRadiusKm = this.configService.get<number>('delivery.platformMaxRadiusKm', 15.0);
              const restRadiusKm = Number(restaurant.maxDeliveryRadiusKm ?? 8.0);
              const effectiveMaxRadiusKm = Math.min(restRadiusKm, platformMaxRadiusKm);

              if (distanceKm > effectiveMaxRadiusKm) {
                isValid = false;
                isChildValid = false;
                const msg = `Delivery address is ${distanceKm.toFixed(1)} km from "${restaurant.name}", exceeding maximum delivery radius of ${effectiveMaxRadiusKm.toFixed(1)} km`;
                errors.push(msg);
                childErrors.push(msg);
                restaurantErrors.push({
                  restaurantId: restaurant.id,
                  restaurantName: restaurant.name,
                  reason: 'INVALID_FULFILMENT',
                  details: { distanceKm, maxRadiusKm: effectiveMaxRadiusKm },
                });
              }
            }
          }
        }
      } else if (childDto.fulfilmentType === FulfilmentType.DINE_IN) {
        const channel = dto?.channel || OrderingChannel.DIRECT_API;

        if (channel === OrderingChannel.QR_WEB || childDto.qrToken) {
          if (!childDto.qrToken) {
            isValid = false;
            isChildValid = false;
            const msg = `QR web dine-in orders require a cryptographically signed QR token`;
            errors.push(msg);
            childErrors.push(msg);
          } else {
            try {
              const verified = await this.qrService.validateQrToken(childDto.qrToken);
              if (verified.restaurantId !== childDto.restaurantId) {
                isValid = false;
                isChildValid = false;
                const msg = `QR token belongs to a different restaurant`;
                errors.push(msg);
                childErrors.push(msg);
              }
            } catch (err: any) {
              isValid = false;
              isChildValid = false;
              errors.push(`Invalid QR token: ${err.message}`);
              childErrors.push(`Invalid QR token: ${err.message}`);
            }
          }
        } else if (channel === OrderingChannel.CUSTOMER_MOBILE_APP) {
          if (!childDto.tableId) {
            isValid = false;
            isChildValid = false;
            const msg = `Table selection is mandatory for mobile dine-in orders at ${restaurant.name}`;
            errors.push(msg);
            childErrors.push(msg);
          } else {
            const table = await this.prisma.restaurantTable.findUnique({
              where: { id: childDto.tableId },
            });
            if (!table || table.restaurantId !== childDto.restaurantId) {
              isValid = false;
              isChildValid = false;
              const msg = `Selected table does not belong to ${restaurant.name}`;
              errors.push(msg);
              childErrors.push(msg);
            } else if (!table.isActive) {
              isValid = false;
              isChildValid = false;
              const msg = `Table ${table.tableNumber} at ${restaurant.name} is currently out of service`;
              errors.push(msg);
              childErrors.push(msg);
            }
          }
        }
      }

      // 5. Items Validation & Authoritative Price Snapshot
      const validatedItems: ValidatedItemBreakdown[] = [];
      let childSubtotalPaise = 0;

      for (const itemDto of childDto.items || []) {
        const itemErrorsList: string[] = [];
        let itemAvailable = true;
        let itemPriceChanged = false;

        // Quantity validity
        if (!itemDto.quantity || itemDto.quantity < 1 || !Number.isInteger(itemDto.quantity)) {
          isValid = false;
          isChildValid = false;
          itemAvailable = false;
          const msg = `Quantity for item ${itemDto.menuItemId} must be an integer >= 1`;
          errors.push(msg);
          itemErrorsList.push(msg);
          itemErrors.push({
            menuItemId: itemDto.menuItemId,
            reason: 'INVALID_QUANTITY',
          });
        } else if (itemDto.quantity > CartService.MAX_QUANTITY_PER_ITEM) {
          isValid = false;
          isChildValid = false;
          const msg = `Quantity for item ${itemDto.menuItemId} exceeds maximum limit of ${CartService.MAX_QUANTITY_PER_ITEM}`;
          errors.push(msg);
          itemErrorsList.push(msg);
          itemErrors.push({
            menuItemId: itemDto.menuItemId,
            reason: 'QUANTITY_LIMIT_EXCEEDED',
            details: { maxAllowed: CartService.MAX_QUANTITY_PER_ITEM },
          });
        }

        // Fetch DB Item
        const dbItem = await this.prisma.menuItem.findUnique({
          where: { id: itemDto.menuItemId },
        });

        if (!dbItem || dbItem.restaurantId !== childDto.restaurantId) {
          isValid = false;
          isChildValid = false;
          itemAvailable = false;
          const msg = `Menu item ${itemDto.menuItemId} not found for restaurant ${restaurant.name}`;
          errors.push(msg);
          itemErrorsList.push(msg);
          unavailableItems.push({
            menuItemId: itemDto.menuItemId,
            itemName: 'Unknown Item',
            reason: 'NOT_FOUND',
          });
          continue;
        }

        // Active / Discontinued check
        if (!dbItem.isActive) {
          isValid = false;
          isChildValid = false;
          itemAvailable = false;
          const msg = `Item "${dbItem.name}" has been discontinued`;
          errors.push(msg);
          itemErrorsList.push(msg);
          unavailableItems.push({
            menuItemId: dbItem.id,
            itemName: dbItem.name,
            reason: 'DISCONTINUED',
          });
          itemErrors.push({
            menuItemId: dbItem.id,
            itemName: dbItem.name,
            reason: 'ITEM_DISCONTINUED',
          });
        }

        // Available / 86-ed check
        if (!dbItem.isAvailable) {
          isValid = false;
          isChildValid = false;
          itemAvailable = false;
          const msg = `Item "${dbItem.name}" is currently sold out (86-ed)`;
          errors.push(msg);
          itemErrorsList.push(msg);
          unavailableItems.push({
            menuItemId: dbItem.id,
            itemName: dbItem.name,
            reason: 'SOLD_OUT',
          });
          itemErrors.push({
            menuItemId: dbItem.id,
            itemName: dbItem.name,
            reason: 'ITEM_UNAVAILABLE',
          });
        }

        // Authoritative Price Integrity Check
        const authoritativeUnitPricePaise = dbItem.basePricePaise;
        const lineTotalPaise = authoritativeUnitPricePaise * (itemDto.quantity || 1);
        childSubtotalPaise += lineTotalPaise;

        if (
          itemDto.expectedUnitPricePaise !== undefined &&
          itemDto.expectedUnitPricePaise !== authoritativeUnitPricePaise
        ) {
          priceMismatchDetected = true;
          itemPriceChanged = true;
          isValid = false;
          isChildValid = false;
          const msg = `Price for "${dbItem.name}" changed from ₹${(itemDto.expectedUnitPricePaise / 100).toFixed(2)} to ₹${(authoritativeUnitPricePaise / 100).toFixed(2)}`;
          errors.push(msg);
          itemErrorsList.push(msg);
          itemErrors.push({
            menuItemId: dbItem.id,
            itemName: dbItem.name,
            reason: 'PRICE_MISMATCH',
            details: {
              previousPricePaise: itemDto.expectedUnitPricePaise,
              currentPricePaise: authoritativeUnitPricePaise,
            },
          });
        }

        validatedItems.push({
          menuItemId: dbItem.id,
          itemName: dbItem.name,
          quantity: itemDto.quantity,
          unitPricePaise: authoritativeUnitPricePaise,
          totalPricePaise: lineTotalPaise,
          isAvailable: itemAvailable,
          priceChanged: itemPriceChanged,
          previousPricePaise: itemDto.expectedUnitPricePaise,
          errors: itemErrorsList,
        });
      }

      // 6. Minimum Order Subtotal Check (if configured)
      const platformMinSubtotalConfig = await this.prisma.platformConfiguration.findUnique({
        where: { key: 'MINIMUM_ORDER_SUBTOTAL_PAISE' },
      }).catch(() => null);

      const minOrderPaise = platformMinSubtotalConfig?.value
        ? Number(platformMinSubtotalConfig.value)
        : 0;

      if (minOrderPaise > 0 && childSubtotalPaise < minOrderPaise) {
        isValid = false;
        isChildValid = false;
        const msg = `Order subtotal for ${restaurant.name} (₹${(childSubtotalPaise / 100).toFixed(2)}) is below minimum required subtotal of ₹${(minOrderPaise / 100).toFixed(2)}`;
        errors.push(msg);
        childErrors.push(msg);
        restaurantErrors.push({
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          reason: 'MINIMUM_ORDER_NOT_MET',
          details: { currentSubtotalPaise: childSubtotalPaise, minOrderPaise },
        });
      }

      // 7. Approved Financial Calculation (Integer Paise)
      const childTaxPaise =
        configuredTaxRateBps > 0
          ? Math.round((childSubtotalPaise * configuredTaxRateBps) / 10000)
          : 0;
      const maxAllowedFeePaise = this.configService.get<number>('delivery.maxAllowedFeePaise', 25000);
      const resolvedDeliveryFee = overrideDeliveryFee
        ? Math.min(configuredDeliveryFeePaise, maxAllowedFeePaise)
        : restaurant.deliveryFeePaise && restaurant.deliveryFeePaise > 0
          ? Math.min(restaurant.deliveryFeePaise, maxAllowedFeePaise)
          : configuredDeliveryFeePaise;
      const childDeliveryFeePaise =
        childDto.fulfilmentType === FulfilmentType.DELIVERY
          ? resolvedDeliveryFee
          : 0;
      const childPlatformFeePaise = configuredPlatformFeePaise;
      const childTotalAmountPaise =
        childSubtotalPaise +
        childTaxPaise +
        childDeliveryFeePaise +
        childPlatformFeePaise;

      grandSubtotalPaise += childSubtotalPaise;
      grandTaxPaise += childTaxPaise;
      grandDeliveryFeePaise += childDeliveryFeePaise;
      grandPlatformFeePaise += childPlatformFeePaise;
      grandTotalAmountPaise += childTotalAmountPaise;

      restaurantBreakdowns.push({
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        isValid: isChildValid,
        fulfilmentType: childDto.fulfilmentType,
        subtotalPaise: childSubtotalPaise,
        taxPaise: childTaxPaise,
        deliveryFeePaise: childDeliveryFeePaise,
        platformFeePaise: childPlatformFeePaise,
        totalAmountPaise: childTotalAmountPaise,
        errors: childErrors,
        items: validatedItems,
      });
    }

    return {
      isValid,
      priceMismatchDetected,
      unavailableItems,
      errors,
      restaurantErrors,
      itemErrors,
      breakdown: {
        restaurants: restaurantBreakdowns,
        grandSubtotalPaise,
        grandTaxPaise,
        grandDeliveryFeePaise,
        grandPlatformFeePaise,
        grandTotalAmountPaise,
      },
    };
  }

  // =========================================================================
  // SERVER-STORED CART CRUD OPERATIONS (REST API Spec §4.1 - §4.2)
  // =========================================================================

  async getCart(userId: string) {
    let cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            menuItem: {
              select: {
                id: true,
                name: true,
                basePricePaise: true,
                isAvailable: true,
                isActive: true,
                dietaryType: true,
                preparationTimeMinutes: true,
              },
            },
            restaurant: {
              select: {
                id: true,
                name: true,
                slug: true,
                isAcceptingOrders: true,
              },
            },
          },
        },
      },
    });

    if (!cart) {
      cart = await this.prisma.cart.create({
        data: { userId },
        include: {
          items: {
            include: {
              menuItem: {
                select: {
                  id: true,
                  name: true,
                  basePricePaise: true,
                  isAvailable: true,
                  isActive: true,
                  dietaryType: true,
                  preparationTimeMinutes: true,
                },
              },
              restaurant: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  isAcceptingOrders: true,
                },
              },
            },
          },
        },
      });
    }

    // Group items by restaurant for multi-restaurant structure
    const groupedRestaurants = new Map<string, any>();
    let grandSubtotalPaise = 0;

    for (const item of cart.items) {
      if (!groupedRestaurants.has(item.restaurantId)) {
        groupedRestaurants.set(item.restaurantId, {
          restaurant: item.restaurant,
          items: [],
          subtotalPaise: 0,
        });
      }

      const group = groupedRestaurants.get(item.restaurantId)!;
      const lineTotalPaise = item.menuItem.basePricePaise * item.quantity;
      group.subtotalPaise += lineTotalPaise;
      grandSubtotalPaise += lineTotalPaise;

      group.items.push({
        id: item.id,
        menuItemId: item.menuItemId,
        name: item.menuItem.name,
        quantity: item.quantity,
        unitPricePaise: item.menuItem.basePricePaise,
        totalPricePaise: lineTotalPaise,
        isAvailable: item.menuItem.isAvailable && item.menuItem.isActive,
        dietaryType: item.menuItem.dietaryType,
      });
    }

    return {
      id: cart.id,
      userId: cart.userId,
      restaurants: Array.from(groupedRestaurants.values()),
      grandSubtotalPaise,
      totalItems: cart.items.reduce((sum: number, i: any) => sum + i.quantity, 0),
    };
  }

  async addItem(userId: string, dto: AddCartItemDto) {
    if (dto.quantity < 1 || dto.quantity > CartService.MAX_QUANTITY_PER_ITEM) {
      throw new BadRequestException(
        `Quantity must be between 1 and ${CartService.MAX_QUANTITY_PER_ITEM}`,
      );
    }

    const menuItem = await this.prisma.menuItem.findUnique({
      where: { id: dto.menuItemId },
      include: { restaurant: true },
    });

    if (!menuItem || menuItem.restaurantId !== dto.restaurantId) {
      throw new NotFoundException('Menu item not found for this restaurant');
    }

    if (!menuItem.isActive) {
      throw new BadRequestException(`Item "${menuItem.name}" has been discontinued`);
    }

    let cart = await this.prisma.cart.findUnique({ where: { userId } });
    if (!cart) {
      cart = await this.prisma.cart.create({ data: { userId } });
    }

    const existingItem = await this.prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        menuItemId: dto.menuItemId,
      },
    });

    if (existingItem) {
      const newQty = existingItem.quantity + dto.quantity;
      if (newQty > CartService.MAX_QUANTITY_PER_ITEM) {
        throw new BadRequestException(
          `Adding ${dto.quantity} items would exceed the maximum limit of ${CartService.MAX_QUANTITY_PER_ITEM} per item`,
        );
      }
      await this.prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQty },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          restaurantId: dto.restaurantId,
          menuItemId: dto.menuItemId,
          quantity: dto.quantity,
          selectedModifiers: dto.selectedModifiers || [],
        },
      });
    }

    return this.getCart(userId);
  }

  async updateItemQuantity(userId: string, cartItemId: string, dto: UpdateCartItemDto) {
    const item = await this.prisma.cartItem.findUnique({
      where: { id: cartItemId },
      include: { cart: true },
    });

    if (!item || item.cart.userId !== userId) {
      throw new NotFoundException('Cart item not found');
    }

    if (dto.quantity < 1 || dto.quantity > CartService.MAX_QUANTITY_PER_ITEM) {
      throw new BadRequestException(
        `Quantity must be between 1 and ${CartService.MAX_QUANTITY_PER_ITEM}`,
      );
    }

    await this.prisma.cartItem.update({
      where: { id: cartItemId },
      data: { quantity: dto.quantity },
    });

    return this.getCart(userId);
  }

  async removeItem(userId: string, cartItemId: string) {
    const item = await this.prisma.cartItem.findUnique({
      where: { id: cartItemId },
      include: { cart: true },
    });

    if (!item || item.cart.userId !== userId) {
      throw new NotFoundException('Cart item not found');
    }

    await this.prisma.cartItem.delete({
      where: { id: cartItemId },
    });

    return this.getCart(userId);
  }

  async clearCart(userId: string) {
    const cart = await this.prisma.cart.findUnique({ where: { userId } });
    if (cart) {
      await this.prisma.cartItem.deleteMany({
        where: { cartId: cart.id },
      });
    }
    return { message: 'Cart cleared successfully' };
  }
}
