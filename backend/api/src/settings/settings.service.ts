import {
  Injectable,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PinService } from '../auth/pin.service';
import { PasswordService } from '../auth/password.service';

export interface DeviceView {
  id: string;
  deviceId: string;
  fingerprint: string;
  platform: string;
  userAgent: string | null;
  lastSeen: Date;
  trustedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  isCurrent: boolean;
}

export interface SessionView {
  id: string;
  deviceId: string;
  platform: string;
  issuedAt: Date;
  expiredAt: Date;
  isCurrent: boolean;
}

export interface ProfileView {
  id: string;
  email: string;
  phone: string;
  kycLevel: number;
  fullName: string | null;
  avatarUrl: string | null;
  dob: Date | null;
  gender: string | null;
  occupation: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pinService: PinService,
    private readonly passwordService: PasswordService,
  ) {}

  // ─── Profile ─────────────────────────────────────────────────────────────────

  async getProfile(userId: string): Promise<ProfileView> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: true },
    });

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      kycLevel: user.kycLevel,
      fullName: user.profile?.fullName ?? null,
      avatarUrl: user.profile?.avatarUrl ?? null,
      dob: user.profile?.dob ?? null,
      gender: user.profile?.gender ?? null,
      occupation: user.profile?.occupation ?? null,
      address: user.profile?.address ?? null,
      city: user.profile?.city ?? null,
      state: user.profile?.state ?? null,
      postalCode: user.profile?.postalCode ?? null,
    };
  }

  async updateProfile(
    userId: string,
    data: {
      fullName?: string;
      avatarUrl?: string;
      gender?: string;
      occupation?: string;
    },
  ): Promise<ProfileView> {
    await this.prisma.userProfile.upsert({
      where: { userId },
      update: data,
      create: { userId, fullName: data.fullName ?? '', ...data },
    });

    return this.getProfile(userId);
  }

  // ─── PIN management ───────────────────────────────────────────────────────────

  async changePin(userId: string, currentPin: string, newPin: string): Promise<void> {
    if (!/^\d{6}$/.test(newPin)) {
      throw new BadRequestException('PIN must be exactly 6 digits');
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { pinHash: true },
    });

    if (!user.pinHash) {
      throw new BadRequestException('No PIN set on this account');
    }

    const valid = await this.pinService.verify(currentPin, user.pinHash);
    if (!valid) {
      throw new UnauthorizedException('Current PIN is incorrect');
    }

    const newHash = await this.pinService.hash(newPin);
    await this.prisma.user.update({
      where: { id: userId },
      data: { pinHash: newHash, pinFailCount: 0 },
    });
  }

  async setPin(userId: string, pin: string, currentPassword: string): Promise<void> {
    if (!/^\d{6}$/.test(pin)) {
      throw new BadRequestException('PIN must be exactly 6 digits');
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });

    const passwordValid = await this.passwordService.verify(currentPassword, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Password is incorrect');
    }

    const pinHash = await this.pinService.hash(pin);
    await this.prisma.user.update({
      where: { id: userId },
      data: { pinHash, pinFailCount: 0 },
    });
  }

  // ─── Password management ──────────────────────────────────────────────────────

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    if (newPassword.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });

    const valid = await this.passwordService.verify(currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await this.passwordService.hash(newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });
  }

  // ─── Device management ────────────────────────────────────────────────────────

  async listDevices(userId: string, currentDeviceId?: string): Promise<DeviceView[]> {
    const devices = await this.prisma.device.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastSeen: 'desc' },
    });

    return devices.map((d) => ({
      id: d.id,
      deviceId: d.deviceId,
      fingerprint: d.fingerprint,
      platform: d.platform,
      userAgent: d.userAgent,
      lastSeen: d.lastSeen,
      trustedAt: d.trustedAt,
      revokedAt: d.revokedAt,
      createdAt: d.createdAt,
      isCurrent: d.deviceId === currentDeviceId,
    }));
  }

  async revokeDevice(userId: string, deviceId: string, currentDeviceId?: string): Promise<void> {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, userId },
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }

    if (device.deviceId === currentDeviceId) {
      throw new BadRequestException('Cannot revoke your current device');
    }

    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { deviceId: device.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.device.update({
        where: { id: deviceId },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  async trustDevice(userId: string, deviceId: string): Promise<DeviceView> {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, userId },
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }

    const updated = await this.prisma.device.update({
      where: { id: deviceId },
      data: { trustedAt: new Date() },
    });

    return {
      id: updated.id,
      deviceId: updated.deviceId,
      fingerprint: updated.fingerprint,
      platform: updated.platform,
      userAgent: updated.userAgent,
      lastSeen: updated.lastSeen,
      trustedAt: updated.trustedAt,
      revokedAt: updated.revokedAt,
      createdAt: updated.createdAt,
      isCurrent: false,
    };
  }

  // ─── Session management ───────────────────────────────────────────────────────

  async listSessions(userId: string, currentSessionId?: string): Promise<SessionView[]> {
    const sessions = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiredAt: { gt: new Date() } },
      include: { device: { select: { deviceId: true, platform: true } } },
      orderBy: { issuedAt: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      deviceId: s.deviceId,
      platform: s.device.platform,
      issuedAt: s.issuedAt,
      expiredAt: s.expiredAt,
      isCurrent: s.id === currentSessionId,
    }));
  }

  async revokeSession(userId: string, sessionId: string, currentSessionId?: string): Promise<void> {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (session.id === currentSessionId) {
      throw new BadRequestException('Cannot revoke your current session. Use logout instead.');
    }

    await this.prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllOtherSessions(userId: string, currentSessionId: string): Promise<{ count: number }> {
    const result = await this.prisma.session.updateMany({
      where: { userId, id: { not: currentSessionId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { count: result.count };
  }

  // ─── Account closure ──────────────────────────────────────────────────────────

  async requestAccountClosure(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
      // include wallet balance check
    });

    const valid = await this.passwordService.verify(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Password is incorrect');
    }

    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (wallet && (wallet.unallocatedKobo > 0n)) {
      throw new BadRequestException(
        'Cannot close account with remaining wallet balance. Please withdraw or transfer all funds first.',
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { status: 'CLOSED' as never },
    });
  }
}
