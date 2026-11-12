import { Module } from '@nestjs/common';
import { MenuManagementController } from './menu-management.controller';
import { MenuPublicController } from './menu-public.controller';
import { MenuService } from './menu.service';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [AuthModule, StorageModule],
  controllers: [MenuManagementController, MenuPublicController],
  providers: [MenuService],
  exports: [MenuService],
})
export class MenuModule {}

