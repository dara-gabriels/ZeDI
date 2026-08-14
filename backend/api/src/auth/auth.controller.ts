import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyRequest, FastifyReply } from 'fastify';

// @fastify/cookie augments FastifyRequest/Reply at runtime but TS needs explicit types.
type CookieReply = FastifyReply & {
  setCookie(name: string, value: string, opts?: object): CookieReply;
  clearCookie(name: string, opts?: object): CookieReply;
};
type CookieRequest = FastifyRequest & { cookies: Record<string, string> };
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { DeviceService } from './device.service';
import { BiometricService } from './biometric.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from './jwt.service';

const REFRESH_COOKIE = 'zedi_refresh';

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private sessionService: SessionService,
    private deviceService: DeviceService,
    private biometricService: BiometricService,
  ) {}

  // ── Signup ────────────────────────────────────────────────────────────────

  @Post('phone/otp/send')
  @HttpCode(HttpStatus.NO_CONTENT)
  async sendPhoneOtp(@Body() body: { phone: string }) {
    await this.authService.initiatePhoneOtp(body.phone);
  }

  @Post('phone/otp/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verifyPhoneOtp(@Body() body: { phone: string; code: string }) {
    await this.authService.verifyPhoneOtp(body.phone, body.code);
  }

  @Post('email/otp/send')
  @HttpCode(HttpStatus.NO_CONTENT)
  async sendEmailOtp(@Body() body: { phone: string; email: string }) {
    await this.authService.initiateEmailOtp(body.phone, body.email);
  }

  @Post('email/otp/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verifyEmailOtp(@Body() body: { phone: string; email: string; code: string }) {
    await this.authService.verifyEmailOtp(body.phone, body.email, body.code);
  }

  @Post('signup')
  async signup(
    @Body()
    body: {
      phone: string;
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      deviceId: string;
      fingerprint: string;
      platform: string;
      userAgent?: string;
    },
    @Res({ passthrough: true }) reply: CookieReply,
  ) {
    const tokens = await this.authService.completeSignup(body);
    this.setRefreshCookie(reply, tokens.refreshToken);
    return { accessToken: tokens.accessToken };
  }

  // ── Login ─────────────────────────────────────────────────────────────────

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body()
    body: {
      email: string;
      password: string;
      deviceId: string;
      fingerprint: string;
      platform: string;
      userAgent?: string;
    },
    @Res({ passthrough: true }) reply: CookieReply,
  ) {
    const { tokens, requiresOtp } = await this.authService.login(body);
    if (requiresOtp) {
      return { requiresOtp: true, message: 'OTP sent to registered email.' };
    }
    this.setRefreshCookie(reply, tokens.refreshToken);
    return { accessToken: tokens.accessToken, requiresOtp: false };
  }

  @Post('login/otp-verify')
  @HttpCode(HttpStatus.OK)
  async loginOtpVerify(
    @Body()
    body: {
      email: string;
      code: string;
      deviceId: string;
      fingerprint: string;
      platform: string;
      userAgent?: string;
    },
    @Res({ passthrough: true }) reply: CookieReply,
  ) {
    const tokens = await this.authService.loginOtpStepUp(body.email, body.code, body);
    this.setRefreshCookie(reply, tokens.refreshToken);
    return { accessToken: tokens.accessToken };
  }

  // ── Token management ──────────────────────────────────────────────────────

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: CookieRequest,
    @Res({ passthrough: true }) reply: CookieReply,
  ) {
    const rawToken = (req.cookies as Record<string, string>)[REFRESH_COOKIE];
    if (!rawToken) {
      return reply.status(HttpStatus.UNAUTHORIZED).send({ message: 'No refresh token.' });
    }
    const tokens = await this.authService.refresh(rawToken);
    this.setRefreshCookie(reply, tokens.refreshToken);
    return { accessToken: tokens.accessToken };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async logout(
    @CurrentUser() user: AccessTokenPayload,
    @Res({ passthrough: true }) reply: CookieReply,
  ) {
    await this.authService.logout(user.sessionId, user.sub);
    reply.clearCookie(REFRESH_COOKIE);
  }

  // ── PIN ───────────────────────────────────────────────────────────────────

  @Post('pin/set')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async setPin(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { pin: string },
  ) {
    await this.authService.setPin(user.sub, body.pin);
  }

  @Post('pin/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async verifyPin(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { pin: string },
  ) {
    await this.authService.verifyPin(user.sub, body.pin);
  }

  @Post('pin/change')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async changePin(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { currentPin: string; newPin: string },
  ) {
    await this.authService.changePin(user.sub, body.currentPin, body.newPin);
  }

  // ── Biometric ──────────────────────────────────────────────────────────

  @Get('biometric/status')
  @UseGuards(JwtAuthGuard)
  async biometricStatus(@CurrentUser() user: AccessTokenPayload) {
    const hasCredentials = await this.biometricService.hasCredentials(user.sub);
    return { enabled: hasCredentials };
  }

  @Post('biometric/register/options')
  @UseGuards(JwtAuthGuard)
  async biometricRegisterOptions(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { deviceName?: string },
  ) {
    return this.biometricService.generateRegistrationOptions(user.sub, body.deviceName);
  }

  @Post('biometric/register/verify')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async biometricRegisterVerify(
    @CurrentUser() user: AccessTokenPayload,
    @Body()
    body: {
      credential: {
        id: string;
        rawId: string;
        response: {
          clientDataJSON: string;
          attestationObject: string;
        };
        type: string;
      };
      deviceId: string;
      fingerprint: string;
      platform: string;
      userAgent?: string;
    },
  ) {
    await this.biometricService.verifyRegistration(user.sub, body.credential, {
      deviceId: body.deviceId,
      fingerprint: body.fingerprint,
      platform: body.platform,
      userAgent: body.userAgent,
    });
  }

  @Post('biometric/login/options')
  async biometricLoginOptions(@Body() body: { deviceId?: string }) {
    return this.biometricService.generateAuthenticationOptions(body.deviceId);
  }

  @Post('biometric/login/verify')
  @HttpCode(HttpStatus.OK)
  async biometricLoginVerify(
    @Body()
    body: {
      credential: {
        id: string;
        rawId: string;
        response: {
          authenticatorData: string;
          clientDataJSON: string;
          signature: string;
          userHandle?: string;
        };
        type: string;
      };
      deviceId: string;
      fingerprint: string;
      platform: string;
      userAgent?: string;
    },
    @Res({ passthrough: true }) reply: CookieReply,
  ) {
    const tokens = await this.biometricService.verifyAuthentication(body.credential, {
      deviceId: body.deviceId,
      fingerprint: body.fingerprint,
      platform: body.platform,
      userAgent: body.userAgent,
    });
    this.setRefreshCookie(reply, tokens.refreshToken);
    return { accessToken: tokens.accessToken };
  }

  @Post('biometric/disable')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async biometricDisable(@CurrentUser() user: AccessTokenPayload) {
    await this.biometricService.removeAllCredentials(user.sub);
  }

  // ── Session Management ────────────────────────────────────────────────────

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  async listSessions(@CurrentUser() user: AccessTokenPayload) {
    const sessions = await this.sessionService.findActive(user.sub);
    return {
      sessions: sessions.map((s) => ({
        id: s.id,
        deviceId: s.deviceId,
        issuedAt: s.issuedAt,
        expiredAt: s.expiredAt,
        isCurrent: s.id === user.sessionId,
      })),
    };
  }

  @Post('sessions/:id/revoke')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async revokeSession(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') sessionId: string,
  ) {
    await this.sessionService.revoke(sessionId, user.sub);
  }

  @Post('sessions/revoke-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async revokeAllSessions(@CurrentUser() user: AccessTokenPayload) {
    await this.sessionService.revokeAll(user.sub);
  }

  // ── Device Management ─────────────────────────────────────────────────────

  @Get('devices')
  @UseGuards(JwtAuthGuard)
  async listDevices(@CurrentUser() user: AccessTokenPayload) {
    const devices = await this.deviceService.findByUser(user.sub);
    return {
      devices: devices.map((d) => ({
        id: d.id,
        deviceId: d.deviceId,
        platform: d.platform,
        userAgent: d.userAgent,
        lastSeen: d.lastSeen,
        trustedAt: d.trustedAt,
        isCurrent: d.id === user.deviceId,
      })),
    };
  }

  @Post('devices/:id/revoke')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async revokeDevice(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') deviceId: string,
  ) {
    await this.deviceService.revoke(deviceId, user.sub);
  }

  @Post('devices/:id/trust')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async trustDevice(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') deviceId: string,
  ) {
    await this.deviceService.markTrusted(deviceId);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private setRefreshCookie(reply: CookieReply, token: string) {
    const isProd = process.env.NODE_ENV === 'production';
    reply.setCookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'strict' : 'lax',
      path: '/v1/auth',
      maxAge: 30 * 24 * 60 * 60,
    });
  }
}
