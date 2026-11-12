import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { QrController } from './qr.controller';
import { QrService } from './qr.service';

@Module({
  imports: [DatabaseModule, AuditModule, AuthModule],
  controllers: [QrController],
  providers: [QrService],
  exports: [QrService],
})
export class QrModule {}

