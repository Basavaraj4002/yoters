import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { HomepageSectionService } from './homepage-section.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@Controller('cms/home-sections')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
export class HomepageSectionController {
  constructor(private readonly sectionService: HomepageSectionService) {}

  @Get()
  async findAll() {
    return this.sectionService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.sectionService.findOne(id);
  }

  @Post()
  async create(@Body() body: any) {
    return this.sectionService.create(body);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: any) {
    return this.sectionService.update(id, body);
  }

  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.sectionService.delete(id);
  }

  @Patch(':id/status')
  async toggleVisibility(@Param('id') id: string) {
    return this.sectionService.toggleVisibility(id);
  }

  @Post('reorder')
  async reorder(@Body('items') items: Array<{ id: string; displayOrder: number }>) {
    return this.sectionService.reorder(items || []);
  }

  @Post('init-defaults')
  async initDefaults() {
    return this.sectionService.initDefaults();
  }
}
