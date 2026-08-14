import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AccessTokenPayload } from '../auth/jwt.service';

type AuthRequest = Request & { user: AccessTokenPayload };

@Controller('settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  // ─── Profile ─────────────────────────────────────────────────────────────────

  @Get('profile')
  getProfile(@Req() req: AuthRequest) {
    return this.settingsService.getProfile(req.user.sub);
  }

  @Patch('profile')
  updateProfile(
    @Req() req: AuthRequest,
    @Body() body: { fullName?: string; avatarUrl?: string; gender?: string; occupation?: string },
  ) {
    return this.settingsService.updateProfile(req.user.sub, body);
  }

  // ─── PIN ─────────────────────────────────────────────────────────────────────

  @Post('pin/change')
  @HttpCode(HttpStatus.NO_CONTENT)
  changePin(
    @Req() req: AuthRequest,
    @Body() body: { currentPin: string; newPin: string },
  ) {
    return this.settingsService.changePin(req.user.sub, body.currentPin, body.newPin);
  }

  @Post('pin/set')
  @HttpCode(HttpStatus.NO_CONTENT)
  setPin(
    @Req() req: AuthRequest,
    @Body() body: { pin: string; currentPassword: string },
  ) {
    return this.settingsService.setPin(req.user.sub, body.pin, body.currentPassword);
  }

  // ─── Password ─────────────────────────────────────────────────────────────────

  @Post('password/change')
  @HttpCode(HttpStatus.NO_CONTENT)
  changePassword(
    @Req() req: AuthRequest,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    return this.settingsService.changePassword(
      req.user.sub,
      body.currentPassword,
      body.newPassword,
    );
  }

  // ─── Devices ─────────────────────────────────────────────────────────────────

  @Get('devices')
  listDevices(@Req() req: AuthRequest) {
    return this.settingsService.listDevices(req.user.sub, req.user.deviceId);
  }

  @Delete('devices/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  revokeDevice(@Req() req: AuthRequest, @Param('id') deviceId: string) {
    return this.settingsService.revokeDevice(req.user.sub, deviceId, req.user.deviceId);
  }

  @Post('devices/:id/trust')
  trustDevice(@Req() req: AuthRequest, @Param('id') deviceId: string) {
    return this.settingsService.trustDevice(req.user.sub, deviceId);
  }

  // ─── Sessions ─────────────────────────────────────────────────────────────────

  @Get('sessions')
  listSessions(@Req() req: AuthRequest) {
    return this.settingsService.listSessions(req.user.sub, req.user.sessionId);
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  revokeSession(@Req() req: AuthRequest, @Param('id') sessionId: string) {
    return this.settingsService.revokeSession(req.user.sub, sessionId, req.user.sessionId);
  }

  @Post('sessions/revoke-all-others')
  revokeAllOtherSessions(@Req() req: AuthRequest) {
    return this.settingsService.revokeAllOtherSessions(req.user.sub, req.user.sessionId);
  }

  // ─── Account ─────────────────────────────────────────────────────────────────

  @Post('account/close')
  @HttpCode(HttpStatus.NO_CONTENT)
  requestAccountClosure(@Req() req: AuthRequest, @Body() body: { password: string }) {
    return this.settingsService.requestAccountClosure(req.user.sub, body.password);
  }
}
