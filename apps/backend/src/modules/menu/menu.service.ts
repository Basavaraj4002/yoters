import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  ReorderCategoriesDto,
} from './dto/category.dto';
import {
  CreateMenuItemDto,
  UpdateMenuItemDto,
  AddMenuItemImageDto,
} from './dto/menu-item.dto';
import { RestaurantStatus } from '@prisma/client';

export interface VerifiedOrderItemSnapshot {
  menuItemId: string;
  itemName: string;
  unitPricePaise: number;
  quantity: number;
  totalPricePaise: number;
  preparationTimeMinutes: number;
}

@Injectable()
export class MenuService {
  private readonly logger = new Logger(MenuService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ----------------------------------------------------
  // CATEGORIES
  // ----------------------------------------------------

  async createCategory(restaurantId: string, callerUserId: string, dto: CreateCategoryDto, ipAddress?: string) {
    const restaurant = await this.prisma.restaurant.findUnique({ where: { id: restaurantId } });
    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    let displayOrder = dto.displayOrder;
    if (displayOrder === undefined) {
      const highest = await this.prisma.menuCategory.findFirst({
        where: { restaurantId },
        orderBy: { displayOrder: 'desc' },
      });
      displayOrder = highest ? highest.displayOrder + 1 : 1;
    }

    const category = await this.prisma.menuCategory.create({
      data: {
        restaurantId,
        name: dto.name,
        description: dto.description,
        displayOrder,
        isActive: true,
      },
    });

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'MENU_CATEGORY_CREATED',
      resourceType: 'menu_category',
      resourceId: category.id,
      payload: { name: category.name, restaurantId },
      ipAddress,
    });

    return category;
  }

  async getCategories(restaurantId: string, includeInactive = false) {
    return this.prisma.menuCategory.findMany({
      where: {
        restaurantId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        _count: {
          select: { items: true },
        },
      },
      orderBy: { displayOrder: 'asc' },
    });
  }

  async updateCategory(
    restaurantId: string,
    categoryId: string,
    callerUserId: string,
    dto: UpdateCategoryDto,
    ipAddress?: string,
  ) {
    const category = await this.prisma.menuCategory.findUnique({
      where: { id: categoryId },
    });

    if (!category || category.restaurantId !== restaurantId) {
      throw new NotFoundException('Category not found for this restaurant');
    }

    const updated = await this.prisma.menuCategory.update({
      where: { id: categoryId },
      data: {
        name: dto.name ?? undefined,
        description: dto.description ?? undefined,
        displayOrder: dto.displayOrder ?? undefined,
        isActive: dto.isActive ?? undefined,
      },
    });

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'MENU_CATEGORY_UPDATED',
      resourceType: 'menu_category',
      resourceId: categoryId,
      payload: { ...dto },
      ipAddress,
    });

    return updated;
  }

  async reorderCategories(
    restaurantId: string,
    callerUserId: string,
    dto: ReorderCategoriesDto,
    ipAddress?: string,
  ) {
    const { orderedCategoryIds } = dto;

    await this.prisma.$transaction(
      orderedCategoryIds.map((id, index) =>
        this.prisma.menuCategory.updateMany({
          where: { id, restaurantId },
          data: { displayOrder: index + 1 },
        }),
      ),
    );

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'MENU_CATEGORIES_REORDERED',
      resourceType: 'restaurant',
      resourceId: restaurantId,
      payload: { orderedCategoryIds },
      ipAddress,
    });

    return { message: 'Categories reordered successfully' };
  }

  async deleteCategory(restaurantId: string, categoryId: string, callerUserId: string, ipAddress?: string) {
    const category = await this.prisma.menuCategory.findUnique({
      where: { id: categoryId },
      include: {
        items: {
          where: { isActive: true },
        },
      },
    });

    if (!category || category.restaurantId !== restaurantId) {
      throw new NotFoundException('Category not found for this restaurant');
    }

    if (category.items.length > 0) {
      throw new BadRequestException(
        `Cannot delete category "${category.name}" because it contains ${category.items.length} active menu item(s). Reassign or archive the items before deleting the category.`,
      );
    }

    // Safe deletion: soft-disable or delete if empty
    await this.prisma.menuCategory.delete({
      where: { id: categoryId },
    });

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'MENU_CATEGORY_DELETED',
      resourceType: 'menu_category',
      resourceId: categoryId,
      ipAddress,
    });

    return { message: 'Category deleted successfully' };
  }

  // ----------------------------------------------------
  // MENU ITEMS
  // ----------------------------------------------------

  async createMenuItem(restaurantId: string, callerUserId: string, dto: CreateMenuItemDto, ipAddress?: string) {
    // 1. Verify category belongs to this restaurant
    const category = await this.prisma.menuCategory.findUnique({
      where: { id: dto.categoryId },
    });

    if (!category || category.restaurantId !== restaurantId) {
      throw new BadRequestException('Selected category does not belong to this restaurant');
    }

    // 2. Validate price integrity
    if (dto.basePricePaise < 0) {
      throw new BadRequestException('Price in paise cannot be negative');
    }

    const item = await this.prisma.menuItem.create({
      data: {
        restaurantId,
        categoryId: dto.categoryId,
        name: dto.name,
        description: dto.description,
        dietaryType: dto.dietaryType,
        basePricePaise: dto.basePricePaise,
        preparationTimeMinutes: dto.preparationTimeMinutes ?? 20,
        isAvailable: dto.isAvailable ?? true,
        isActive: true,
        images: dto.imageUrls && dto.imageUrls.length > 0
          ? {
              create: dto.imageUrls.map((url, idx) => ({
                imageUrl: url,
                displayOrder: idx,
              })),
            }
          : undefined,
      },
      include: {
        category: true,
        images: true,
      },
    });

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'MENU_ITEM_CREATED',
      resourceType: 'menu_item',
      resourceId: item.id,
      payload: { name: item.name, price: item.basePricePaise, restaurantId },
      ipAddress,
    });

    return item;
  }

  async getMenuItems(restaurantId: string, options?: { categoryId?: string; includeInactive?: boolean }) {
    return this.prisma.menuItem.findMany({
      where: {
        restaurantId,
        ...(options?.categoryId ? { categoryId: options.categoryId } : {}),
        ...(options?.includeInactive ? {} : { isActive: true }),
      },
      include: {
        category: {
          select: { id: true, name: true, displayOrder: true },
        },
        images: {
          orderBy: { displayOrder: 'asc' },
        },
      },
      orderBy: [{ category: { displayOrder: 'asc' } }, { name: 'asc' }],
    });
  }

  async getMenuItemById(restaurantId: string, itemId: string) {
    const item = await this.prisma.menuItem.findUnique({
      where: { id: itemId },
      include: {
        category: true,
        images: { orderBy: { displayOrder: 'asc' } },
      },
    });

    if (!item || item.restaurantId !== restaurantId) {
      throw new NotFoundException('Menu item not found for this restaurant');
    }

    return item;
  }

  async updateMenuItem(
    restaurantId: string,
    itemId: string,
    callerUserId: string,
    dto: UpdateMenuItemDto,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.menuItem.findUnique({ where: { id: itemId } });
    if (!existing || existing.restaurantId !== restaurantId) {
      throw new NotFoundException('Menu item not found for this restaurant');
    }

    if (dto.categoryId && dto.categoryId !== existing.categoryId) {
      const category = await this.prisma.menuCategory.findUnique({
        where: { id: dto.categoryId },
      });
      if (!category || category.restaurantId !== restaurantId) {
        throw new BadRequestException('Selected category does not belong to this restaurant');
      }
    }

    if (dto.basePricePaise !== undefined && dto.basePricePaise < 0) {
      throw new BadRequestException('Price in paise cannot be negative');
    }

    const updated = await this.prisma.menuItem.update({
      where: { id: itemId },
      data: {
        name: dto.name ?? undefined,
        description: dto.description ?? undefined,
        categoryId: dto.categoryId ?? undefined,
        dietaryType: dto.dietaryType ?? undefined,
        basePricePaise: dto.basePricePaise ?? undefined,
        preparationTimeMinutes: dto.preparationTimeMinutes ?? undefined,
        isAvailable: dto.isAvailable ?? undefined,
        isActive: dto.isActive ?? undefined,
        ...(dto.imageUrls !== undefined
          ? {
              images: {
                deleteMany: {},
                create: dto.imageUrls
                  .map((url) => url.trim())
                  .filter((url) => url.length > 0)
                  .map((url, idx) => ({
                    imageUrl: url,
                    displayOrder: idx,
                  })),
              },
            }
          : {}),
      },
      include: {
        category: true,
        images: { orderBy: { displayOrder: 'asc' } },
      },
    });

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'MENU_ITEM_UPDATED',
      resourceType: 'menu_item',
      resourceId: itemId,
      payload: { ...dto },
      ipAddress,
    });

    return updated;
  }

  async toggleItemAvailability(
    restaurantId: string,
    itemId: string,
    callerUserId: string,
    isAvailable: boolean,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.menuItem.findUnique({ where: { id: itemId } });
    if (!existing || existing.restaurantId !== restaurantId) {
      throw new NotFoundException('Menu item not found for this restaurant');
    }

    const updated = await this.prisma.menuItem.update({
      where: { id: itemId },
      data: { isAvailable },
    });

    await this.auditService.logAction({
      actorId: callerUserId,
      action: isAvailable ? 'MENU_ITEM_MARKED_AVAILABLE' : 'MENU_ITEM_86ED',
      resourceType: 'menu_item',
      resourceId: itemId,
      payload: { isAvailable },
      ipAddress,
    });

    return updated;
  }

  async deleteMenuItem(restaurantId: string, itemId: string, callerUserId: string, ipAddress?: string) {
    const existing = await this.prisma.menuItem.findUnique({ where: { id: itemId } });
    if (!existing || existing.restaurantId !== restaurantId) {
      throw new NotFoundException('Menu item not found for this restaurant');
    }

    // Safe archival: soft delete preserving order_items snapshots and foreign keys
    await this.prisma.menuItem.update({
      where: { id: itemId },
      data: { isActive: false, isAvailable: false },
    });

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'MENU_ITEM_ARCHIVED',
      resourceType: 'menu_item',
      resourceId: itemId,
      ipAddress,
    });

    return { message: 'Menu item archived successfully' };
  }

  async addMenuItemImage(restaurantId: string, itemId: string, dto: AddMenuItemImageDto) {
    const item = await this.prisma.menuItem.findUnique({ where: { id: itemId } });
    if (!item || item.restaurantId !== restaurantId) {
      throw new NotFoundException('Menu item not found for this restaurant');
    }

    return this.prisma.menuItemImage.create({
      data: {
        menuItemId: itemId,
        imageUrl: dto.imageUrl,
        displayOrder: dto.displayOrder ?? 0,
      },
    });
  }

  async removeMenuItemImage(restaurantId: string, itemId: string, imageId: string) {
    const item = await this.prisma.menuItem.findUnique({ where: { id: itemId } });
    if (!item || item.restaurantId !== restaurantId) {
      throw new NotFoundException('Menu item not found for this restaurant');
    }

    await this.prisma.menuItemImage.deleteMany({
      where: { id: imageId, menuItemId: itemId },
    });

    return { message: 'Image removed successfully' };
  }

  // ----------------------------------------------------
  // CUSTOMER PUBLIC MENU APIs
  // ----------------------------------------------------

  async getPublicRestaurantMenu(slugOrId: string) {
    // Only approved, active restaurants are returned
    const restaurant = await this.prisma.restaurant.findFirst({
      where: {
        OR: [{ slug: slugOrId }, { id: slugOrId.length === 36 ? slugOrId : undefined }],
        status: { in: [RestaurantStatus.ACTIVE, RestaurantStatus.VERIFIED] },
        isActive: true,
      },
      include: {
        operatingHours: {
          orderBy: { dayOfWeek: 'asc' },
        },
        categories: {
          where: { isActive: true },
          orderBy: { displayOrder: 'asc' },
          include: {
            items: {
              where: { isActive: true },
              include: {
                images: { orderBy: { displayOrder: 'asc' } },
              },
              orderBy: { name: 'asc' },
            },
          },
        },
      },
    });

    if (!restaurant) {
      throw new NotFoundException('Restaurant not found or is currently not open for ordering');
    }

    const categoriesMapped = restaurant.categories.map((cat) => ({
      id: cat.id,
      restaurantId: restaurant.id,
      name: cat.name,
      description: cat.description,
      displayOrder: cat.displayOrder,
      items: cat.items.map((item) => ({
        id: item.id,
        restaurantId: restaurant.id,
        categoryId: cat.id,
        name: item.name,
        description: item.description,
        dietaryType: item.dietaryType,
        basePricePaise: item.basePricePaise,
        formattedPrice: `₹${(item.basePricePaise / 100).toFixed(2)}`,
        preparationTimeMinutes: item.preparationTimeMinutes,
        isAvailable: item.isAvailable,
        imageUrl: item.images[0]?.imageUrl || null,
        images: item.images.map((img) => img.imageUrl),
      })),
    }));

    return {
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        address: `${restaurant.addressLine1}, ${restaurant.city}`,
        city: restaurant.city,
        state: restaurant.state,
        latitude: restaurant.latitude,
        longitude: restaurant.longitude,
        isOpen: restaurant.isAcceptingOrders,
        isAcceptingOrders: restaurant.isAcceptingOrders,
        isDeliveryEnabled: restaurant.isDeliveryEnabled,
        isDineInEnabled: restaurant.isDineInEnabled,
        isTakeawayEnabled: restaurant.isTakeawayEnabled,
        deliveryFeePaise: restaurant.deliveryFeePaise,
        labels: restaurant.labels ?? [],
        status: restaurant.status,
        cuisines: restaurant.categories.map((c) => c.name),
        operatingHours: restaurant.operatingHours,
      },
      menu: categoriesMapped,
      categories: categoriesMapped,
    };
  }

  // ----------------------------------------------------
  // PRICE & AVAILABILITY INTEGRITY SNAPSHOT ENGINE
  // ----------------------------------------------------

  async validateAndSnapshotItems(
    restaurantId: string,
    itemsToValidate: Array<{ menuItemId: string; quantity: number }>,
  ): Promise<VerifiedOrderItemSnapshot[]> {
    const verifiedSnapshots: VerifiedOrderItemSnapshot[] = [];

    for (const reqItem of itemsToValidate) {
      if (reqItem.quantity <= 0) {
        throw new BadRequestException(`Quantity for item ${reqItem.menuItemId} must be at least 1`);
      }

      const dbItem = await this.prisma.menuItem.findUnique({
        where: { id: reqItem.menuItemId },
      });

      if (!dbItem || dbItem.restaurantId !== restaurantId) {
        throw new NotFoundException(`Item ${reqItem.menuItemId} does not exist in restaurant ${restaurantId}`);
      }

      if (!dbItem.isActive) {
        throw new ConflictException(`Item "${dbItem.name}" has been discontinued and cannot be ordered.`);
      }

      if (!dbItem.isAvailable) {
        throw new ConflictException(`Item "${dbItem.name}" is currently sold out (86-ed) and cannot be ordered.`);
      }

      // Backend price snapshot: prices from the frontend are NEVER trusted!
      const unitPricePaise = dbItem.basePricePaise;
      const totalPricePaise = unitPricePaise * reqItem.quantity;

      verifiedSnapshots.push({
        menuItemId: dbItem.id,
        itemName: dbItem.name,
        unitPricePaise,
        quantity: reqItem.quantity,
        totalPricePaise,
        preparationTimeMinutes: dbItem.preparationTimeMinutes,
      });
    }

    return verifiedSnapshots;
  }
}

