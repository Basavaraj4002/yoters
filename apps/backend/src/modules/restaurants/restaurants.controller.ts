import {
  Controller,
  Post,
  Get,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { RestaurantsService } from './restaurants.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../auth/guards/tenant.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { OnboardRestaurantDto } from './dto/onboard-restaurant.dto';
import { UpdateRestaurantProfileDto } from './dto/update-restaurant-profile.dto';
import { SetOperatingHoursDto } from './dto/set-operating-hours.dto';
import { UploadDocumentDto } from './dto/upload-document.dto';
import { AddStaffDto } from './dto/staff-management.dto';
import { CreateTableDto, UpdateTableDto, UpdateTableStatusDto } from './dto/table-management.dto';
import { CreateOutletDto } from './dto/create-outlet.dto';

@ApiTags('Restaurant Onboarding & Management')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('restaurants')
export class RestaurantsController {
  constructor(private readonly restaurantsService: RestaurantsService) {}

  @Post('onboard')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new restaurant (Promotes caller to RESTAURANT_OWNER)' })
  @ApiResponse({ status: 201, description: 'Restaurant submitted for approval' })
  async onboardRestaurant(
    @CurrentUser('id') userId: string,
    @Body() dto: OnboardRestaurantDto,
    @Req() req: Request,
  ) {
    return this.restaurantsService.onboardRestaurant(userId, dto, req.ip);
  }

  @Get('my-restaurants')
  @ApiOperation({ summary: 'List all restaurants where caller has ownership or staff role' })
  async getMyRestaurants(@CurrentUser('id') userId: string) {
    return this.restaurantsService.getMyRestaurants(userId);
  }

  @Get('owner/overview')
  @ApiOperation({ summary: 'Get overall and per-outlet metrics, staff, and recent orders across all owned outlets' })
  async getOwnerOverview(@CurrentUser('id') userId: string) {
    return this.restaurantsService.getOwnerOverview(userId);
  }

  @Post('owner/outlets')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Quick-add a new outlet/branch under the current owner with optional manager login' })
  async createOwnerOutlet(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateOutletDto,
    @Req() req: Request,
  ) {
    return this.restaurantsService.createOwnerOutlet(userId, dto, req.ip);
  }

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'List all active restaurants for public customer discovery' })
  async getPublicRestaurants(
    @Query('city') city?: string,
    @Query('search') search?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radiusKm') radiusKm?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLat = lat !== undefined ? Number(lat) : undefined;
    const parsedLng = lng !== undefined ? Number(lng) : undefined;
    const parsedRadius = radiusKm !== undefined ? Number(radiusKm) : undefined;
    const parsedPage = page !== undefined ? Number(page) : undefined;
    const parsedLimit = limit !== undefined ? Number(limit) : undefined;
    return this.restaurantsService.getPublicRestaurants(
      city,
      search,
      Number.isFinite(parsedLat) ? parsedLat : undefined,
      Number.isFinite(parsedLng) ? parsedLng : undefined,
      Number.isFinite(parsedRadius) ? parsedRadius : undefined,
      Number.isFinite(parsedPage) ? parsedPage : undefined,
      Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    );
  }

  @Public()
  @Get(':id/tables')
  @ApiOperation({ summary: 'Get active tables for dine-in selection' })
  async getRestaurantTables(@Param('id') restaurantId: string) {
    return this.restaurantsService.getRestaurantTables(restaurantId);
  }

  @UseGuards(TenantGuard)
  @Get(':id/tables/all')
  @ApiOperation({ summary: 'Get all dining tables for staff table management' })
  async getAllRestaurantTables(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.restaurantsService.getAllRestaurantTables(restaurantId, userId);
  }

  @UseGuards(TenantGuard)
  @Post(':id/tables')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new dining table for restaurant' })
  async createTable(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateTableDto,
    @Req() req: Request,
  ) {
    return this.restaurantsService.createTable(restaurantId, userId, dto, req.ip);
  }

  @UseGuards(TenantGuard)
  @Patch(':id/tables/:tableId')
  @ApiOperation({ summary: 'Update dining table details (table number, capacity, section)' })
  async updateTable(
    @Param('id') restaurantId: string,
    @Param('tableId') tableId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateTableDto,
    @Req() req: Request,
  ) {
    return this.restaurantsService.updateTable(restaurantId, tableId, userId, dto, req.ip);
  }

  @UseGuards(TenantGuard)
  @Patch(':id/tables/:tableId/status')
  @ApiOperation({ summary: 'Activate or deactivate a dining table' })
  async updateTableStatus(
    @Param('id') restaurantId: string,
    @Param('tableId') tableId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateTableStatusDto,
    @Req() req: Request,
  ) {
    return this.restaurantsService.updateTableStatus(restaurantId, tableId, userId, dto.isActive, req.ip);
  }

  @UseGuards(TenantGuard)
  @Delete(':id/tables/:tableId')
  @ApiOperation({ summary: 'Delete a dining table' })
  async deleteTable(
    @Param('id') restaurantId: string,
    @Param('tableId') tableId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.restaurantsService.deleteTable(restaurantId, tableId, userId, req.ip);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get restaurant profile details' })
  async getRestaurantById(@Param('id') restaurantId: string) {
    return this.restaurantsService.getRestaurantById(restaurantId);
  }

  @UseGuards(TenantGuard)
  @Put(':id/profile')
  @ApiOperation({ summary: 'Update restaurant details (Owner/Manager only)' })
  async updateProfile(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateRestaurantProfileDto,
    @Req() req: Request,
  ) {
    return this.restaurantsService.updateProfile(restaurantId, userId, dto, req.ip);
  }

  @UseGuards(TenantGuard)
  @Put(':id/hours')
  @ApiOperation({ summary: 'Set weekly operating hours (Owner/Manager only)' })
  async setOperatingHours(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: SetOperatingHoursDto,
  ) {
    return this.restaurantsService.setOperatingHours(restaurantId, userId, dto);
  }

  @UseGuards(TenantGuard)
  @Post(':id/documents')
  @ApiOperation({ summary: 'Upload KYC verification documents (FSSAI, GST, Bank)' })
  async uploadDocument(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UploadDocumentDto,
  ) {
    return this.restaurantsService.uploadDocument(restaurantId, userId, dto);
  }

  @UseGuards(TenantGuard)
  @Get(':id/staff')
  @ApiOperation({ summary: 'List all staff members for this restaurant' })
  async getStaff(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.restaurantsService.getStaff(restaurantId, userId);
  }

  @UseGuards(TenantGuard)
  @Post(':id/staff')
  @ApiOperation({ summary: 'Add a new staff member to the restaurant' })
  async addStaff(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: AddStaffDto,
    @Req() req: Request,
  ) {
    return this.restaurantsService.addStaff(restaurantId, userId, dto, req.ip);
  }

  @UseGuards(TenantGuard)
  @Delete(':id/staff/:targetUserId')
  @ApiOperation({ summary: 'Remove a staff member from the restaurant (Owner only)' })
  async removeStaff(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Param('targetUserId') targetUserId: string,
    @Req() req: Request,
  ) {
    return this.restaurantsService.removeStaff(restaurantId, userId, targetUserId, req.ip);
  }

  @UseGuards(TenantGuard)
  @Delete(':id')
  @ApiOperation({ summary: 'Delete or archive an outlet when owner has more than one outlet (Owner only)' })
  async deleteOutlet(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.restaurantsService.deleteOutlet(restaurantId, userId, req.ip);
  }

  @Public()
  @Post('public/tables/:tableId/alert')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send a Call Waiter or Request Bill alert from a table QR session to KDS' })
  async createTableAlert(
    @Param('tableId') tableId: string,
    @Body() body: { restaurantId: string; tableNumber?: string; alertType: 'CALL_WAITER' | 'REQUEST_BILL' },
  ) {
    return this.restaurantsService.createTableAlert(tableId, body);
  }

  @UseGuards(TenantGuard)
  @Get(':id/table-alerts')
  @ApiOperation({ summary: 'List active Waiter / Bill request alerts for a restaurant KDS' })
  async getTableAlerts(
    @Param('id') restaurantId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.restaurantsService.getTableAlerts(restaurantId, userId);
  }

  @UseGuards(TenantGuard)
  @Patch(':id/table-alerts/:alertId/ack')
  @ApiOperation({ summary: 'Acknowledge/dismiss a table alert in KDS' })
  async acknowledgeTableAlert(
    @Param('id') restaurantId: string,
    @Param('alertId') alertId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.restaurantsService.acknowledgeTableAlert(restaurantId, alertId, userId);
  }
}

