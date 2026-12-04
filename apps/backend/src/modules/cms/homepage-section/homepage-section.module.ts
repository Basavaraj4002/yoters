import { Module } from '@nestjs/common';
import { HomepageSectionController } from './homepage-section.controller';
import { HomepageSectionService } from './homepage-section.service';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [HomepageSectionController],
  providers: [HomepageSectionService],
  exports: [HomepageSectionService],
})
export class HomepageSectionModule {}
