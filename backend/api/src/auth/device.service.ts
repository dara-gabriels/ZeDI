import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Device } from '@prisma/client';

export interface RegisterDeviceInput {
  userId: string;
  deviceId: string;
  fingerprint: string;
  platform: string;
  userAgent?: string;
}

@Injectable()
export class DeviceService {
  constructor(private prisma: PrismaService) {}

  async registerOrUpdate(input: RegisterDeviceInput): Promise<Device> {
    return this.prisma.device.upsert({
      where: { deviceId: input.deviceId },
      create: {
        userId: input.userId,
        deviceId: input.deviceId,
        fingerprint: input.fingerprint,
        platform: input.platform,
        userAgent: input.userAgent,
        lastSeen: new Date(),
      },
      update: {
        lastSeen: new Date(),
        userAgent: input.userAgent,
      },
    });
  }

  async isTrusted(deviceId: string): Promise<boolean> {
    const device = await this.prisma.device.findUnique({
      where: { deviceId },
      select: { trustedAt: true, revokedAt: true },
    });
    if (!device || device.revokedAt) return false;
    return !!device.trustedAt;
  }

  async markTrusted(deviceId: string): Promise<void> {
    await this.prisma.device.update({
      where: { deviceId },
      data: { trustedAt: new Date() },
    });
  }

  async revoke(deviceId: string, userId: string): Promise<void> {
    await this.prisma.device.updateMany({
      where: { deviceId, userId },
      data: { revokedAt: new Date() },
    });
  }

  async findByUser(userId: string): Promise<Device[]> {
    return this.prisma.device.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastSeen: 'desc' },
    });
  }
}
