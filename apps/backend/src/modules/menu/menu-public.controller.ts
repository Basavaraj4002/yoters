import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { MenuService } from './menu.service';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('Public Menu Catalog')
@Public()
@Controller('menu/public')
export class MenuPublicController {
  constructor(private readonly menuService: MenuService) {}

  @Get(':slugOrId')
  @ApiOperation({ summary: 'Get full public menu of an active, approved restaurant' })
  @ApiResponse({ status: 200, description: 'Public menu with categorized items' })
  async getPublicRestaurantMenu(@Param('slugOrId') slugOrId: string) {
    return this.menuService.getPublicRestaurantMenu(slugOrId);
  }

  @Get(':restaurantId/categories')
  @ApiOperation({ summary: 'List public active categories for a restaurant' })
  async getPublicCategories(@Param('restaurantId') restaurantId: string) {
    return this.menuService.getCategories(restaurantId, false);
  }

  @Get(':restaurantId/items')
  @ApiOperation({ summary: 'List public active menu items for a restaurant' })
  async getPublicItems(
    @Param('restaurantId') restaurantId: string,
    @Query('categoryId') categoryId?: string,
  ) {
    return this.menuService.getMenuItems(restaurantId, {
      categoryId,
      includeInactive: false,
    });
  }
}

