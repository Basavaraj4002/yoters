import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AppContentService } from './app-content.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@Controller('cms/app-content')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
export class AppContentController {
  constructor(private readonly service: AppContentService) {}

  @Get('theme')
  async getTheme() {
    return this.service.getTheme();
  }

  @Put('theme')
  async updateTheme(
    @Body() body: { theme?: Record<string, any>; publishImmediately?: boolean },
  ) {
    return this.service.updateTheme(
      body?.theme || body,
      body?.publishImmediately !== false,
    );
  }

  @Post('fetch-image-data-url')
  async fetchImageAsDataUrl(@Body('url') url: string) {
    return this.service.fetchImageAsDataUrl(url);
  }

  @Get()
  async findAll(@Query('group') group?: string) {
    return this.service.findAll(group);
  }

  @Post()
  async create(@Body() body: any) {
    return this.service.create(body);
  }

  @Patch(':id/draft')
  async saveDraft(@Param('id') id: string, @Body('draftValue') draftValue: string) {
    return this.service.saveDraft(id, draftValue);
  }

  @Post(':id/publish')
  async publish(@Param('id') id: string) {
    return this.service.publish(id);
  }

  @Post('bulk-draft')
  async bulkUpdateDrafts(@Body('items') items: Array<{ id: string; draftValue: string }>) {
    return this.service.bulkUpdateDrafts(items || []);
  }

  @Post('bulk-publish')
  async bulkPublish() {
    return this.service.bulkPublish();
  }
}
