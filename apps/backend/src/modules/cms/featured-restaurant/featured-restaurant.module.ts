import { Module } from '@nestjs/common';
import { FeaturedRestaurantController } from './featured-restaurant.controller';
import { FeaturedRestaurantService } from './featured-restaurant.service';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [FeaturedRestaurantController],
  providers: [FeaturedRestaurantService],
  exports: [FeaturedRestaurantService],
})
export class FeaturedRestaurantModule {}
