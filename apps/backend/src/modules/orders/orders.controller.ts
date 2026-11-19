import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { OrdersService } from './orders.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { RecordCashCollectionDto } from './dto/restaurant-order.dto';

@ApiTags('Customer Orders')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Public()
  @Get('public/track/:orderNumber')
  @ApiOperation({ summary: 'Public order tracking by order reference number' })
  @ApiResponse({ status: 200, description: 'Order tracking details' })
  async trackOrderPublic(@Param('orderNumber') orderNumber: string) {
    return this.ordersService.getPublicOrderTracking(orderNumber);
  }

  @Get('my-orders')
  @ApiOperation({ summary: 'Get current customer child orders with restaurant details' })
  @ApiResponse({ status: 200, description: 'Child orders retrieved successfully' })
  async getMyOrders(@CurrentUser('id') userId: string) {
    return this.ordersService.getMyOrders(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get single order tracking details with status timeline' })
  @ApiResponse({ status: 200, description: 'Order details with status events' })
  async getOrderById(
    @Param('id') orderId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.ordersService.getOrderById(orderId, userId);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel order before restaurant acceptance' })
  @ApiResponse({ status: 200, description: 'Order cancelled successfully' })
  async cancelOrder(
    @Param('id') orderId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.ordersService.cancelOrder(orderId, userId, req.ip);
  }

  @Post(':id/cash-collection')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record cash collection for a child order by authorized staff' })
  @ApiResponse({ status: 200, description: 'Cash collected successfully' })
  async recordCashCollection(
    @Param('id') orderId: string,
    @CurrentUser('id') actorId: string,
    @Body() dto: RecordCashCollectionDto,
    @Req() req: Request,
  ) {
    return this.ordersService.recordCashCollection(orderId, actorId, dto, req.ip);
  }
}

