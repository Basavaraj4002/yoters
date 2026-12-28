import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  async getPublishedHomepage() {
    const now = new Date();

    const [
      sections,
      banners,
      categories,
      cuisines,
      featured,
      promotions,
      appContent,
      latestVersion,
      paymentSettings,
    ] = await Promise.all([
      // Only published and visible homepage sections
      this.prisma.homepageSection.findMany({
        where: { isVisible: true, isPublished: true },
        orderBy: { displayOrder: 'asc' },
      }),

      // Only published, active banners within valid date ranges
      this.prisma.banner.findMany({
        where: {
          status: 'ACTIVE',
          isPublished: true,
          OR: [
            { startDate: null, endDate: null },
            { startDate: { lte: now }, endDate: null },
            { startDate: null, endDate: { gte: now } },
            { startDate: { lte: now }, endDate: { gte: now } },
          ],
        },
        orderBy: { displayOrder: 'asc' },
      }),

      // Active food categories
      this.prisma.foodCategory.findMany({
        where: { isActive: true, isPublished: true },
        orderBy: { displayOrder: 'asc' },
      }),

      // Active cuisines
      this.prisma.cuisine.findMany({
        where: { isActive: true, isPublished: true },
        orderBy: { displayOrder: 'asc' },
      }),

      // Visible featured restaurants with actual PostgreSQL restaurant details
      this.prisma.featuredRestaurant.findMany({
        where: {
          isVisible: true,
          OR: [
            { scheduledFrom: null, scheduledUntil: null },
            { scheduledFrom: { lte: now }, scheduledUntil: null },
            { scheduledFrom: null, scheduledUntil: { gte: now } },
            { scheduledFrom: { lte: now }, scheduledUntil: { gte: now } },
          ],
        },
        include: {
          restaurant: {
            select: {
              id: true,
              name: true,
              slug: true,
              city: true,
              addressLine1: true,
              status: true,
              isActive: true,
            },
          },
        },
        orderBy: { displayOrder: 'asc' },
      }),

      // Active promotions
      this.prisma.promotion.findMany({
        where: {
          status: 'ACTIVE',
          isPublished: true,
          validFrom: { lte: now },
          validUntil: { gte: now },
        },
        orderBy: { createdAt: 'desc' },
      }),

      // Published app content copy
      this.prisma.appContent.findMany({
        where: { isPublished: true },
        select: {
          key: true,
          value: true,
          group: true,
        },
      }),

      // Latest published version record
      this.prisma.contentVersion.findFirst({
        orderBy: { versionNumber: 'desc' },
        select: {
          versionNumber: true,
          createdAt: true,
        },
      }),

      // Public payment gateway config (never exposes secrets)
      this.prisma.setting.findMany({
        where: {
          key: {
            in: [
              'razorpay.enabled',
              'razorpay.mode',
              'razorpay.merchantName',
              'razorpay.keyId',
              'razorpay.clientKey',
              'platform.feePaise',
              'platform.gstRateBps',
              'platform.defaultDeliveryFeePaise',
              'platform.overrideDeliveryFee',
              'ui.theme.published',
            ],
          },
        },
      }),
    ]);

    // Format appContent as an easy lookup map for customer clients
    const contentMap: Record<string, string> = {};
    for (const item of appContent) {
      contentMap[item.key] = item.value;
    }

    const payMap: Record<string, string> = {};
    for (const s of paymentSettings) {
      payMap[s.key] = s.value;
    }

    let parsedTheme: Record<string, any> = {};
    if (payMap['ui.theme.published']) {
      try {
        parsedTheme = JSON.parse(payMap['ui.theme.published']);
      } catch {
        parsedTheme = {};
      }
    }

    const theme = {
      primaryColor: '#E23744',
      primaryDarkColor: '#C12734',
      secondaryColor: '#24963F',
      backgroundColor: '#F5F6F8',
      surfaceColor: '#FFFFFF',
      textPrimaryColor: '#1C1C1C',
      textSecondaryColor: '#696969',
      navActiveBgColor: '#2B2D33',
      buttonRadius: 12,
      cardRadius: 20,
      addButtonText: 'ADD +',
      viewCartText: 'View Cart',
      placeOrderText: 'Confirm & Place Order',
      showVegToggle: true,
      showMapView: true,
      showNearAndFast: true,
      showBanners: true,
      showPromotions: true,
      showFeatured: true,
      defaultRadiusKm: 15,
      ...parsedTheme,
    };

    return {
      version: latestVersion?.versionNumber || 0,
      publishedAt: latestVersion?.createdAt || null,
      sections,
      banners,
      categories,
      cuisines,
      featuredRestaurants: featured,
      promotions,
      content: contentMap,
      appContentList: appContent,
      theme,
      paymentConfig: (() => {
        const envKeyId = this.configService?.get<string>('razorpay.keyId') || '';
        const hasRealEnvKey = Boolean(envKeyId && !envKeyId.includes('placeholder'));
        const resolvedKeyId = payMap['razorpay.keyId'] || (hasRealEnvKey ? envKeyId : '');
        const resolvedMode =
          payMap['razorpay.mode'] === 'LIVE' || resolvedKeyId.startsWith('rzp_live_')
            ? 'LIVE'
            : 'TEST';
        const resolvedEnabled =
          payMap['razorpay.enabled'] !== undefined
            ? payMap['razorpay.enabled'] === 'true'
            : Boolean(resolvedKeyId && !resolvedKeyId.includes('placeholder'));

        return {
          razorpayEnabled: resolvedEnabled,
          mode: resolvedMode,
          merchantName: payMap['razorpay.merchantName'] || 'YOTERS',
          keyId: resolvedKeyId,
          clientKey: payMap['razorpay.clientKey'] || '',
        };
      })(),
      feeConfig: {
        platformFeePaise:
          payMap['platform.feePaise'] !== undefined
            ? Math.max(0, Math.round(Number(payMap['platform.feePaise']) || 0))
            : 0,
        gstRateBps:
          payMap['platform.gstRateBps'] !== undefined
            ? Math.max(0, Math.round(Number(payMap['platform.gstRateBps']) || 0))
            : Number(this.configService?.get<number>('FINANCIAL_TAX_RATE_BPS', 0) || 0),
        defaultDeliveryFeePaise:
          payMap['platform.defaultDeliveryFeePaise'] !== undefined
            ? Math.max(0, Math.round(Number(payMap['platform.defaultDeliveryFeePaise']) || 0))
            : Number(this.configService?.get<number>('FINANCIAL_DELIVERY_FEE_PAISE', 0) || 0),
        overrideDeliveryFee:
          payMap['platform.overrideDeliveryFee'] !== undefined
            ? payMap['platform.overrideDeliveryFee'] === 'true'
            : payMap['platform.defaultDeliveryFeePaise'] !== undefined,
      },
    };
  }
}
