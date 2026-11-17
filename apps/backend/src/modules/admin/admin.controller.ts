import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Request } from 'express';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ApproveRestaurantDto, SuspendRestaurantDto } from './dto/admin-actions.dto';
import {
  AdminRefundOverrideDto,
  ResolveReconciliationExceptionDto,
  AdminPaymentsFilterDto,
  AdminCashCollectionsFilterDto,
  AdminRefundsFilterDto,
} from './dto/admin-finance.dto';
import { RestaurantStatus, UserRole, ReconciliationStatus } from '@prisma/client';

@ApiTags('Platform Administration')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('restaurants')
  @ApiOperation({ summary: 'List and filter restaurants for verification/review' })
  @ApiQuery({ name: 'status', enum: RestaurantStatus, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  async listRestaurants(
    @Query('status') status?: RestaurantStatus,
    @Query('search') search?: string,
  ) {
    return this.adminService.listRestaurants(status, search);
  }

  @Get('restaurants/:id')
  @ApiOperation({ summary: 'Inspect full restaurant details, KYC documents, and staff' })
  async getRestaurantDetails(@Param('id') restaurantId: string) {
    return this.adminService.getRestaurantDetails(restaurantId);
  }

  @Post('restaurants/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve restaurant and activate for live discovery' })
  async approveRestaurant(
    @Param('id') restaurantId: string,
    @CurrentUser('id') adminUserId: string,
    @Body() dto: ApproveRestaurantDto,
    @Req() req: Request,
  ) {
    return this.adminService.approveRestaurant(restaurantId, adminUserId, dto, req.ip);
  }

  @Post('restaurants/:id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend restaurant operations' })
  async suspendRestaurant(
    @Param('id') restaurantId: string,
    @CurrentUser('id') adminUserId: string,
    @Body() dto: SuspendRestaurantDto,
    @Req() req: Request,
  ) {
    return this.adminService.suspendRestaurant(restaurantId, adminUserId, dto, req.ip);
  }

  @Get('customers')
  @ApiOperation({ summary: 'Lookup customer accounts' })
  @ApiQuery({ name: 'search', type: String, required: false })
  async listCustomers(@Query('search') search?: string) {
    return this.adminService.listCustomers(search);
  }

  @Get('customers/:id')
  @ApiOperation({ summary: 'Get customer account details and history' })
  async getCustomerDetails(@Param('id') customerId: string) {
    return this.adminService.getCustomerDetails(customerId);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Browse platform audit trail' })
  @ApiQuery({ name: 'action', type: String, required: false })
  async listAuditLogs(@Query('action') action?: string) {
    return this.adminService.listAuditLogs(action);
  }

  // =========================================================================
  // FINANCIAL OPERATIONS & CONTROLS (Phase 6)
  // =========================================================================

  @Get('finance/overview')
  @ApiOperation({ summary: 'Get aggregated financial overview, KPIs and ledger balances' })
  async getFinancialOverview() {
    return this.adminService.getFinancialOverview();
  }

  @Get('finance/payments')
  @ApiOperation({ summary: 'Browse and filter all customer checkout payments' })
  async getPayments(@Query() dto: AdminPaymentsFilterDto) {
    return this.adminService.getPayments(dto);
  }

  @Get('finance/cash-collections')
  @ApiOperation({ summary: 'Browse restaurant cash collections' })
  async getCashCollections(@Query() dto: AdminCashCollectionsFilterDto) {
    return this.adminService.getCashCollections(dto);
  }

  @Get('finance/refunds')
  @ApiOperation({ summary: 'Browse all child-order refunds' })
  async getRefunds(@Query() dto: AdminRefundsFilterDto) {
    return this.adminService.getRefunds(dto);
  }

  @Post('refunds/override')
  @ApiOperation({ summary: 'Execute manual admin refund override with audit trail' })
  async overrideRefund(
    @Body() dto: AdminRefundOverrideDto,
    @CurrentUser('id') adminUserId: string,
    @Req() req: Request,
  ) {
    return this.adminService.overrideRefund(dto, adminUserId, req.ip);
  }

  @Get('finance/reconciliation-exceptions')
  @ApiOperation({ summary: 'List payment reconciliation exceptions' })
  @ApiQuery({ name: 'status', enum: ReconciliationStatus, required: false })
  async getReconciliationExceptions(@Query('status') status?: ReconciliationStatus) {
    return this.adminService.getReconciliationExceptions(status);
  }

  @Post('finance/reconciliation-exceptions/:id/resolve')
  @ApiOperation({ summary: 'Resolve a payment reconciliation exception' })
  async resolveReconciliationException(
    @Param('id') exceptionId: string,
    @Body() dto: ResolveReconciliationExceptionDto,
    @CurrentUser('id') adminUserId: string,
  ) {
    return this.adminService.resolveReconciliationException(exceptionId, dto, adminUserId);
  }
}

