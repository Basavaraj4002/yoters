import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { SettlementsService } from './settlements.service';
import {
  GenerateSettlementBatchDto,
  DisburseSettlementDto,
  CancelSettlementDto,
  SettlementFilterDto,
} from './dto/settlement.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

@ApiTags('Restaurant Settlements')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class SettlementsController {
  constructor(
    private readonly settlementsService: SettlementsService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('settlements/generate-batch')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Generate settlement batch for period (Admin only)' })
  async generateSettlementBatch(
    @Body() dto: GenerateSettlementBatchDto,
    @CurrentUser('id') adminUserId: string,
    @Req() req: Request,
  ) {
    return this.settlementsService.generateSettlementBatch(dto, adminUserId, req.ip);
  }

  @Get('settlements')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'List settlements with optional filters (Admin only)' })
  async getSettlements(@Query() dto: SettlementFilterDto) {
    return this.settlementsService.getSettlements(dto);
  }

  @Get('settlements/:id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF)
  @ApiOperation({ summary: 'Get settlement by ID with item breakdown' })
  async getSettlementById(
    @Param('id') settlementId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole,
  ) {
    const settlement = await this.settlementsService.getSettlementById(settlementId);

    // Tenant authorization check: If not platform admin, must be member of this restaurant
    if (userRole !== UserRole.ADMIN && userRole !== UserRole.SUPER_ADMIN) {
      const membership = await this.prisma.restaurantUser.findUnique({
        where: {
          restaurantId_userId: {
            restaurantId: settlement.restaurantId,
            userId,
          },
        },
      });

      if (!membership) {
        throw new ForbiddenException('Tenant access denied: You are not authorized for this settlement');
      }
    }

    return settlement;
  }

  @Post('settlements/:id/approve')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Approve settlement draft for payout (Admin only)' })
  async approveSettlement(
    @Param('id') settlementId: string,
    @CurrentUser('id') adminUserId: string,
    @Req() req: Request,
  ) {
    return this.settlementsService.approveSettlement(settlementId, adminUserId, req.ip);
  }

  @Post('settlements/:id/disburse')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Record manual bank disbursement for approved settlement (Admin only)' })
  async recordManualDisbursement(
    @Param('id') settlementId: string,
    @Body() dto: DisburseSettlementDto,
    @CurrentUser('id') adminUserId: string,
    @Req() req: Request,
  ) {
    return this.settlementsService.recordManualDisbursement(settlementId, dto, adminUserId, req.ip);
  }

  @Post('settlements/:id/cancel')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Cancel settlement draft and release orders (Admin only)' })
  async cancelSettlement(
    @Param('id') settlementId: string,
    @Body() dto: CancelSettlementDto,
    @CurrentUser('id') adminUserId: string,
    @Req() req: Request,
  ) {
    return this.settlementsService.cancelSettlement(settlementId, dto, adminUserId, req.ip);
  }

  @Get('restaurants/:restaurantId/settlements')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF)
  @ApiOperation({ summary: 'List settlements for a specific restaurant' })
  async getRestaurantSettlements(
    @Param('restaurantId') restaurantId: string,
    @Query() dto: SettlementFilterDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole,
  ) {
    if (userRole !== UserRole.ADMIN && userRole !== UserRole.SUPER_ADMIN) {
      const membership = await this.prisma.restaurantUser.findUnique({
        where: {
          restaurantId_userId: {
            restaurantId,
            userId,
          },
        },
      });

      if (!membership) {
        throw new ForbiddenException('Tenant access denied: You are not authorized for this restaurant');
      }
    }

    return this.settlementsService.getRestaurantSettlements(restaurantId, dto);
  }
}
