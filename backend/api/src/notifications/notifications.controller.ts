import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  /** GET /v1/notifications — list with unread count */
  @Get()
  async list(@CurrentUser() user: AccessTokenPayload) {
    const [items, unreadCount] = await Promise.all([
      this.notificationsService.list(user.sub),
      this.notificationsService.getUnreadCount(user.sub),
    ]);
    return { items, unreadCount };
  }

  /** POST /v1/notifications/:id/read — mark single as read */
  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  async markAsRead(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ) {
    return this.notificationsService.markAsRead(user.sub, id);
  }

  /** POST /v1/notifications/read-all — mark all as read */
  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  async markAllAsRead(@CurrentUser() user: AccessTokenPayload) {
    return this.notificationsService.markAllAsRead(user.sub);
  }
}
