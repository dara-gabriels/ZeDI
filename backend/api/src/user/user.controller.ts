import {
  Controller,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UserService } from './user.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(private userService: UserService) {}

  @Get()
  getMe(@CurrentUser() user: AccessTokenPayload) {
    return this.userService.getMe(user.sub);
  }

  @Patch()
  updateProfile(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { occupation?: string; incomeRange?: string; avatarUrl?: string },
  ) {
    return this.userService.updateProfile(user.sub, body);
  }

  @Get('sessions')
  getSessions(@CurrentUser() user: AccessTokenPayload) {
    return this.userService.getSessions(user.sub);
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  revokeSession(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') sessionId: string,
  ) {
    return this.userService.revokeSession(sessionId, user.sub);
  }
}
