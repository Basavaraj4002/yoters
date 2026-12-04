import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { FeaturedRestaurantService } from './featured-restaurant.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@Controller('cms/featured-restaurants')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
export class FeaturedRestaurantController {
  constructor(private readonly service: FeaturedRestaurantService) {}

  @Get()
  async findAll(@Query('collection') collection?: string) {
    return this.service.findAll(collection);
  }

  @Get('eligible')
  async getEligible(@Query('search') search?: string) {
    return this.service.getEligibleRestaurants(search);
  }

  @Post()
  async addFeatured(@Body() body: any) {
    return this.service.addFeatured(body);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: any) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.service.delete(id);
  }

  @Patch(':id/status')
  async toggleVisibility(@Param('id') id: string) {
    return this.service.toggleVisibility(id);
  }

  @Post('reorder')
  async reorder(@Body('items') items: Array<{ id: string; displayOrder: number }>) {
    return this.service.reorder(items || []);
  }
}
