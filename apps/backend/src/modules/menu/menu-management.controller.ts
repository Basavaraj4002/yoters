import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { MenuService } from './menu.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../auth/guards/tenant.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  ReorderCategoriesDto,
} from './dto/category.dto';
import {
  CreateMenuItemDto,
  UpdateMenuItemDto,
  ToggleItemAvailabilityDto,
  AddMenuItemImageDto,
} from './dto/menu-item.dto';
import { IStorageProvider, STORAGE_PROVIDER_TOKEN } from '../storage/interfaces/storage-provider.interface';

@ApiTags('Restaurant Menu Management (Tenant)')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('restaurants/:restaurantId/menu')
export class MenuManagementController {
  constructor(
    private readonly menuService: MenuService,
    @Inject(STORAGE_PROVIDER_TOKEN) private readonly storageProvider: IStorageProvider,
  ) {}

  // ----------------------------------------------------
  // CATEGORIES
  // ----------------------------------------------------

  @Post('categories')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new menu category for this restaurant' })
  async createCategory(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateCategoryDto,
    @Req() req: Request,
  ) {
    return this.menuService.createCategory(restaurantId, userId, dto, req.ip);
  }

  @Get('categories')
  @ApiOperation({ summary: 'List all menu categories for this restaurant' })
  async getCategories(
    @Param('restaurantId') restaurantId: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.menuService.getCategories(restaurantId, includeInactive === 'true');
  }

  @Put('categories/reorder')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reorder categories using ordered list of IDs' })
  async reorderCategories(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: ReorderCategoriesDto,
    @Req() req: Request,
  ) {
    return this.menuService.reorderCategories(restaurantId, userId, dto, req.ip);
  }

  @Put('categories/:categoryId')
  @ApiOperation({ summary: 'Update category details' })
  async updateCategory(
    @Param('restaurantId') restaurantId: string,
    @Param('categoryId') categoryId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateCategoryDto,
    @Req() req: Request,
  ) {
    return this.menuService.updateCategory(restaurantId, categoryId, userId, dto, req.ip);
  }

  @Delete('categories/:categoryId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete or archive category safely' })
  async deleteCategory(
    @Param('restaurantId') restaurantId: string,
    @Param('categoryId') categoryId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.menuService.deleteCategory(restaurantId, categoryId, userId, req.ip);
  }

  // ----------------------------------------------------
  // MENU ITEMS
  // ----------------------------------------------------

  @Post('items')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new menu item' })
  async createMenuItem(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateMenuItemDto,
    @Req() req: Request,
  ) {
    return this.menuService.createMenuItem(restaurantId, userId, dto, req.ip);
  }

  @Get('items')
  @ApiOperation({ summary: 'List all menu items for this restaurant' })
  async getMenuItems(
    @Param('restaurantId') restaurantId: string,
    @Query('categoryId') categoryId?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.menuService.getMenuItems(restaurantId, {
      categoryId,
      includeInactive: includeInactive === 'true',
    });
  }

  @Get('items/:itemId')
  @ApiOperation({ summary: 'Get specific menu item details' })
  async getMenuItemById(
    @Param('restaurantId') restaurantId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.menuService.getMenuItemById(restaurantId, itemId);
  }

  @Put('items/:itemId')
  @ApiOperation({ summary: 'Update menu item details and pricing' })
  async updateMenuItem(
    @Param('restaurantId') restaurantId: string,
    @Param('itemId') itemId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateMenuItemDto,
    @Req() req: Request,
  ) {
    return this.menuService.updateMenuItem(restaurantId, itemId, userId, dto, req.ip);
  }

  @Patch('items/:itemId/availability')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Toggle 86-ing (item stock availability) in real time' })
  async toggleAvailability(
    @Param('restaurantId') restaurantId: string,
    @Param('itemId') itemId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: ToggleItemAvailabilityDto,
    @Req() req: Request,
  ) {
    return this.menuService.toggleItemAvailability(restaurantId, itemId, userId, dto.isAvailable, req.ip);
  }

  @Delete('items/:itemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive menu item safely' })
  async deleteMenuItem(
    @Param('restaurantId') restaurantId: string,
    @Param('itemId') itemId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.menuService.deleteMenuItem(restaurantId, itemId, userId, req.ip);
  }

  @Post('items/:itemId/images')
  @ApiOperation({ summary: 'Associate an image URL to menu item' })
  async addImage(
    @Param('restaurantId') restaurantId: string,
    @Param('itemId') itemId: string,
    @Body() dto: AddMenuItemImageDto,
  ) {
    return this.menuService.addMenuItemImage(restaurantId, itemId, dto);
  }

  @Delete('items/:itemId/images/:imageId')
  @ApiOperation({ summary: 'Remove an image from menu item' })
  async removeImage(
    @Param('restaurantId') restaurantId: string,
    @Param('itemId') itemId: string,
    @Param('imageId') imageId: string,
  ) {
    return this.menuService.removeMenuItemImage(restaurantId, itemId, imageId);
  }

  // ----------------------------------------------------
  // IMAGE UPLOAD (STORAGE ABSTRACTION)
  // ----------------------------------------------------

  @Post('upload-image')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload an image file using configurable storage provider' })
  async uploadImage(
    @Param('restaurantId') restaurantId: string,
    @UploadedFile()
    file: {
      buffer: Buffer;
      originalname: string;
      mimetype: string;
      size: number;
    },
  ) {
    if (!file) {
      throw new BadRequestException('Image file is required');
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Only JPEG, PNG, or WebP images are permitted');
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('Image file size cannot exceed 5MB');
    }

    return this.storageProvider.uploadFile(
      file.buffer,
      file.originalname,
      file.mimetype,
      `restaurants/${restaurantId}/menu`,
    );
  }
}
