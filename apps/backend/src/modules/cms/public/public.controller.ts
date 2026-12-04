import { Controller, Get } from '@nestjs/common';
import { PublicService } from './public.service';
import { Public } from '../../auth/decorators/public.decorator';

@Public()
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('homepage')
  async getHomepage() {
    return this.publicService.getPublishedHomepage();
  }
}
