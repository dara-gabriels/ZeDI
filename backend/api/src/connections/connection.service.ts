import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConnectionStatus, SocialPlatform, Prisma } from '@prisma/client';

export interface ConnectionView {
  id: string;
  status: ConnectionStatus;
  message: string | null;
  createdAt: Date;
  updatedAt: Date;
  user: {
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
  };
}

export interface SocialLinkView {
  id: string;
  platform: SocialPlatform;
  platformUserId: string;
  username: string | null;
  profileUrl: string | null;
  isPublic: boolean;
  createdAt: Date;
}

type UserWithProfile = {
  id: string;
  email: string;
  profile: { fullName: string | null; avatarUrl: string | null } | null;
};

const USER_SELECT = {
  id: true,
  email: true,
  profile: { select: { fullName: true, avatarUrl: true } },
} as const;

@Injectable()
export class ConnectionService {
  constructor(private readonly prisma: PrismaService) {}

  /** Send a connection request to another user */
  async sendRequest(
    requesterId: string,
    recipientId: string,
    message?: string,
  ): Promise<ConnectionView> {
    if (requesterId === recipientId) {
      throw new ConflictException('Cannot connect with yourself');
    }

    const recipient = await this.prisma.user.findUnique({
      where: { id: recipientId },
      select: USER_SELECT,
    });
    if (!recipient) {
      throw new NotFoundException('User not found');
    }

    const existing = await this.prisma.connection.findFirst({
      where: {
        OR: [
          { requesterId, recipientId },
          { requesterId: recipientId, recipientId: requesterId },
        ],
      },
    });

    if (existing) {
      if (existing.status === ConnectionStatus.BLOCKED) {
        throw new ForbiddenException('Unable to send request');
      }
      if (existing.status === ConnectionStatus.ACCEPTED) {
        throw new ConflictException('Already connected with this user');
      }
      if (existing.requesterId === requesterId && existing.status === ConnectionStatus.PENDING) {
        throw new ConflictException('Connection request already sent');
      }
      if (existing.recipientId === requesterId && existing.status === ConnectionStatus.PENDING) {
        throw new ConflictException('User has already sent you a request. Accept it to connect.');
      }
    }

    const conn = await this.prisma.connection.create({
      data: {
        requesterId,
        recipientId,
        message: message || null,
        status: ConnectionStatus.PENDING,
      },
      include: {
        recipient: { select: USER_SELECT },
      },
    });

    return this.toView(conn, conn.recipient as UserWithProfile);
  }

  /** Accept a pending connection request */
  async acceptRequest(userId: string, connectionId: string): Promise<ConnectionView> {
    const conn = await this.prisma.connection.findUnique({
      where: { id: connectionId },
      include: {
        requester: { select: USER_SELECT },
        recipient: true,
      },
    });

    if (!conn) {
      throw new NotFoundException('Connection not found');
    }

    if (conn.recipientId !== userId) {
      throw new ForbiddenException('Only the recipient can accept this request');
    }

    if (conn.status !== ConnectionStatus.PENDING) {
      throw new ConflictException('Request is no longer pending');
    }

    const updated = await this.prisma.connection.update({
      where: { id: connectionId },
      data: { status: ConnectionStatus.ACCEPTED },
      include: {
        requester: { select: USER_SELECT },
      },
    });

    return this.toView(updated, updated.requester as UserWithProfile);
  }

  /** Decline a pending connection request */
  async declineRequest(userId: string, connectionId: string): Promise<ConnectionView> {
    const conn = await this.prisma.connection.findUnique({
      where: { id: connectionId },
      include: {
        requester: { select: USER_SELECT },
        recipient: true,
      },
    });

    if (!conn) {
      throw new NotFoundException('Connection not found');
    }

    if (conn.recipientId !== userId) {
      throw new ForbiddenException('Only the recipient can decline this request');
    }

    if (conn.status !== ConnectionStatus.PENDING) {
      throw new ConflictException('Request is no longer pending');
    }

    const updated = await this.prisma.connection.update({
      where: { id: connectionId },
      data: { status: ConnectionStatus.DECLINED },
      include: {
        requester: { select: USER_SELECT },
      },
    });

    return this.toView(updated, updated.requester as UserWithProfile);
  }

  /** Block a user (creates or updates connection) */
  async blockUser(
    blockerId: string,
    blockedId: string,
  ): Promise<ConnectionView> {
    if (blockerId === blockedId) {
      throw new ConflictException('Cannot block yourself');
    }

    const blocked = await this.prisma.user.findUnique({
      where: { id: blockedId },
      select: USER_SELECT,
    });
    if (!blocked) {
      throw new NotFoundException('User not found');
    }

    const existing = await this.prisma.connection.findFirst({
      where: {
        OR: [
          { requesterId: blockerId, recipientId: blockedId },
          { requesterId: blockedId, recipientId: blockerId },
        ],
      },
    });

    if (existing) {
      if (existing.requesterId === blockerId) {
        const updated = await this.prisma.connection.update({
          where: { id: existing.id },
          data: { status: ConnectionStatus.BLOCKED },
          include: {
            recipient: { select: USER_SELECT },
          },
        });
        return this.toView(updated, updated.recipient as UserWithProfile);
      } else {
        await this.prisma.connection.delete({ where: { id: existing.id } });
      }
    }

    const conn = await this.prisma.connection.create({
      data: {
        requesterId: blockerId,
        recipientId: blockedId,
        status: ConnectionStatus.BLOCKED,
      },
      include: {
        recipient: { select: USER_SELECT },
      },
    });

    return this.toView(conn, conn.recipient as UserWithProfile);
  }

  /** Unblock a user */
  async unblockUser(unblockerId: string, connectionId: string): Promise<void> {
    const conn = await this.prisma.connection.findUnique({
      where: { id: connectionId },
    });

    if (!conn) {
      throw new NotFoundException('Connection not found');
    }

    if (conn.requesterId !== unblockerId || conn.status !== ConnectionStatus.BLOCKED) {
      throw new ForbiddenException('Not authorized to unblock');
    }

    await this.prisma.connection.delete({ where: { id: connectionId } });
  }

  /** List all accepted connections for a user */
  async listConnections(userId: string): Promise<ConnectionView[]> {
    const connections = await this.prisma.connection.findMany({
      where: {
        OR: [{ requesterId: userId }, { recipientId: userId }],
        status: ConnectionStatus.ACCEPTED,
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        requester: { select: USER_SELECT },
        recipient: { select: USER_SELECT },
      },
    });

    return connections.map((c) =>
      this.toView(
        c,
        (c.requesterId === userId ? c.recipient : c.requester) as UserWithProfile,
      ),
    );
  }

  /** List pending requests received by user */
  async listPendingRequests(userId: string): Promise<ConnectionView[]> {
    const requests = await this.prisma.connection.findMany({
      where: {
        recipientId: userId,
        status: ConnectionStatus.PENDING,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        requester: { select: USER_SELECT },
      },
    });

    return requests.map((r) => this.toView(r, r.requester as UserWithProfile));
  }

  /** List pending requests sent by user */
  async listSentRequests(userId: string): Promise<ConnectionView[]> {
    const requests = await this.prisma.connection.findMany({
      where: {
        requesterId: userId,
        status: ConnectionStatus.PENDING,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        recipient: { select: USER_SELECT },
      },
    });

    return requests.map((r) => this.toView(r, r.recipient as UserWithProfile));
  }

  /** List blocked users */
  async listBlocked(userId: string): Promise<ConnectionView[]> {
    const blocked = await this.prisma.connection.findMany({
      where: {
        requesterId: userId,
        status: ConnectionStatus.BLOCKED,
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        recipient: { select: USER_SELECT },
      },
    });

    return blocked.map((b) => this.toView(b, b.recipient as UserWithProfile));
  }

  /** Get connection status between two users */
  async getConnectionStatus(userId: string, otherUserId: string): Promise<{
    status: ConnectionStatus | null;
    connectionId: string | null;
    direction: 'sent' | 'received' | null;
  }> {
    const conn = await this.prisma.connection.findFirst({
      where: {
        OR: [
          { requesterId: userId, recipientId: otherUserId },
          { requesterId: otherUserId, recipientId: userId },
        ],
      },
    });

    if (!conn) {
      return { status: null, connectionId: null, direction: null };
    }

    const direction: 'sent' | 'received' = conn.requesterId === userId ? 'sent' : 'received';

    return {
      status: conn.status,
      connectionId: conn.id,
      direction,
    };
  }

  /** Search users to connect with (excludes self, blocked, and already connected) */
  async searchUsers(
    userId: string,
    query: string,
    limit = 20,
  ): Promise<{
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
  }[]> {
    const existingConnections = await this.prisma.connection.findMany({
      where: {
        OR: [{ requesterId: userId }, { recipientId: userId }],
        status: { in: [ConnectionStatus.ACCEPTED, ConnectionStatus.BLOCKED] },
      },
      select: { requesterId: true, recipientId: true },
    });

    const excludeIds = new Set<string>([userId]);
    for (const c of existingConnections) {
      excludeIds.add(c.requesterId === userId ? c.recipientId : c.requesterId);
    }

    const users = await this.prisma.user.findMany({
      where: {
        id: { notIn: Array.from(excludeIds) },
        OR: [
          { email: { contains: query, mode: 'insensitive' } },
          { profile: { fullName: { contains: query, mode: 'insensitive' } } },
          { phone: { contains: query } },
        ],
      },
      select: USER_SELECT,
      take: limit,
    });

    return users.map((u) => ({
      id: u.id,
      name: u.profile?.fullName ?? null,
      email: u.email,
      avatarUrl: u.profile?.avatarUrl ?? null,
    }));
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Social Links
  // ─────────────────────────────────────────────────────────────────────────────

  /** Connect or update a social profile (upserts by userId + platform) */
  async connectSocialLink(
    userId: string,
    platform: SocialPlatform,
    platformUserId: string,
    username?: string,
    profileUrl?: string,
  ): Promise<SocialLinkView> {
    const link = await this.prisma.socialLink.upsert({
      where: { userId_platform: { userId, platform } },
      create: {
        userId,
        platform,
        platformUserId,
        username: username || null,
        profileUrl: profileUrl || null,
      },
      update: {
        platformUserId,
        username: username || null,
        profileUrl: profileUrl || null,
      },
    });

    return this.toSocialView(link);
  }

  /** Disconnect a social profile */
  async disconnectSocialLink(userId: string, linkId: string): Promise<void> {
    const link = await this.prisma.socialLink.findFirst({
      where: { id: linkId, userId },
    });

    if (!link) {
      throw new NotFoundException('Social link not found');
    }

    await this.prisma.socialLink.delete({ where: { id: linkId } });
  }

  /** List user's social links */
  async listSocialLinks(userId: string): Promise<SocialLinkView[]> {
    const links = await this.prisma.socialLink.findMany({
      where: { userId },
      orderBy: { platform: 'asc' },
    });

    return links.map((l) => this.toSocialView(l));
  }

  /** Get public social links for a user */
  async getPublicSocialLinks(userId: string): Promise<SocialLinkView[]> {
    const links = await this.prisma.socialLink.findMany({
      where: { userId, isPublic: true },
      orderBy: { platform: 'asc' },
    });

    return links.map((l) => this.toSocialView(l));
  }

  /** Update social link visibility */
  async updateSocialLinkVisibility(
    userId: string,
    linkId: string,
    isPublic: boolean,
  ): Promise<SocialLinkView> {
    const link = await this.prisma.socialLink.findFirst({
      where: { id: linkId, userId },
    });

    if (!link) {
      throw new NotFoundException('Social link not found');
    }

    const updated = await this.prisma.socialLink.update({
      where: { id: linkId },
      data: { isPublic },
    });

    return this.toSocialView(updated);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────────────────────

  private toView(
    conn: { id: string; status: ConnectionStatus; message: string | null; createdAt: Date; updatedAt: Date },
    user: UserWithProfile,
  ): ConnectionView {
    return {
      id: conn.id,
      status: conn.status,
      message: conn.message,
      createdAt: conn.createdAt,
      updatedAt: conn.updatedAt,
      user: {
        id: user.id,
        name: user.profile?.fullName ?? null,
        email: user.email,
        avatarUrl: user.profile?.avatarUrl ?? null,
      },
    };
  }

  private toSocialView(link: Prisma.SocialLinkGetPayload<object>): SocialLinkView {
    return {
      id: link.id,
      platform: link.platform,
      platformUserId: link.platformUserId,
      username: link.username,
      profileUrl: link.profileUrl,
      isPublic: link.isPublic,
      createdAt: link.createdAt,
    };
  }
}
