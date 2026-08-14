import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtTokenService } from './jwt.service';
import type { Session } from '@prisma/client';

@Injectable()
export class SessionService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtTokenService,
  ) {}

  async create(
    userId: string,
    deviceId: string,
    rotatedFrom?: string,
  ): Promise<{ session: Session; rawRefreshToken: string }> {
    const { raw, hash, expiresAt } = this.jwtService.generateRefreshToken();

    const session = await this.prisma.session.create({
      data: {
        userId,
        deviceId,
        refreshTokenHash: hash,
        rotatedFrom,
        expiredAt: expiresAt,
      },
    });

    return { session, rawRefreshToken: raw };
  }

  async rotate(
    rawToken: string,
  ): Promise<{ session: Session; rawRefreshToken: string }> {
    const { createHash } = await import('crypto');
    const hash = createHash('sha256').update(rawToken).digest('hex');

    const existing = await this.prisma.session.findUnique({
      where: { refreshTokenHash: hash },
    });

    if (!existing) {
      throw new UnauthorizedException('Refresh token not found.');
    }

    // Token replay detection — revoke the whole session family
    if (existing.revokedAt) {
      await this.prisma.session.updateMany({
        where: { userId: existing.userId },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException(
        'Refresh token reuse detected. All sessions revoked. Please log in again.',
      );
    }

    if (existing.expiredAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired. Please log in again.');
    }

    // Revoke the old token
    await this.prisma.session.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    // Issue a new one
    return this.create(existing.userId, existing.deviceId, existing.id);
  }

  async revoke(sessionId: string, userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, userId },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAll(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async findActive(userId: string): Promise<Session[]> {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiredAt: { gt: new Date() } },
      orderBy: { issuedAt: 'desc' },
    });
  }

  async validateRefreshToken(rawToken: string): Promise<Session> {
    const { createHash } = await import('crypto');
    const hash = createHash('sha256').update(rawToken).digest('hex');
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: hash },
    });
    if (!session || session.revokedAt || session.expiredAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }
    return session;
  }
}
