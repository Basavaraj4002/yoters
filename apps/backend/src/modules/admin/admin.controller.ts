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
import { RestaurantStatus, UserRole } from '@prisma/client';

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
}

