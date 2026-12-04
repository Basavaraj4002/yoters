import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export const DEFAULT_UI_THEME = {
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
  showCategoryStrip: true,
  categoryStyle: 'circle',
  categoryImageSize: 64,
  categoryShowImages: true,
  backgroundImageUrl: '',
  backgroundImageOpacity: 0.25,
  defaultRadiusKm: 15,
};

export const DEFAULT_APP_CONTENT_KEYS = [
  {
    key: 'homepage_hero_heading',
    value: 'Order Delicious Food & Dine In at the Best Restaurants',
    group: 'hero',
    draftValue: 'Order Delicious Food & Dine In at the Best Restaurants',
  },
  {
    key: 'homepage_hero_subtitle',
    value: 'Discover hand-picked dining experiences, trending menus, and fast deliveries near you.',
    group: 'hero',
    draftValue: 'Discover hand-picked dining experiences, trending menus, and fast deliveries near you.',
  },
  {
    key: 'search_placeholder',
    value: 'Search for biryani, pizza, cafes, or top restaurants in your area...',
    group: 'search',
    draftValue: 'Search for biryani, pizza, cafes, or top restaurants in your area...',
  },
  {
    key: 'announcement_banner_text',
    value: '🎉 Welcome to Yoters! Enjoy flat 20% off on your first dine-in reservation or delivery order.',
    group: 'announcements',
    draftValue: '🎉 Welcome to Yoters! Enjoy flat 20% off on your first dine-in reservation or delivery order.',
  },
  {
    key: 'promotional_subtext',
    value: 'Verified hygienic kitchens and live order telemetry across all partner venues.',
    group: 'promotional',
    draftValue: 'Verified hygienic kitchens and live order telemetry across all partner venues.',
  },
  {
    key: 'footer_about_text',
    value: 'Yoters is the modern food discovery and restaurant management platform connecting diners to exceptional culinary experiences.',
    group: 'footer',
    draftValue: 'Yoters is the modern food discovery and restaurant management platform connecting diners to exceptional culinary experiences.',
  },
  {
    key: 'footer_copyright',
    value: '© 2026 Yoters Technologies Inc. All rights reserved.',
    group: 'footer',
    draftValue: '© 2026 Yoters Technologies Inc. All rights reserved.',
  },
  {
    key: 'about_story',
    value: 'Born out of a love for seamless dining, Yoters empowers restaurants with advanced kitchen telemetry and diners with instant bookings and doorstep delivery.',
    group: 'about',
    draftValue: 'Born out of a love for seamless dining, Yoters empowers restaurants with advanced kitchen telemetry and diners with instant bookings and doorstep delivery.',
  },
];

@Injectable()
export class AppContentService {
  constructor(private readonly prisma: PrismaService) {}

  async getTheme() {
    const [draftRow, pubRow] = await Promise.all([
      this.prisma.setting.findUnique({ where: { key: 'ui.theme.draft' } }),
      this.prisma.setting.findUnique({ where: { key: 'ui.theme.published' } }),
    ]);
    const parse = (val?: string | null) => {
      if (!val) return null;
      try {
        return JSON.parse(val);
      } catch {
        return null;
      }
    };
    const published = { ...DEFAULT_UI_THEME, ...(parse(pubRow?.value) || {}) };
    const draft = { ...published, ...(parse(draftRow?.value) || {}) };
    return {
      draft,
      published,
      hasUnpublishedChanges:
        Boolean(draftRow?.value) && draftRow?.value !== pubRow?.value,
    };
  }

  async updateTheme(theme: Record<string, any>, publishImmediately = true) {
    const current = await this.getTheme();
    const merged = { ...current.draft, ...theme };
    if (
      typeof merged.backgroundImageUrl === 'string' &&
      /^https?:\/\//i.test(merged.backgroundImageUrl.trim())
    ) {
      try {
        const { dataUrl } = await this.fetchImageAsDataUrl(merged.backgroundImageUrl);
        if (dataUrl && dataUrl.length <= 700000) {
          merged.backgroundImageUrl = dataUrl;
        }
      } catch {
        // Keep original URL if server-side inline fetch fails
      }
    }
    const serialized = JSON.stringify(merged);

    await this.prisma.setting.upsert({
      where: { key: 'ui.theme.draft' },
      create: { key: 'ui.theme.draft', value: serialized },
      update: { value: serialized },
    });

    if (publishImmediately) {
      await this.prisma.setting.upsert({
        where: { key: 'ui.theme.published' },
        create: { key: 'ui.theme.published', value: serialized },
        update: { value: serialized },
      });
    }

    return this.getTheme();
  }

  async findAll(group?: string) {
    const items = await this.prisma.appContent.findMany({
      where: group ? { group } : undefined,
      orderBy: { key: 'asc' },
    });

    if (items.length === 0) {
      // Initialize defaults so admin has real fields to edit
      for (const def of DEFAULT_APP_CONTENT_KEYS) {
        await this.prisma.appContent.create({
          data: {
            ...def,
            isDraft: false,
            isPublished: true,
          },
        });
      }
      return this.prisma.appContent.findMany({ orderBy: { key: 'asc' } });
    }

    return items;
  }

  async findOne(id: string) {
    const item = await this.prisma.appContent.findUnique({ where: { id } });
    if (!item) throw new NotFoundException(`App content item with ID ${id} not found`);
    return item;
  }

  async saveDraft(id: string, draftValue: string) {
    await this.findOne(id);
    return this.prisma.appContent.update({
      where: { id },
      data: {
        draftValue,
        isDraft: true,
      },
    });
  }

  async publish(id: string) {
    const item = await this.findOne(id);
    return this.prisma.appContent.update({
      where: { id },
      data: {
        value: item.draftValue || item.value,
        isDraft: false,
        isPublished: true,
      },
    });
  }

  async bulkUpdateDrafts(items: Array<{ id: string; draftValue: string; group?: string }>) {
    const transactions = items.map((item) =>
      this.prisma.appContent.update({
        where: { id: item.id },
        data: {
          draftValue: item.draftValue,
          isDraft: true,
        },
      }),
    );
    await this.prisma.$transaction(transactions);
    return this.findAll();
  }

  async bulkPublish() {
    const drafts = await this.prisma.appContent.findMany({ where: { isDraft: true } });
    const transactions = drafts.map((item) =>
      this.prisma.appContent.update({
        where: { id: item.id },
        data: {
          value: item.draftValue || item.value,
          isDraft: false,
          isPublished: true,
        },
      }),
    );
    if (transactions.length > 0) {
      await this.prisma.$transaction(transactions);
    }
    return this.findAll();
  }

  async create(data: { key: string; value: string; group?: string }) {
    return this.prisma.appContent.create({
      data: {
        key: data.key,
        value: data.value,
        draftValue: data.value,
        group: data.group || 'general',
        isDraft: false,
        isPublished: true,
      },
    });
  }

  async fetchImageAsDataUrl(rawUrl: string) {
    let parsed: URL;
    try {
      parsed = new URL((rawUrl || '').trim());
    } catch {
      throw new BadRequestException('Invalid image URL');
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestException('Only http and https image URLs are supported');
    }

    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      throw new BadRequestException('Private network URLs are not allowed');
    }

    const res = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: 'image/*,*/*;q=0.8',
        'User-Agent': 'YotersCMS/1.0',
      },
    });
    if (!res.ok) {
      throw new BadRequestException(`Failed to fetch image (HTTP ${res.status})`);
    }

    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim();
    if (!contentType.startsWith('image/')) {
      throw new BadRequestException('URL did not return an image');
    }

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength > 5 * 1024 * 1024) {
      throw new BadRequestException('Image exceeds 5 MB limit');
    }

    const base64 = Buffer.from(arrayBuf).toString('base64');
    return { dataUrl: `data:${contentType};base64,${base64}` };
  }
}
