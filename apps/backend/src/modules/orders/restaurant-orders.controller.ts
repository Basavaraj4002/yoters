import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Request } from 'express';
import { OrdersService } from './orders.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../auth/guards/tenant.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OrderStatus, FulfilmentType } from '@prisma/client';
import { AcceptOrderDto, RejectOrderDto, UpdateOrderStatusDto, RecordCashCollectionDto } from './dto/restaurant-order.dto';

@ApiTags('Restaurant Kitchen Display System (Tenant)')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('restaurants/:restaurantId/orders')
export class RestaurantOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List and filter active kitchen orders for restaurant' })
  @ApiQuery({ name: 'status', enum: OrderStatus, required: false })
  @ApiQuery({ name: 'fulfilmentType', enum: FulfilmentType, required: false })
  @ApiResponse({ status: 200, description: 'Restaurant orders retrieved' })
  async getRestaurantOrders(
    @Param('restaurantId') restaurantId: string,
    @Query('status') status?: OrderStatus,
    @Query('fulfilmentType') fulfilmentType?: FulfilmentType,
  ) {
    return this.ordersService.getRestaurantOrders(restaurantId, status, fulfilmentType);
  }

  @Post(':orderId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept incoming order and commit kitchen preparation' })
  @ApiResponse({ status: 200, description: 'Order accepted' })
  async acceptOrder(
    @Param('restaurantId') restaurantId: string,
    @Param('orderId') orderId: string,
    @CurrentUser('id') actorId: string,
    @Body() dto: AcceptOrderDto,
    @Req() req: Request,
  ) {
    return this.ordersService.acceptOrder(restaurantId, orderId, actorId, dto, req.ip);
  }

  @Post(':orderId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject incoming order with structured business reason' })
  @ApiResponse({ status: 200, description: 'Order rejected' })
  async rejectOrder(
    @Param('restaurantId') restaurantId: string,
    @Param('orderId') orderId: string,
    @CurrentUser('id') actorId: string,
    @Body() dto: RejectOrderDto,
    @Req() req: Request,
  ) {
    return this.ordersService.rejectOrder(restaurantId, orderId, actorId, dto, req.ip);
  }

  @Patch(':orderId/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Advance order kitchen lifecycle (PREPARING, READY_FOR_PICKUP, SERVED, FULFILLED)' })
  @ApiResponse({ status: 200, description: 'Order status advanced' })
  async updateStatus(
    @Param('restaurantId') restaurantId: string,
    @Param('orderId') orderId: string,
    @CurrentUser('id') actorId: string,
    @Body() dto: UpdateOrderStatusDto,
    @Req() req: Request,
  ) {
    const riderDetails =
      dto.riderName || dto.riderPhone
        ? { riderName: dto.riderName, riderPhone: dto.riderPhone }
        : undefined;

    return riderDetails
      ? this.ordersService.updateRestaurantOrderStatus(
          restaurantId,
          orderId,
          actorId,
          dto.status,
          req.ip,
          riderDetails,
        )
      : this.ordersService.updateRestaurantOrderStatus(
          restaurantId,
          orderId,
          actorId,
          dto.status,
          req.ip,
        );
  }

  @Post(':orderId/cash-collection')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record cash collection for order by authorized restaurant staff' })
  @ApiResponse({ status: 200, description: 'Cash collected successfully' })
  async recordCashCollection(
    @Param('restaurantId') restaurantId: string,
    @Param('orderId') orderId: string,
    @CurrentUser('id') actorId: string,
    @Body() dto: RecordCashCollectionDto,
    @Req() req: Request,
  ) {
    return this.ordersService.recordCashCollection(orderId, actorId, dto, req.ip);
  }
}

