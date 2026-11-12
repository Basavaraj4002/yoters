import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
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

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'List all active restaurants for public customer discovery' })
  async getPublicRestaurants() {
    return this.restaurantsService.getPublicRestaurants();
  }

  @Public()
  @Get(':id/tables')
  @ApiOperation({ summary: 'Get active tables for dine-in selection' })
  async getRestaurantTables(@Param('id') restaurantId: string) {
    return this.restaurantsService.getRestaurantTables(restaurantId);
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
}

