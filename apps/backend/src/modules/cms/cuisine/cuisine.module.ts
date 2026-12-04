import { Module } from '@nestjs/common';
import { CuisineController } from './cuisine.controller';
import { CuisineService } from './cuisine.service';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [CuisineController],
  providers: [CuisineService],
  exports: [CuisineService],
})
export class CuisineModule {}
