import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { UserStatus, TicketStatus } from '@prisma/client';

const USER_STATUS = {
  ACTIVE: 'ACTIVE' as UserStatus,
  SUSPENDED: 'SUSPENDED' as UserStatus,
  CLOSED: 'CLOSED' as UserStatus,
};

const TICKET_STATUS = {
  OPEN: 'OPEN' as TicketStatus,
  IN_PROGRESS: 'IN_PROGRESS' as TicketStatus,
  RESOLVED: 'RESOLVED' as TicketStatus,
  CLOSED: 'CLOSED' as TicketStatus,
};

export interface AdminUserView {
  id: string;
  email: string;
  phone: string;
  kycLevel: number;
  status: UserStatus;
  isAdmin: boolean;
  createdAt: Date;
  fullName: string | null;
  walletBalance: string | null;
}

export interface AdminUserDetailView extends AdminUserView {
  sessions: { id: string; issuedAt: Date; expiredAt: Date; platform: string }[];
  devices: { id: string; platform: string; lastSeen: Date; trustedAt: Date | null }[];
  kycVerifications: { checkType: string; status: string; verifiedAt: Date | null }[];
}

export interface KycQueueItem {
  userId: string;
  fullName: string | null;
  email: string;
  level: number;
  verificationType: string;
  submittedAt: Date;
  reference: string;
}

export interface AdminStatsView {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  kycLevel0: number;
  kycLevel1: number;
  kycLevel2: number;
  kycLevel3: number;
  openTickets: number;
  pendingKycVerifications: number;
  totalWalletBalanceKobo: string;
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ─── Dashboard stats ──────────────────────────────────────────────────────────

  async getStats(): Promise<AdminStatsView> {
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      kycLevel0,
      kycLevel1,
      kycLevel2,
      kycLevel3,
      openTickets,
      pendingKyc,
      walletAgg,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: USER_STATUS.ACTIVE } }),
      this.prisma.user.count({ where: { status: USER_STATUS.SUSPENDED } }),
      this.prisma.user.count({ where: { kycLevel: 0 } }),
      this.prisma.user.count({ where: { kycLevel: 1 } }),
      this.prisma.user.count({ where: { kycLevel: 2 } }),
      this.prisma.user.count({ where: { kycLevel: 3 } }),
      this.prisma.supportTicket.count({ where: { status: TICKET_STATUS.OPEN } }),
      this.prisma.identityVerification.count({ where: { status: 'PENDING' } }),
      this.prisma.wallet.aggregate({ _sum: { unallocatedKobo: true } }),
    ]);

    return {
      totalUsers,
      activeUsers,
      suspendedUsers,
      kycLevel0,
      kycLevel1,
      kycLevel2,
      kycLevel3,
      openTickets,
      pendingKycVerifications: pendingKyc,
      totalWalletBalanceKobo: String(walletAgg._sum.unallocatedKobo ?? 0n),
    };
  }

  // ─── User management ──────────────────────────────────────────────────────────

  async listUsers(opts: {
    page?: number;
    limit?: number;
    query?: string;
    status?: UserStatus;
    kycLevel?: number;
  }): Promise<{ users: AdminUserView[]; total: number; page: number; limit: number }> {
    const page = opts.page ?? 1;
    const limit = Math.min(opts.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (opts.status) where.status = opts.status;
    if (opts.kycLevel !== undefined) where.kycLevel = opts.kycLevel;
    if (opts.query) {
      where.OR = [
        { email: { contains: opts.query, mode: 'insensitive' } },
        { phone: { contains: opts.query } },
        { profile: { fullName: { contains: opts.query, mode: 'insensitive' } } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          profile: { select: { fullName: true } },
          wallet: { select: { unallocatedKobo: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        phone: u.phone,
        kycLevel: u.kycLevel,
        status: u.status,
        isAdmin: u.isAdmin,
        createdAt: u.createdAt,
        fullName: u.profile?.fullName ?? null,
        walletBalance: u.wallet ? String(u.wallet.unallocatedKobo) : null,
      })),
      total,
      page,
      limit,
    };
  }

  async getUserDetail(userId: string): Promise<AdminUserDetailView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: { select: { fullName: true } },
        wallet: { select: { unallocatedKobo: true } },
        sessions: {
          where: { revokedAt: null, expiredAt: { gt: new Date() } },
          orderBy: { issuedAt: 'desc' },
          take: 10,
          include: { device: { select: { platform: true } } },
        },
        devices: {
          where: { revokedAt: null },
          orderBy: { lastSeen: 'desc' },
          take: 10,
        },
        identityVerifications: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!user) throw new NotFoundException('User not found');

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      kycLevel: user.kycLevel,
      status: user.status,
      isAdmin: user.isAdmin,
      createdAt: user.createdAt,
      fullName: user.profile?.fullName ?? null,
      walletBalance: user.wallet ? String(user.wallet.unallocatedKobo) : null,
      sessions: user.sessions.map((s) => ({
        id: s.id,
        issuedAt: s.issuedAt,
        expiredAt: s.expiredAt,
        platform: s.device.platform,
      })),
      devices: user.devices.map((d) => ({
        id: d.id,
        platform: d.platform,
        lastSeen: d.lastSeen,
        trustedAt: d.trustedAt,
      })),
      kycVerifications: user.identityVerifications.map((v) => ({
        checkType: v.checkType,
        status: v.status,
        verifiedAt: v.verifiedAt,
      })),
    };
  }

  async suspendUser(adminId: string, userId: string, reason: string): Promise<void> {
    if (adminId === userId) {
      throw new BadRequestException('Cannot suspend yourself');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, isAdmin: true },
    });

    if (!user) throw new NotFoundException('User not found');
    if (user.isAdmin) throw new BadRequestException('Cannot suspend another admin');
    if (user.status === USER_STATUS.SUSPENDED) {
      throw new BadRequestException('User is already suspended');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { status: USER_STATUS.SUSPENDED },
    });

    this.logger.warn(`Admin ${adminId} suspended user ${userId}: ${reason}`);
  }

  async unsuspendUser(adminId: string, userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });

    if (!user) throw new NotFoundException('User not found');
    if (user.status !== USER_STATUS.SUSPENDED) {
      throw new BadRequestException('User is not suspended');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { status: USER_STATUS.ACTIVE },
    });

    this.logger.log(`Admin ${adminId} unsuspended user ${userId}`);
  }

  // ─── KYC review queue ─────────────────────────────────────────────────────────

  async getKycQueue(): Promise<KycQueueItem[]> {
    const verifications = await this.prisma.identityVerification.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: 50,
      include: {
        user: {
          include: { profile: { select: { fullName: true } } },
        },
      },
    });

    return verifications.map((v) => ({
      userId: v.userId,
      fullName: v.user.profile?.fullName ?? null,
      email: v.user.email,
      level: v.user.kycLevel,
      verificationType: v.checkType,
      submittedAt: v.createdAt,
      reference: v.reference,
    }));
  }

  async approveKyc(adminId: string, reference: string): Promise<void> {
    const verification = await this.prisma.identityVerification.findUnique({
      where: { reference },
    });

    if (!verification) throw new NotFoundException('Verification not found');
    if (verification.status !== 'PENDING') {
      throw new BadRequestException('Verification is not pending');
    }

    await this.prisma.identityVerification.update({
      where: { reference },
      data: { status: 'VERIFIED', verifiedAt: new Date() },
    });

    this.logger.log(`Admin ${adminId} approved KYC ${reference} for user ${verification.userId}`);
  }

  async rejectKyc(adminId: string, reference: string, reason: string): Promise<void> {
    const verification = await this.prisma.identityVerification.findUnique({
      where: { reference },
    });

    if (!verification) throw new NotFoundException('Verification not found');
    if (verification.status !== 'PENDING') {
      throw new BadRequestException('Verification is not pending');
    }

    await this.prisma.identityVerification.update({
      where: { reference },
      data: { status: 'FAILED' },
    });

    this.logger.warn(
      `Admin ${adminId} rejected KYC ${reference} for user ${verification.userId}: ${reason}`,
    );
  }

  // ─── Support tickets ──────────────────────────────────────────────────────────

  async listTickets(opts: {
    status?: TicketStatus;
    page?: number;
    limit?: number;
  }): Promise<{ tickets: unknown[]; total: number }> {
    const page = opts.page ?? 1;
    const limit = Math.min(opts.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (opts.status) where.status = opts.status;

    const [tickets, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { email: true, profile: { select: { fullName: true } } } },
          _count: { select: { replies: true } },
        },
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    return {
      tickets: tickets.map((t) => ({
        id: t.id,
        subject: t.subject,
        category: t.category,
        priority: t.priority,
        status: t.status,
        assignedTo: t.assignedTo,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        resolvedAt: t.resolvedAt,
        replyCount: t._count.replies,
        user: {
          email: t.user.email,
          fullName: t.user.profile?.fullName ?? null,
        },
      })),
      total,
    };
  }

  async assignTicket(adminId: string, ticketId: string): Promise<void> {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Ticket not found');

    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        assignedTo: adminId,
        status: TICKET_STATUS.IN_PROGRESS,
      },
    });
  }

  async replyToTicket(adminId: string, ticketId: string, message: string): Promise<void> {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Ticket not found');

    await this.prisma.ticketReply.create({
      data: { ticketId, userId: adminId, message, isStaff: true },
    });
  }

  async resolveTicket(adminId: string, ticketId: string): Promise<void> {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Ticket not found');

    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: { status: TICKET_STATUS.RESOLVED, resolvedAt: new Date() },
    });

    this.logger.log(`Admin ${adminId} resolved ticket ${ticketId}`);
  }

  // ─── Limit overrides ──────────────────────────────────────────────────────────

  async overrideKycLevel(adminId: string, userId: string, level: number, reason: string): Promise<void> {
    if (level < 0 || level > 3) {
      throw new BadRequestException('KYC level must be between 0 and 3');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new NotFoundException('User not found');

    await this.prisma.user.update({ where: { id: userId }, data: { kycLevel: level } });

    this.logger.warn(
      `Admin ${adminId} overrode KYC level to ${level} for user ${userId}: ${reason}`,
    );
  }

  // ─── Read-only impersonation (audit-logged) ───────────────────────────────────

  async getImpersonationView(adminId: string, userId: string): Promise<AdminUserDetailView> {
    this.logger.warn(`IMPERSONATION: Admin ${adminId} viewed user ${userId} profile`);
    return this.getUserDetail(userId);
  }
}
