import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { CheckoutService } from './checkout.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CreateCheckoutDto } from './dto/create-checkout.dto';

@ApiTags('Multi-Restaurant Checkout')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) { }

  @Post('apply-coupon')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate a promotional coupon code and calculate discount' })
  async applyCoupon(
    @Body() body: { code: string; subtotalPaise: number; deliveryFeePaise?: number },
  ) {
    return this.checkoutService.validateCoupon(
      body.code,
      Number(body.subtotalPaise || 0),
      Number(body.deliveryFeePaise || 0),
    );
  }

  @Post('create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create multi-restaurant checkout with atomic child orders' })
  @ApiResponse({ status: 201, description: 'Checkout and child orders created successfully' })
  async createCheckout(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateCheckoutDto,
    @Req() req: Request,
  ) {
    const headerKey = req.headers['x-idempotency-key'] as string | undefined;
    const idempotencyKey = headerKey || dto.idempotencyKey;
    return this.checkoutService.createCheckout(userId, dto, req.ip, idempotencyKey);
  }

  @Get('my-checkouts')
  @ApiOperation({ summary: 'Get current customer checkout history with aggregated orders' })
  async getMyCheckouts(@CurrentUser('id') userId: string) {
    return this.checkoutService.getMyCheckouts(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get parent checkout details with all child orders' })
  async getCheckoutById(
    @Param('id') checkoutId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.checkoutService.getCheckoutById(checkoutId, userId);
  }
}

