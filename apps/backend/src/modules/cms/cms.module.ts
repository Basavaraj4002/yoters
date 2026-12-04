import { Module } from '@nestjs/common';
import { OverviewModule } from './overview/overview.module';
import { BannerModule } from './banner/banner.module';
import { CategoryModule } from './category/category.module';
import { CuisineModule } from './cuisine/cuisine.module';
import { FeaturedRestaurantModule } from './featured-restaurant/featured-restaurant.module';
import { PromotionModule } from './promotion/promotion.module';
import { HomepageSectionModule } from './homepage-section/homepage-section.module';
import { AppContentModule } from './app-content/app-content.module';
import { NotificationModule } from './notification/notification.module';
import { PublishModule } from './publish/publish.module';
import { PublicModule } from './public/public.module';
import { UploadModule } from './upload/upload.module';

@Module({
  imports: [
    OverviewModule,
    BannerModule,
    CategoryModule,
    CuisineModule,
    FeaturedRestaurantModule,
    PromotionModule,
    HomepageSectionModule,
    AppContentModule,
    NotificationModule,
    PublishModule,
    PublicModule,
    UploadModule,
  ],
  exports: [
    OverviewModule,
    BannerModule,
    CategoryModule,
    CuisineModule,
    FeaturedRestaurantModule,
    PromotionModule,
    HomepageSectionModule,
    AppContentModule,
    NotificationModule,
    PublishModule,
    PublicModule,
    UploadModule,
  ],
})
export class CmsModule {}
