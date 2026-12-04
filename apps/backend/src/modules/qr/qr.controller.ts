import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { QrService } from './qr.service';
import { Public } from '../auth/decorators/public.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../auth/guards/tenant.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Table QR Verification & Management')
@Controller()
export class QrController {
  constructor(private readonly qrService: QrService) {}

  @Get('qr/validate')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate HMAC-signed table QR token for dine-in web ordering' })
  @ApiQuery({ name: 'token', type: String, required: true, description: 'Cryptographically signed QR token' })
  @ApiResponse({ status: 200, description: 'QR token is authentic, unexpired, and valid' })
  async validateToken(@Query('token') token: string) {
    if (!token) {
      throw new BadRequestException('QR token parameter is required');
    }
    return this.qrService.validateQrToken(token);
  }

  @Post('restaurants/:restaurantId/tables/:tableId/qr/generate')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth('access-token')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Generate a new tamper-proof HMAC signed QR token for a dining table' })
  async generateToken(
    @Param('restaurantId') restaurantId: string,
    @Param('tableId') tableId: string,
    @CurrentUser('id') actorId: string,
  ) {
    if (!tableId || tableId === 'undefined') {
      throw new BadRequestException('A valid tableId path parameter is required');
    }
    return this.qrService.generateTableQrToken(restaurantId, tableId, 90, actorId);
  }

  @Post('restaurants/:restaurantId/tables/:tableId/qr/revoke')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth('access-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke all active QR tokens for a table (e.g. after security concern)' })
  async revokeTokens(
    @Param('restaurantId') restaurantId: string,
    @Param('tableId') tableId: string,
    @CurrentUser('id') actorId: string,
  ) {
    if (!tableId || tableId === 'undefined') {
      throw new BadRequestException('A valid tableId path parameter is required');
    }
    return this.qrService.revokeTableTokens(restaurantId, tableId, actorId);
  }

  @Get('restaurants/:restaurantId/tables')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'List dining tables with their current QR code status' })
  async listTables(@Param('restaurantId') restaurantId: string) {
    return this.qrService.getRestaurantTablesWithQr(restaurantId);
  }

  @Get('restaurants/:restaurantId/tables/:tableId/qr/status')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Get current QR code status and history for a specific table' })
  async getTableQrStatus(
    @Param('restaurantId') restaurantId: string,
    @Param('tableId') tableId: string,
  ) {
    return this.qrService.getTableQrStatus(restaurantId, tableId);
  }
}

