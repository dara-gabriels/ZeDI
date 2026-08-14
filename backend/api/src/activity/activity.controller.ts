import { Controller, Get, Query, UseGuards, Request } from '@nestjs/common';
import { ActivityService, ActivityPage } from './activity.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

interface AuthRequest {
  user: { sub: string };
}

@Controller('activity')
@UseGuards(JwtAuthGuard)
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get()
  list(
    @Request() req: AuthRequest,
    @Query('type') type?: string,
    @Query('cursor') cursor?: string,
  ): Promise<ActivityPage> {
    return this.activityService.list(req.user.sub, { type, cursor });
  }
}
