import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from '../auth/session.service';

export interface UpdateProfileInput {
  occupation?: string;
  incomeRange?: string;
  financialGoals?: unknown;
  avatarUrl?: string;
}

@Injectable()
export class UserService {
  constructor(
    private prisma: PrismaService,
    private sessionService: SessionService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        email: true,
        kycLevel: true,
        status: true,
        createdAt: true,
        profile: {
          select: {
            fullName: true,
            dob: true,
            gender: true,
            occupation: true,
            incomeRange: true,
            financialGoals: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (!user) throw new NotFoundException('User not found.');
    return user;
  }

  async updateProfile(userId: string, input: UpdateProfileInput) {
    await this.prisma.userProfile.update({
      where: { userId },
      data: {
        occupation: input.occupation,
        incomeRange: input.incomeRange,
        financialGoals: input.financialGoals as object | undefined,
        avatarUrl: input.avatarUrl,
      },
    });
    return this.getMe(userId);
  }

  async getSessions(userId: string) {
    const sessions = await this.sessionService.findActive(userId);
    return sessions.map((s) => ({
      id: s.id,
      deviceId: s.deviceId,
      issuedAt: s.issuedAt,
      expiredAt: s.expiredAt,
    }));
  }

  async revokeSession(sessionId: string, userId: string) {
    await this.sessionService.revoke(sessionId, userId);
  }
}
