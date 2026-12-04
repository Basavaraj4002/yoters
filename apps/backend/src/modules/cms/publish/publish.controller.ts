import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { PublishService } from './publish.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@Controller('cms')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
export class PublishController {
  constructor(private readonly publishService: PublishService) {}

  @Get('publish/preview')
  async getPublishPreview() {
    return this.publishService.getPublishPreview();
  }

  @Post('publish')
  async publishNow(@Req() req: any, @Body('changeSummary') changeSummary?: string) {
    const user = req.user;
    const publishedBy = user?.email || user?.name || 'Platform Owner';
    return this.publishService.publishNow(publishedBy, changeSummary);
  }

  @Get('versions')
  async getVersions() {
    return this.publishService.getVersions();
  }

  @Get('versions/:id')
  async getVersion(@Param('id') id: string) {
    return this.publishService.getVersion(id);
  }

  @Post('rollback/:id')
  async rollback(@Param('id') id: string, @Req() req: any) {
    const user = req.user;
    const performedBy = user?.email || user?.name || 'Platform Owner';
    return this.publishService.rollbackToVersion(id, performedBy);
  }
}
