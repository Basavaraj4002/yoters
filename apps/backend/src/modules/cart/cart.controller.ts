import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CartService } from './cart.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  ValidateCartDto,
  AddCartItemDto,
  UpdateCartItemDto,
} from './dto/validate-cart.dto';

@ApiTags('Cart & Multi-Restaurant Basket Domain')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get('validate')
  @ApiOperation({ summary: 'Validate customer server-stored cart before checkout (REST API Spec §4.3)' })
  @ApiResponse({ status: 200, description: 'Cart validation breakdown and status' })
  async validateServerCart(@CurrentUser('id') userId: string) {
    return this.cartService.validateCart(userId);
  }

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate explicit in-flight multi-restaurant cart payload before checkout' })
  @ApiResponse({ status: 200, description: 'Authoritative validation breakdown, price integrity, and errors' })
  async validateCartPayload(
    @CurrentUser('id') userId: string,
    @Body() dto: ValidateCartDto,
  ) {
    return this.cartService.validateCart(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get current customer active multi-restaurant cart (REST API Spec §4.1)' })
  @ApiResponse({ status: 200, description: 'Itemized cart breakdown grouped by restaurant' })
  async getCart(@CurrentUser('id') userId: string) {
    return this.cartService.getCart(userId);
  }

  @Post('items')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add item to customer multi-restaurant cart (REST API Spec §4.2)' })
  @ApiResponse({ status: 200, description: 'Item added and updated cart returned' })
  async addItem(
    @CurrentUser('id') userId: string,
    @Body() dto: AddCartItemDto,
  ) {
    return this.cartService.addItem(userId, dto);
  }

  @Patch('items/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update cart item quantity' })
  @ApiResponse({ status: 200, description: 'Quantity updated and updated cart returned' })
  async updateItemQuantity(
    @CurrentUser('id') userId: string,
    @Param('id') cartItemId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.cartService.updateItemQuantity(userId, cartItemId, dto);
  }

  @Delete('items/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove item from customer cart' })
  @ApiResponse({ status: 200, description: 'Item removed and updated cart returned' })
  async removeItem(
    @CurrentUser('id') userId: string,
    @Param('id') cartItemId: string,
  ) {
    return this.cartService.removeItem(userId, cartItemId);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear all items from current cart' })
  @ApiResponse({ status: 200, description: 'Cart cleared' })
  async clearCart(@CurrentUser('id') userId: string) {
    return this.cartService.clearCart(userId);
  }
}
