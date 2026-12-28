import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  UnprocessableEntityException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { MenuService } from '../menu/menu.service';
import { AuditService } from '../audit/audit.service';
import { QrService } from '../qr/qr.service';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateCheckoutDto, OrderingChannel } from './dto/create-checkout.dto';
import {
  PaymentMethod,
  PaymentStatus,
  CheckoutStatus,
  OrderStatus,
  FulfilmentType,
} from '@prisma/client';
import * as crypto from 'crypto';

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly menuService: MenuService,
    private readonly auditService: AuditService,
    private readonly qrService: QrService,
    private readonly paymentsService: PaymentsService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private generateCode(prefix: string): string {
    const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${Date.now().toString().slice(-4)}-${randomHex}`;
  }

  /**
   * Deterministically computes a SHA-256 request fingerprint across all checkout-affecting fields.
   */
  computeRequestFingerprint(dto: CreateCheckoutDto): string {
    const childOrders = dto.childOrders || dto.orders || [];
    const normalizedOrders = childOrders.map((co) => ({
      restaurantId: co.restaurantId,
      fulfilmentType: co.fulfilmentType,
      addressId: co.addressId || null,
      tableId: co.tableId || null,
      qrToken: co.qrToken ? crypto.createHash('sha256').update(co.qrToken).digest('hex') : null,
      items: (co.items || [])
        .map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity }))
        .sort((a, b) => a.menuItemId.localeCompare(b.menuItemId)),
    })).sort((a, b) => a.restaurantId.localeCompare(b.restaurantId));

    const normalizedPayload = {
      paymentMethod: dto.paymentMethod,
      channel: dto.channel || OrderingChannel.DIRECT_API,
      childOrders: normalizedOrders,
    };

    return crypto.createHash('sha256').update(JSON.stringify(normalizedPayload)).digest('hex');
  }

  /**
   * Computes the great-circle distance between two GPS coordinates using the Haversine formula.
   * Uses straight-line distance without applying an arbitrary road multiplier.
   */
  calculateHaversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371; // Earth mean radius in kilometers
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c).toFixed(2));
  }

  private formatCheckoutResponse(
    checkout: any,
    payment: any,
    orders: any[],
    gatewayOrder?: any,
  ) {
    const subtotalPaise = (orders || []).reduce(
      (sum, o) => sum + Number(o?.subtotalPaise || 0),
      0,
    );
    return {
      id: checkout.id,
      checkoutId: checkout.id,
      checkoutCode: checkout.checkoutCode,
      subtotalPaise,
      totalAmountPaise: checkout.totalAmountPaise,
      totalTaxPaise: checkout.totalTaxPaise,
      totalDeliveryFeePaise: checkout.totalDeliveryFeePaise,
      totalPlatformFeePaise: checkout.totalPlatformFeePaise || 0,
      discountPaise: checkout.discountPaise || 0,
      formattedTotal: `₹${(checkout.totalAmountPaise / 100).toFixed(2)}`,
      paymentMethod: checkout.paymentMethod,
      paymentStatus: payment?.status || PaymentStatus.PENDING,
      orders: orders || [],
      childOrders: orders || [],
      ...(gatewayOrder ? { gatewayOrder } : {}),
    };
  }

  async validateCoupon(
    code: string,
    subtotalPaise: number,
    deliveryFeePaise = 0,
  ) {
    const cleanCode = (code || '').trim();
    if (!cleanCode) {
      throw new BadRequestException('Coupon code is required');
    }

    const now = new Date();
    const promo = await this.prisma.promotion.findFirst({
      where: {
        code: { equals: cleanCode, mode: 'insensitive' },
        status: 'ACTIVE',
        isPublished: true,
      },
    });

    if (!promo) {
      throw new BadRequestException(`Coupon "${cleanCode.toUpperCase()}" is invalid or inactive`);
    }
    if (promo.validFrom > now || promo.validUntil < now) {
      throw new BadRequestException(`Coupon "${promo.code}" has expired or is not active yet`);
    }
    if (promo.usageCount >= promo.maxUsage) {
      throw new BadRequestException(`Coupon "${promo.code}" has reached its usage limit`);
    }

    const minOrderPaise = promo.minOrderValue ? Math.round(promo.minOrderValue * 100) : 0;
    if (minOrderPaise > 0 && subtotalPaise < minOrderPaise) {
      throw new BadRequestException(
        `Minimum order of ₹${Math.round(promo.minOrderValue!)} required for "${promo.code}"`,
      );
    }

    let discountPaise = 0;
    if (promo.type === 'PERCENTAGE') {
      discountPaise = Math.round((subtotalPaise * promo.discountValue) / 100);
      if (promo.maxDiscount && promo.maxDiscount > 0) {
        discountPaise = Math.min(discountPaise, Math.round(promo.maxDiscount * 100));
      }
    } else if (promo.type === 'FIXED') {
      discountPaise = Math.round(promo.discountValue * 100);
    } else if (promo.type === 'FREE_DELIVERY') {
      discountPaise = deliveryFeePaise;
    }

    discountPaise = Math.max(0, Math.min(discountPaise, subtotalPaise + deliveryFeePaise));

    return {
      valid: true,
      promotionId: promo.id,
      code: promo.code,
      title: promo.title || promo.code,
      discountLabel: promo.discount,
      discountPaise,
    };
  }

  async createCheckout(
    userId: string,
    dto: CreateCheckoutDto,
    ipAddress?: string,
    explicitIdempotencyKey?: string,
  ) {
    const childOrders = dto.childOrders || dto.orders;
    if (!childOrders || childOrders.length === 0) {
      throw new BadRequestException('Checkout must contain at least one restaurant order');
    }

    const idempotencyKey = explicitIdempotencyKey || dto.idempotencyKey;
    const requestFingerprint = this.computeRequestFingerprint(dto);

    // 1. Database-enforced idempotency check: scope lookup to user
    if (idempotencyKey) {
      const existing = await this.prisma.checkout.findUnique({
        where: {
          userId_idempotencyKey: {
            userId,
            idempotencyKey,
          },
        },
        include: {
          payment: true,
          orders: {
            include: {
              restaurant: { select: { id: true, name: true, slug: true } },
              table: { select: { id: true, tableNumber: true, sectionName: true } },
              items: true,
              deliveryDetail: { include: { address: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (existing) {
        if (existing.requestFingerprint && existing.requestFingerprint !== requestFingerprint) {
          throw new ConflictException(
            `Idempotency key "${idempotencyKey}" was previously used for a different checkout payload`,
          );
        }

        let existingGatewayOrder;
        if (
          existing.paymentMethod === PaymentMethod.ONLINE_RAZORPAY &&
          existing.payment?.gatewayOrderId
        ) {
          const resolvedKeyId =
            (await this.paymentsService.getPublicKeyId?.()) ||
            this.configService.get<string>('razorpay.keyId') ||
            'rzp_test_placeholderKey';
          existingGatewayOrder = {
            gatewayOrderId: existing.payment.gatewayOrderId,
            amountPaise: existing.totalAmountPaise,
            currency: 'INR',
            keyId: resolvedKeyId,
          };
        }

        return this.formatCheckoutResponse(
          existing,
          existing.payment,
          existing.orders,
          existingGatewayOrder,
        );
      }
    }

    // 2. Validate all restaurants, delivery coordinates, dining tables, and snapshot items
    const preparedChildOrders = [];
    let grandSubtotalPaise = 0;
    let grandTaxPaise = 0;
    let grandDeliveryFeePaise = 0;
    let grandPlatformFeePaise = 0;
    let grandTotalAmountPaise = 0;

    // Financial & delivery configuration via Admin Settings + ConfigService fallback
    const envTaxRateBps = this.configService.get<number>('FINANCIAL_TAX_RATE_BPS', 0);
    const envDeliveryFeePaise = this.configService.get<number>('FINANCIAL_DELIVERY_FEE_PAISE', 0);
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
    const platformMaxRadiusKm = this.configService.get<number>('delivery.platformMaxRadiusKm', 15.0);
    const maxAllowedFeePaise = this.configService.get<number>('delivery.maxAllowedFeePaise', 25000);

    for (const childDto of childOrders) {
      const restaurant = await this.prisma.restaurant.findUnique({
        where: { id: childDto.restaurantId },
      });

      if (!restaurant) {
        throw new NotFoundException(`Restaurant ${childDto.restaurantId} not found`);
      }

      if (!restaurant.isAcceptingOrders) {
        throw new ConflictException(`Restaurant "${restaurant.name}" is currently closed and not accepting orders`);
      }

      if (childDto.fulfilmentType === FulfilmentType.DELIVERY) {
        if (restaurant.isDeliveryEnabled === false) {
          throw new ConflictException(`Restaurant "${restaurant.name}" does not offer delivery service`);
        }

        if (!childDto.addressId) {
          throw new BadRequestException(`Delivery address is mandatory for delivery orders at ${restaurant.name}`);
        }

        const addr = await this.prisma.address.findUnique({ where: { id: childDto.addressId } });
        if (!addr || addr.userId !== userId) {
          throw new BadRequestException(`Invalid delivery address selected for ${restaurant.name}`);
        }

        const restLat = Number(restaurant.latitude);
        const restLon = Number(restaurant.longitude);
        const addrLat = Number(addr.latitude);
        const addrLon = Number(addr.longitude);

        if (
          isNaN(restLat) || isNaN(restLon) ||
          isNaN(addrLat) || isNaN(addrLon) ||
          addrLat < -90 || addrLat > 90 ||
          addrLon < -180 || addrLon > 180 ||
          restLat < -90 || restLat > 90 ||
          restLon < -180 || restLon > 180
        ) {
          throw new BadRequestException(`Invalid GPS coordinates for delivery address or restaurant location`);
        }

        const distanceKm = this.calculateHaversineDistanceKm(restLat, restLon, addrLat, addrLon);
        const restRadiusKm = Number(restaurant.maxDeliveryRadiusKm ?? 8.0);
        const effectiveMaxRadiusKm = Math.min(restRadiusKm, platformMaxRadiusKm);

        if (distanceKm > effectiveMaxRadiusKm) {
          throw new UnprocessableEntityException(
            `Delivery address is ${distanceKm.toFixed(1)} km away from "${restaurant.name}", exceeding maximum delivery radius of ${effectiveMaxRadiusKm.toFixed(1)} km`,
          );
        }
      }

      if (childDto.fulfilmentType === FulfilmentType.DINE_IN) {
        const channel = dto.channel || OrderingChannel.DIRECT_API;

        if (channel === OrderingChannel.QR_WEB || childDto.qrToken) {
          if (!childDto.qrToken) {
            throw new BadRequestException(`QR web dine-in orders require a cryptographically signed QR token`);
          }

          // Cryptographically verify token, table, restaurant, expiry, and revocation
          const verified = await this.qrService.validateQrToken(childDto.qrToken);

          if (verified.restaurantId !== childDto.restaurantId) {
            throw new UnauthorizedException(
              `QR token restaurant (${verified.restaurantId}) does not match order restaurant (${childDto.restaurantId})`,
            );
          }

          if (childDto.tableId && verified.tableId !== childDto.tableId) {
            throw new UnauthorizedException(
              `QR token table (${verified.tableId}) does not match requested table (${childDto.tableId})`,
            );
          }

          // Assign cryptographically verified tableId from server-verified token
          childDto.tableId = verified.tableId;
        } else if (channel === OrderingChannel.CUSTOMER_MOBILE_APP) {
          // Customer mobile app manual table selection workflow:
          if (!childDto.tableId) {
            throw new BadRequestException(`Table selection is mandatory for mobile dine-in orders at ${restaurant.name}`);
          }
          const table = await this.prisma.restaurantTable.findUnique({
            where: { id: childDto.tableId },
          });
          if (!table || table.restaurantId !== childDto.restaurantId) {
            throw new BadRequestException(`Selected table does not belong to ${restaurant.name}`);
          }
          if (!table.isActive) {
            throw new ConflictException(`Table ${table.tableNumber} at ${restaurant.name} is currently out of service`);
          }
        } else {
          // Direct API requests cannot bypass channel-specific authorization!
          throw new UnauthorizedException(
            'Direct API dine-in requests are not authorized without a cryptographically verified QR token or verified mobile app session',
          );
        }
      }

      // Live price and availability validation against DB (frontend prices never trusted!)
      const itemSnapshots = await this.menuService.validateAndSnapshotItems(
        childDto.restaurantId,
        childDto.items,
      );

      const orderSubtotalPaise = itemSnapshots.reduce((acc, curr) => acc + curr.totalPricePaise, 0);

      // Financial policy: Item subtotal + approved taxes + approved delivery charges - approved discounts = child payable total
      const taxPaise = configuredTaxRateBps > 0 ? Math.round((orderSubtotalPaise * configuredTaxRateBps) / 10000) : 0;
      const resolvedDeliveryFee = overrideDeliveryFee
        ? Math.min(configuredDeliveryFeePaise, maxAllowedFeePaise)
        : restaurant.deliveryFeePaise && restaurant.deliveryFeePaise > 0
          ? Math.min(restaurant.deliveryFeePaise, maxAllowedFeePaise)
          : configuredDeliveryFeePaise;
      const deliveryFeePaise = childDto.fulfilmentType === FulfilmentType.DELIVERY ? resolvedDeliveryFee : 0;
      const platformFeePaise = configuredPlatformFeePaise;
      const childTotalAmountPaise =
        orderSubtotalPaise + taxPaise + deliveryFeePaise + platformFeePaise;

      grandSubtotalPaise += orderSubtotalPaise;
      grandTaxPaise += taxPaise;
      grandDeliveryFeePaise += deliveryFeePaise;
      grandPlatformFeePaise += platformFeePaise;
      grandTotalAmountPaise += childTotalAmountPaise;

      preparedChildOrders.push({
        restaurant,
        dto: childDto,
        itemSnapshots,
        orderSubtotalPaise,
        deliveryFeePaise,
        platformFeePaise,
        discountPaise: 0,
        taxPaise,
        totalAmountPaise: childTotalAmountPaise,
      });
    }

    let appliedPromotionId: string | null = null;
    let discountPaise = 0;
    if (dto.couponCode && dto.couponCode.trim().length > 0) {
      const couponRes = await this.validateCoupon(
        dto.couponCode,
        grandSubtotalPaise,
        grandDeliveryFeePaise,
      );
      appliedPromotionId = couponRes.promotionId;
      discountPaise = Math.min(couponRes.discountPaise, grandTotalAmountPaise);
      grandTotalAmountPaise = Math.max(0, grandTotalAmountPaise - discountPaise);
      if (preparedChildOrders.length > 0 && discountPaise > 0) {
        preparedChildOrders[0].discountPaise = Math.min(
          discountPaise,
          preparedChildOrders[0].totalAmountPaise,
        );
        preparedChildOrders[0].totalAmountPaise = Math.max(
          0,
          preparedChildOrders[0].totalAmountPaise - discountPaise,
        );
      }
    }

    const checkoutCode = this.generateCode('YOT');

    // 3. Execute ACID database transaction creating checkout, orders, items, and pending payment
    let transactionResult;
    try {
      transactionResult = await this.prisma.$transaction(async (tx) => {
        const initialCheckoutStatus =
          dto.paymentMethod === PaymentMethod.ONLINE_RAZORPAY
            ? CheckoutStatus.PAYMENT_PENDING
            : CheckoutStatus.CONFIRMED;

        const checkout = await tx.checkout.create({
          data: {
            checkoutCode,
            idempotencyKey: idempotencyKey || null,
            requestFingerprint,
            userId,
            status: initialCheckoutStatus,
            paymentMethod: dto.paymentMethod,
            totalAmountPaise: grandTotalAmountPaise,
            totalTaxPaise: grandTaxPaise,
            totalDeliveryFeePaise: grandDeliveryFeePaise,
            totalPlatformFeePaise: grandPlatformFeePaise,
            discountPaise,
          },
        });

        if (appliedPromotionId) {
          await tx.promotion.update({
            where: { id: appliedPromotionId },
            data: { usageCount: { increment: 1 } },
          });
        }

        // Insert immutable checkout_items snapshots linking items directly to checkout receipt
        for (const prep of preparedChildOrders) {
          for (const snap of prep.itemSnapshots) {
            await tx.checkoutItem.create({
              data: {
                checkoutId: checkout.id,
                restaurantId: prep.restaurant.id,
                menuItemId: snap.menuItemId,
                itemName: snap.itemName,
                unitPricePaise: snap.unitPricePaise,
                quantity: snap.quantity,
                subtotalPaise: snap.totalPricePaise,
                selectedModifiers: [],
              },
            });
          }
        }

        const createdOrders = [];

        for (const prep of preparedChildOrders) {
          const orderNumber = this.generateCode('ORD');
          const pickupCode = crypto.randomInt(1000, 9999).toString();

          const order = await tx.order.create({
            data: {
              orderNumber,
              checkoutId: checkout.id,
              restaurantId: prep.restaurant.id,
              userId,
              tableId: prep.dto.fulfilmentType === FulfilmentType.DINE_IN ? prep.dto.tableId : null,
              fulfilmentType: prep.dto.fulfilmentType,
              status: OrderStatus.PLACED,
              subtotalPaise: prep.orderSubtotalPaise,
              taxPaise: prep.taxPaise,
              deliveryFeePaise: prep.deliveryFeePaise,
              platformFeePaise: prep.platformFeePaise || 0,
              discountPaise: prep.discountPaise || 0,
              totalAmountPaise: prep.totalAmountPaise,
              pickupCode,
            },
          });

          // Insert immutable order_items snapshots
          for (const snap of prep.itemSnapshots) {
            await tx.orderItem.create({
              data: {
                orderId: order.id,
                menuItemId: snap.menuItemId,
                itemName: snap.itemName,
                unitPricePaise: snap.unitPricePaise,
                quantity: snap.quantity,
                totalPricePaise: snap.totalPricePaise,
              },
            });
          }

          // Insert status event
          await tx.orderStatusEvent.create({
            data: {
              orderId: order.id,
              newStatus: OrderStatus.PLACED,
              actorId: userId,
              notes: 'Order placed by customer at checkout',
            },
          });

          // If delivery, link address
          if (prep.dto.fulfilmentType === FulfilmentType.DELIVERY && prep.dto.addressId) {
            await tx.deliveryDetail.create({
              data: {
                orderId: order.id,
                addressId: prep.dto.addressId,
              },
            });
          }

          createdOrders.push({
            ...order,
            restaurantName: prep.restaurant.name,
            items: prep.itemSnapshots,
          });
        }

        // Create unified payment record in PENDING state
        const paymentStatus =
          dto.paymentMethod === PaymentMethod.CASH
            ? PaymentStatus.PENDING_CASH_COLLECTION
            : PaymentStatus.PENDING;

        const payment = await tx.payment.create({
          data: {
            checkoutId: checkout.id,
            paymentMethod: dto.paymentMethod,
            status: paymentStatus,
            amountPaise: grandTotalAmountPaise,
          },
        });

        return {
          checkout,
          orders: createdOrders,
          payment,
        };
      });
    } catch (err: any) {
      // Handle concurrent P2002 conflict safely
      if (err.code === 'P2002' && idempotencyKey) {
        this.logger.warn(`Concurrent checkout submission conflict on key ${idempotencyKey}. Resolving existing record.`);
        const existingAfterConflict = await this.prisma.checkout.findUnique({
          where: {
            userId_idempotencyKey: {
              userId,
              idempotencyKey,
            },
          },
          include: {
            payment: true,
            orders: {
              include: {
                restaurant: { select: { id: true, name: true, slug: true } },
                table: { select: { id: true, tableNumber: true, sectionName: true } },
                items: true,
                deliveryDetail: { include: { address: true } },
              },
            },
          },
        });

        if (existingAfterConflict) {
          if (
            existingAfterConflict.requestFingerprint &&
            existingAfterConflict.requestFingerprint !== requestFingerprint
          ) {
            throw new ConflictException(
              `Idempotency key "${idempotencyKey}" was previously used for a different checkout payload`,
            );
          }
          return this.formatCheckoutResponse(
            existingAfterConflict,
            existingAfterConflict.payment,
            existingAfterConflict.orders,
          );
        }
      }
      throw err;
    }

    // 4. Razorpay transaction separation:
    // Database transaction is committed BEFORE external gateway calls
    let gatewayOrder = undefined;
    if (dto.paymentMethod === PaymentMethod.ONLINE_RAZORPAY) {
      try {
        gatewayOrder = await this.paymentsService.createPaymentOrder(
          transactionResult.checkout.id,
          userId,
        );
      } catch (gatewayErr: any) {
        this.logger.warn(
          `Razorpay order initialization deferred or failed for checkout ${transactionResult.checkout.id}: ${gatewayErr.message}. Checkout committed safely.`,
        );
      }
    }

    // 5. Fault-isolated audit trail
    await this.auditService.logAction({
      actorId: userId,
      action: 'CHECKOUT_CREATED',
      resourceType: 'checkout',
      resourceId: transactionResult.checkout.id,
      payload: {
        code: checkoutCode,
        amount: grandTotalAmountPaise,
        childOrderCount: transactionResult.orders.length,
        idempotencyKey,
      },
      ipAddress,
    }).catch((auditErr: any) => {
      this.logger.warn(`Audit log failed for checkout ${transactionResult.checkout.id}: ${auditErr.message}`);
    });

    // 6. Post-commit Order Lifecycle Notifications (Fault-isolated)
    this.notificationsService
      .notifyCheckoutCreated({
        userId,
        checkoutCode: transactionResult.checkout.checkoutCode,
        totalAmountPaise: transactionResult.checkout.totalAmountPaise,
        childOrders: transactionResult.orders.map((o: any) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          restaurantId: o.restaurantId,
          restaurantName: o.restaurantName,
          totalAmountPaise: o.totalAmountPaise,
          itemsCount: o.items?.length || 1,
        })),
      })
      .catch((notifErr: any) => {
        this.logger.warn(
          `Post-commit notification failed for checkout ${transactionResult.checkout.id}: ${notifErr.message}. Checkout lifecycle preserved.`,
        );
      });

    return this.formatCheckoutResponse(
      transactionResult.checkout,
      transactionResult.payment,
      transactionResult.orders,
      gatewayOrder,
    );
  }

  async getMyCheckouts(userId: string) {
    return this.prisma.checkout.findMany({
      where: { userId },
      include: {
        payment: true,
        orders: {
          include: {
            restaurant: {
              select: { id: true, name: true, slug: true },
            },
            table: {
              select: { id: true, tableNumber: true, sectionName: true },
            },
            items: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getCheckoutById(checkoutId: string, userId: string) {
    const checkout = await this.prisma.checkout.findUnique({
      where: { id: checkoutId },
      include: {
        payment: true,
        orders: {
          include: {
            restaurant: {
              select: { id: true, name: true, slug: true, phone: true },
            },
            table: {
              select: { id: true, tableNumber: true, sectionName: true },
            },
            items: true,
            statusEvents: { orderBy: { createdAt: 'asc' } },
            deliveryDetail: {
              include: { address: true },
            },
          },
        },
      },
    });

    if (!checkout || checkout.userId !== userId) {
      throw new NotFoundException('Checkout record not found');
    }

    return checkout;
  }
}
