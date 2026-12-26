import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaClient, UserRole, RestaurantStatus, DietaryType, RestaurantUserRole } from '@prisma/client';
import { BENGALURU_RESTAURANTS, BENGALURU_CUSTOMERS, SeedRestaurant, getMenuItemImageFile } from './seed-data';

const prisma = new PrismaClient();
const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

/**
 * Seeds a restaurant along with its tables, menu categories, menu items, and owner account.
 * Skips restaurant/menu creation if the slug already exists to keep seeding idempotent.
 */
async function seedRestaurantWithMenu(data: SeedRestaurant, defaultPasswordHash: string) {
  let restaurant = await prisma.restaurant.findUnique({
    where: { slug: data.slug },
  });

  if (!restaurant) {
    restaurant = await prisma.restaurant.create({
      data: {
        name: data.name,
        slug: data.slug,
        legalName: data.legalName,
        fssaiLicenseNumber: data.fssaiLicenseNumber,
        gstin: data.gstin,
        phone: data.phone,
        email: data.email,
        addressLine1: data.addressLine1,
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: data.postalCode,
        latitude: data.latitude,
        longitude: data.longitude,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        commissionRatePercentage: data.commissionRatePercentage,
        maxDeliveryRadiusKm: data.maxDeliveryRadiusKm,
        isDeliveryEnabled: true,
        deliveryFeePaise: data.deliveryFeePaise,
        labels: data.labels ?? [],
        tables: {
          create: data.tables,
        },
      },
    });
  } else {
    restaurant = await prisma.restaurant.update({
      where: { id: restaurant.id },
      data: {
        addressLine1: data.addressLine1,
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: data.postalCode,
        latitude: data.latitude,
        longitude: data.longitude,
        maxDeliveryRadiusKm: data.maxDeliveryRadiusKm,
        isDeliveryEnabled: true,
        deliveryFeePaise: data.deliveryFeePaise,
        ...(data.labels ? { labels: data.labels } : {}),
      },
    });
  }

  const existingCategoryCount = await prisma.menuCategory.count({
    where: { restaurantId: restaurant.id },
  });

  if (existingCategoryCount === 0) {

    for (const catData of data.categories) {
      const category = await prisma.menuCategory.create({
        data: {
          restaurantId: restaurant.id,
          name: catData.name,
          description: catData.description,
          displayOrder: catData.displayOrder,
          isActive: true,
        },
      });

      await prisma.menuItem.createMany({
        data: catData.items.map((item) => ({
          restaurantId: restaurant!.id,
          categoryId: category.id,
          name: item.name,
          description: item.description,
          dietaryType: item.dietaryType,
          basePricePaise: item.basePricePaise,
          preparationTimeMinutes: item.preparationTimeMinutes,
          isAvailable: true,
          isActive: true,
        })),
      });
    }
  }

  // Ensure every menu item for this restaurant has a primary image
  const existingItems = await prisma.menuItem.findMany({
    where: { restaurantId: restaurant.id },
    include: { images: true },
  });

  for (const item of existingItems) {
    if (item.images.length === 0) {
      const imageFile = getMenuItemImageFile(item.name);
      await prisma.menuItemImage.create({
        data: {
          menuItemId: item.id,
          imageUrl: `${APP_URL}/uploads/menu-items/${imageFile}`,
          displayOrder: 0,
        },
      });
    }
  }

  const ownerUser = await prisma.user.upsert({
    where: { email: data.owner.email },
    update: {
      passwordHash: defaultPasswordHash,
      role: UserRole.RESTAURANT_OWNER,
    },
    create: {
      email: data.owner.email,
      phone: data.owner.phone,
      role: UserRole.RESTAURANT_OWNER,
      phoneVerified: true,
      emailVerified: true,
      passwordHash: defaultPasswordHash,
      profile: {
        create: {
          firstName: data.owner.firstName,
          lastName: data.owner.lastName,
        },
      },
    },
  });

  await prisma.restaurantUser.upsert({
    where: {
      restaurantId_userId: {
        restaurantId: restaurant.id,
        userId: ownerUser.id,
      },
    },
    update: { role: RestaurantUserRole.OWNER },
    create: {
      restaurantId: restaurant.id,
      userId: ownerUser.id,
      role: RestaurantUserRole.OWNER,
    },
  });

  return restaurant;
}

async function main() {
  console.log('Seeding initial YOTERS database records...');
  const defaultPasswordHash = await bcrypt.hash('Password123', 10);

  // 1. Seed Admin User
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@yoters.com' },
    update: {
      passwordHash: defaultPasswordHash,
      role: UserRole.ADMIN,
    },
    create: {
      email: 'admin@yoters.com',
      phone: '+919999900000',
      role: UserRole.ADMIN,
      phoneVerified: true,
      emailVerified: true,
      passwordHash: defaultPasswordHash,
      profile: {
        create: {
          firstName: 'Yoters',
          lastName: 'SuperAdmin',
        },
      },
    },
  });
  console.log(`Admin user created: ${adminUser.email}`);

  // 2. Seed Customer User
  const customerUser = await prisma.user.upsert({
    where: { phone: '+919876543210' },
    update: {
      passwordHash: defaultPasswordHash,
    },
    create: {
      phone: '+919876543210',
      email: 'customer.blr@yoters.com',
      role: UserRole.CUSTOMER,
      phoneVerified: true,
      emailVerified: true,
      passwordHash: defaultPasswordHash,
      profile: {
        create: {
          firstName: 'Rahul',
          lastName: 'Sharma',
        },
      },
    },
  });
  console.log(`Customer user created: ${customerUser.phone}`);

  for (const cust of BENGALURU_CUSTOMERS) {
    await prisma.user.upsert({
      where: { phone: cust.phone },
      update: { passwordHash: defaultPasswordHash },
      create: {
        phone: cust.phone,
        email: cust.email,
        role: UserRole.CUSTOMER,
        phoneVerified: true,
        emailVerified: true,
        passwordHash: defaultPasswordHash,
        profile: {
          create: {
            firstName: cust.firstName,
            lastName: cust.lastName,
          },
        },
      },
    });
    console.log(`Customer user created: ${cust.email}`);
  }

  // 3. Seed Restaurant A: Namma Bengaluru Tiffin Room (Indiranagar)
  let restaurantA = await prisma.restaurant.findUnique({
    where: { slug: 'namma-bengaluru-tiffin-room' },
  });

  if (!restaurantA) {
    restaurantA = await prisma.restaurant.create({
      data: {
        name: 'Namma Bengaluru Tiffin Room',
        slug: 'namma-bengaluru-tiffin-room',
        legalName: 'NB Tiffins Private Limited',
        fssaiLicenseNumber: '11223344556677',
        gstin: '29ABCDE1234F1Z5',
        phone: '+918025251234',
        email: 'contact@nbtiffins.com',
        addressLine1: '45, 100ft Road, HAL 2nd Stage, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        latitude: 12.9716,
        longitude: 77.6412,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        commissionRatePercentage: 10.0,
        maxDeliveryRadiusKm: 8.0,
        tables: {
          create: [
            { tableNumber: 'T-1', seatingCapacity: 2, sectionName: 'Indoor Ground' },
            { tableNumber: 'T-2', seatingCapacity: 4, sectionName: 'Indoor Ground' },
            { tableNumber: 'T-3', seatingCapacity: 6, sectionName: 'First Floor' },
          ],
        },
      },
    });

    const catDosas = await prisma.menuCategory.create({
      data: {
        restaurantId: restaurantA.id,
        name: 'Signature Dosas & Tiffins',
        displayOrder: 1,
      },
    });

    await prisma.menuItem.createMany({
      data: [
        {
          restaurantId: restaurantA.id,
          categoryId: catDosas.id,
          name: 'Ghee Roast Masala Dosa',
          description: 'Crispy red-rice dosa roasted in pure artisanal ghee with spiced potato filling',
          dietaryType: DietaryType.VEG,
          basePricePaise: 14000,
          preparationTimeMinutes: 15,
          isAvailable: true,
        },
        {
          restaurantId: restaurantA.id,
          categoryId: catDosas.id,
          name: 'Steamed Rava Idli (2 Pcs)',
          description: 'Fluffy semolina cakes served with potato sagu and fresh coconut chutney',
          dietaryType: DietaryType.VEG,
          basePricePaise: 8000,
          preparationTimeMinutes: 10,
          isAvailable: true,
        },
      ],
    });

    const catBeverages = await prisma.menuCategory.create({
      data: {
        restaurantId: restaurantA.id,
        name: 'Beverages',
        displayOrder: 2,
      },
    });

    await prisma.menuItem.create({
      data: {
        restaurantId: restaurantA.id,
        categoryId: catBeverages.id,
        name: 'Filter Coffee',
        description: 'Authentic chicory-blended South Indian filter kaapi',
        dietaryType: DietaryType.VEG,
        basePricePaise: 4000,
        preparationTimeMinutes: 5,
        isAvailable: true,
      },
    });
  }
  console.log(`Restaurant A created: ${restaurantA.name}`);

  // Seed Restaurant Owner for Restaurant A
  const ownerUserA = await prisma.user.upsert({
    where: { email: 'owner@nbtiffins.com' },
    update: {
      passwordHash: defaultPasswordHash,
      role: UserRole.RESTAURANT_OWNER,
    },
    create: {
      email: 'owner@nbtiffins.com',
      phone: '+918025251234',
      role: UserRole.RESTAURANT_OWNER,
      phoneVerified: true,
      emailVerified: true,
      passwordHash: defaultPasswordHash,
      profile: {
        create: {
          firstName: 'Suresh',
          lastName: 'Prabhu',
        },
      },
    },
  });

  await prisma.restaurantUser.upsert({
    where: {
      restaurantId_userId: {
        restaurantId: restaurantA.id,
        userId: ownerUserA.id,
      },
    },
    update: { role: RestaurantUserRole.OWNER },
    create: {
      restaurantId: restaurantA.id,
      userId: ownerUserA.id,
      role: RestaurantUserRole.OWNER,
    },
  });
  console.log(`Restaurant Owner A created: ${ownerUserA.email}`);

  // 4. Seed Restaurant B: Bengaluru Coastal Kitchen (Koramangala)
  let restaurantB = await prisma.restaurant.findUnique({
    where: { slug: 'bengaluru-coastal-kitchen' },
  });

  if (!restaurantB) {
    restaurantB = await prisma.restaurant.create({
      data: {
        name: 'Bengaluru Coastal Kitchen',
        slug: 'bengaluru-coastal-kitchen',
        legalName: 'Karavali Flavours LLP',
        fssaiLicenseNumber: '22334455667788',
        gstin: '29BCDEF2345G2Z6',
        phone: '+918041415678',
        email: 'orders@bengalurucoastal.com',
        addressLine1: '80, 5th Block, Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560095',
        latitude: 12.9352,
        longitude: 77.6245,
        status: RestaurantStatus.ACTIVE,
        isActive: true,
        isAcceptingOrders: true,
        commissionRatePercentage: 12.0,
        maxDeliveryRadiusKm: 10.0,
        tables: {
          create: [
            { tableNumber: 'C-1', seatingCapacity: 4, sectionName: 'Veranda' },
            { tableNumber: 'C-2', seatingCapacity: 4, sectionName: 'Veranda' },
          ],
        },
      },
    });

    const catCurries = await prisma.menuCategory.create({
      data: {
        restaurantId: restaurantB.id,
        name: 'Coastal Curries & Rice',
        displayOrder: 1,
      },
    });

    await prisma.menuItem.createMany({
      data: [
        {
          restaurantId: restaurantB.id,
          categoryId: catCurries.id,
          name: 'Mangalore Ghee Roast Paneer',
          description: 'Succulent cottage cheese cubes slow-cooked in fiery Kundapur masala',
          dietaryType: DietaryType.VEG,
          basePricePaise: 32000,
          preparationTimeMinutes: 25,
          isAvailable: true,
        },
        {
          restaurantId: restaurantB.id,
          categoryId: catCurries.id,
          name: 'Neer Dosa (4 Pcs)',
          description: 'Delicate lace crepes served with jaggery coconut milk and chutney',
          dietaryType: DietaryType.VEG,
          basePricePaise: 12000,
          preparationTimeMinutes: 15,
          isAvailable: true,
        },
      ],
    });
  }
  console.log(`Restaurant B created: ${restaurantB.name}`);

  // 4b. Seed 10 Real Bengaluru Restaurants with Menus
  for (const restaurantData of BENGALURU_RESTAURANTS) {
    const seeded = await seedRestaurantWithMenu(restaurantData, defaultPasswordHash);
    console.log(`Seeded Bengaluru restaurant: ${seeded.name}`);
  }

  // 5. Seed Platform Configurations
  await prisma.platformConfiguration.upsert({
    where: { key: 'PLATFORM_COMMISSION_DEFAULT' },
    update: {},
    create: {
      key: 'PLATFORM_COMMISSION_DEFAULT',
      value: { percentage: 10.0 },
      description: 'Default platform commission rate for new restaurants',
    },
  });

  await prisma.platformConfiguration.upsert({
    where: { key: 'MAX_DELIVERY_RADIUS_CAP_KM' },
    update: {},
    create: {
      key: 'MAX_DELIVERY_RADIUS_CAP_KM',
      value: { maxKm: 15.0 },
      description: 'Upper boundary for restaurant delivery radii in Bengaluru',
    },
  });
  console.log('Platform configuration parameters seeded successfully.');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
