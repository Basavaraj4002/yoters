import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { MenuService } from '../menu/menu.service';
import { AuditService } from '../audit/audit.service';
import { QrService } from '../qr/qr.service';
import { CreateCheckoutDto, OrderingChannel } from './dto/create-checkout.dto';
import {
  PaymentMethod,
  PaymentStatus,
  CheckoutStatus,
  OrderStatus,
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
  ) {}

  private generateCode(prefix: string): string {
    const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${Date.now().toString().slice(-4)}-${randomHex}`;
  }

  async createCheckout(userId: string, dto: CreateCheckoutDto, ipAddress?: string) {
    if (!dto.childOrders || dto.childOrders.length === 0) {
      throw new BadRequestException('Checkout must contain at least one restaurant order');
    }

    // 1. Validate all restaurants and snapshot items
    const preparedChildOrders = [];
    let grandSubtotalPaise = 0;

    for (const childDto of dto.childOrders) {
      const restaurant = await this.prisma.restaurant.findUnique({
        where: { id: childDto.restaurantId },
      });

      if (!restaurant) {
        throw new NotFoundException(`Restaurant ${childDto.restaurantId} not found`);
      }

      if (!restaurant.isAcceptingOrders) {
        throw new ConflictException(`Restaurant "${restaurant.name}" is currently closed and not accepting orders`);
      }

      if (childDto.fulfilmentType === 'DELIVERY' && !childDto.addressId) {
        throw new BadRequestException(`Delivery address is mandatory for delivery orders at ${restaurant.name}`);
      }

      if (childDto.fulfilmentType === 'DELIVERY' && childDto.addressId) {
        const addr = await this.prisma.address.findUnique({ where: { id: childDto.addressId } });
        if (!addr || addr.userId !== userId) {
          throw new BadRequestException(`Invalid delivery address selected for ${restaurant.name}`);
        }
      }

      if (childDto.fulfilmentType === 'DINE_IN') {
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

      // Live price and availability validation
      const itemSnapshots = await this.menuService.validateAndSnapshotItems(
        childDto.restaurantId,
        childDto.items,
      );

      const orderSubtotalPaise = itemSnapshots.reduce((acc, curr) => acc + curr.totalPricePaise, 0);
      const deliveryFeePaise = childDto.fulfilmentType === 'DELIVERY' ? 4000 : 0; // ₹40 delivery fee
      const taxPaise = Math.round(orderSubtotalPaise * 0.05); // 5% GST

      grandSubtotalPaise += orderSubtotalPaise + deliveryFeePaise + taxPaise;

      preparedChildOrders.push({
        restaurant,
        dto: childDto,
        itemSnapshots,
        orderSubtotalPaise,
        deliveryFeePaise,
        taxPaise,
        totalAmountPaise: orderSubtotalPaise + deliveryFeePaise + taxPaise,
      });
    }

    const checkoutCode = this.generateCode('YOT');

    // 2. Execute ACID transaction creating parent checkout and N child orders
    const result = await this.prisma.$transaction(async (tx) => {
      // Create parent checkout
      const initialCheckoutStatus =
        dto.paymentMethod === PaymentMethod.ONLINE_RAZORPAY
          ? CheckoutStatus.PAYMENT_PENDING
          : CheckoutStatus.CONFIRMED;

      const checkout = await tx.checkout.create({
        data: {
          checkoutCode,
          userId,
          status: initialCheckoutStatus,
          paymentMethod: dto.paymentMethod,
          totalAmountPaise: grandSubtotalPaise,
        },
      });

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
            fulfilmentType: prep.dto.fulfilmentType,
            status: OrderStatus.PLACED,
            subtotalPaise: prep.orderSubtotalPaise,
            taxPaise: prep.taxPaise,
            deliveryFeePaise: prep.deliveryFeePaise,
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
        if (prep.dto.fulfilmentType === 'DELIVERY' && prep.dto.addressId) {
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

      // Create unified payment record in PENDING state (online payments must be verified via PaymentsService)
      const paymentStatus =
        dto.paymentMethod === PaymentMethod.CASH
          ? PaymentStatus.PENDING_CASH_COLLECTION
          : PaymentStatus.PENDING;

      const payment = await tx.payment.create({
        data: {
          checkoutId: checkout.id,
          paymentMethod: dto.paymentMethod,
          status: paymentStatus,
          amountPaise: grandSubtotalPaise,
        },
      });

      return {
        checkout,
        orders: createdOrders,
        payment,
      };
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'CHECKOUT_CREATED',
      resourceType: 'checkout',
      resourceId: result.checkout.id,
      payload: {
        code: checkoutCode,
        amount: grandSubtotalPaise,
        childOrderCount: result.orders.length,
      },
      ipAddress,
    });

    return {
      checkoutId: result.checkout.id,
      checkoutCode: result.checkout.checkoutCode,
      totalAmountPaise: result.checkout.totalAmountPaise,
      formattedTotal: `₹${(result.checkout.totalAmountPaise / 100).toFixed(2)}`,
      paymentMethod: result.checkout.paymentMethod,
      paymentStatus: result.payment.status,
      orders: result.orders,
    };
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

