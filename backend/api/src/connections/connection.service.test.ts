import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConnectionService } from './connection.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConnectionStatus, SocialPlatform } from '@prisma/client';

const mockPrisma = {
  connection: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  socialLink: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
    update: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
} as unknown as PrismaService;

describe('ConnectionService', () => {
  let service: ConnectionService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ConnectionService(mockPrisma);
  });

  describe('sendRequest', () => {
    it('should create a pending connection request', async () => {
      const mockUser = {
        id: 'user-2',
        profile: { fullName: 'Jane Doe', avatarUrl: 'http://avatar.com/jane.jpg' },
        email: 'jane@example.com',
      };
      const mockConn = {
        id: 'conn-1',
        requesterId: 'user-1',
        recipientId: 'user-2',
        status: ConnectionStatus.PENDING,
        message: 'Hello!',
        createdAt: new Date(),
        updatedAt: new Date(),
        recipient: mockUser,
      };

      mockPrisma.user.findUnique = vi.fn().mockResolvedValue(mockUser);
      mockPrisma.connection.findFirst = vi.fn().mockResolvedValue(null);
      mockPrisma.connection.create = vi.fn().mockResolvedValue(mockConn);

      const result = await service.sendRequest('user-1', 'user-2', 'Hello!');

      expect(result.status).toBe(ConnectionStatus.PENDING);
      expect(mockPrisma.connection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            requesterId: 'user-1',
            recipientId: 'user-2',
            status: ConnectionStatus.PENDING,
            message: 'Hello!',
          }),
        }),
      );
    });

    it('should throw if trying to connect with self', async () => {
      await expect(service.sendRequest('user-1', 'user-1')).rejects.toThrow('Cannot connect with yourself');
    });

    it('should throw if recipient not found', async () => {
      mockPrisma.user.findUnique = vi.fn().mockResolvedValue(null);
      await expect(service.sendRequest('user-1', 'user-2')).rejects.toThrow('User not found');
    });

    it('should throw if connection already exists', async () => {
      mockPrisma.user.findUnique = vi.fn().mockResolvedValue({ id: 'user-2' });
      mockPrisma.connection.findFirst = vi.fn().mockResolvedValue({
        id: 'conn-1',
        requesterId: 'user-1',
        recipientId: 'user-2',
        status: ConnectionStatus.PENDING,
      });

      await expect(service.sendRequest('user-1', 'user-2')).rejects.toThrow('Connection request already sent');
    });
  });

  describe('acceptRequest', () => {
    it('should accept a pending request', async () => {
      const mockConn = {
        id: 'conn-1',
        requesterId: 'user-1',
        recipientId: 'user-2',
        status: ConnectionStatus.PENDING,
        message: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        requester: { id: 'user-1', name: 'John', email: 'john@example.com', avatarUrl: null },
      };

      mockPrisma.connection.findUnique = vi.fn().mockResolvedValue(mockConn);
      mockPrisma.connection.update = vi.fn().mockResolvedValue({ ...mockConn, status: ConnectionStatus.ACCEPTED });

      const result = await service.acceptRequest('user-2', 'conn-1');

      expect(result.status).toBe(ConnectionStatus.ACCEPTED);
    });

    it('should throw if not the recipient', async () => {
      const mockConn = {
        id: 'conn-1',
        requesterId: 'user-1',
        recipientId: 'user-2',
        status: ConnectionStatus.PENDING,
      };

      mockPrisma.connection.findUnique = vi.fn().mockResolvedValue(mockConn);

      await expect(service.acceptRequest('user-3', 'conn-1')).rejects.toThrow('Only the recipient can accept');
    });
  });

  describe('declineRequest', () => {
    it('should decline a pending request', async () => {
      const mockConn = {
        id: 'conn-1',
        requesterId: 'user-1',
        recipientId: 'user-2',
        status: ConnectionStatus.PENDING,
        message: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        requester: { id: 'user-1', name: 'John', email: 'john@example.com', avatarUrl: null },
      };

      mockPrisma.connection.findUnique = vi.fn().mockResolvedValue(mockConn);
      mockPrisma.connection.update = vi.fn().mockResolvedValue({ ...mockConn, status: ConnectionStatus.DECLINED });

      const result = await service.declineRequest('user-2', 'conn-1');

      expect(result.status).toBe(ConnectionStatus.DECLINED);
    });
  });

  describe('blockUser', () => {
    it('should block a user', async () => {
      const mockUser = { id: 'user-2', name: 'Jane', email: 'jane@example.com', avatarUrl: null };
      const mockConn = {
        id: 'conn-1',
        requesterId: 'user-1',
        recipientId: 'user-2',
        status: ConnectionStatus.BLOCKED,
        message: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        recipient: mockUser,
      };

      mockPrisma.user.findUnique = vi.fn().mockResolvedValue(mockUser);
      mockPrisma.connection.findFirst = vi.fn().mockResolvedValue(null);
      mockPrisma.connection.create = vi.fn().mockResolvedValue(mockConn);

      const result = await service.blockUser('user-1', 'user-2');

      expect(result.status).toBe(ConnectionStatus.BLOCKED);
    });

    it('should throw if trying to block self', async () => {
      await expect(service.blockUser('user-1', 'user-1')).rejects.toThrow('Cannot block yourself');
    });
  });

  describe('listConnections', () => {
    it('should list accepted connections', async () => {
      const mockConns = [
        {
          id: 'conn-1',
          requesterId: 'user-1',
          recipientId: 'user-2',
          status: ConnectionStatus.ACCEPTED,
          message: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          requester: { id: 'user-1', name: 'John', email: 'john@example.com', avatarUrl: null },
          recipient: { id: 'user-2', name: 'Jane', email: 'jane@example.com', avatarUrl: null },
        },
      ];

      mockPrisma.connection.findMany = vi.fn().mockResolvedValue(mockConns);

      const result = await service.listConnections('user-1');

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe(ConnectionStatus.ACCEPTED);
    });
  });

  describe('listPendingRequests', () => {
    it('should list pending requests received', async () => {
      const mockReqs = [
        {
          id: 'conn-1',
          requesterId: 'user-1',
          recipientId: 'user-2',
          status: ConnectionStatus.PENDING,
          message: 'Hi!',
          createdAt: new Date(),
          updatedAt: new Date(),
          requester: { id: 'user-1', name: 'John', email: 'john@example.com', avatarUrl: null },
        },
      ];

      mockPrisma.connection.findMany = vi.fn().mockResolvedValue(mockReqs);

      const result = await service.listPendingRequests('user-2');

      expect(result).toHaveLength(1);
      expect(result[0].message).toBe('Hi!');
    });
  });

  describe('searchUsers', () => {
    it('should search users excluding connected/blocked', async () => {
      mockPrisma.connection.findMany = vi.fn().mockResolvedValue([
        { requesterId: 'user-1', recipientId: 'user-3' },
      ]);
      mockPrisma.user.findMany = vi.fn().mockResolvedValue([
        { id: 'user-4', name: 'Bob', email: 'bob@example.com', avatarUrl: null },
      ]);

      const result = await service.searchUsers('user-1', 'bob');

      expect(result).toHaveLength(1);
      expect(result[0].email).toBe('bob@example.com');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Social Links
  // ─────────────────────────────────────────────────────────────────────────────

  describe('connectSocialLink', () => {
    it('should upsert a social profile', async () => {
      const mockLink = {
        id: 'link-1',
        userId: 'user-1',
        platform: SocialPlatform.LINKEDIN,
        platformUserId: 'linkedin-123',
        username: 'johndoe',
        profileUrl: 'https://linkedin.com/in/johndoe',
        isPublic: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.socialLink.upsert = vi.fn().mockResolvedValue(mockLink);

      const result = await service.connectSocialLink(
        'user-1',
        SocialPlatform.LINKEDIN,
        'linkedin-123',
        'johndoe',
        'https://linkedin.com/in/johndoe',
      );

      expect(result.platform).toBe(SocialPlatform.LINKEDIN);
      expect(result.username).toBe('johndoe');
      expect(mockPrisma.socialLink.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId_platform: { userId: 'user-1', platform: SocialPlatform.LINKEDIN } },
          create: expect.objectContaining({ platformUserId: 'linkedin-123' }),
          update: expect.objectContaining({ platformUserId: 'linkedin-123' }),
        }),
      );
    });

    it('should update an existing social profile via upsert', async () => {
      const mockLink = {
        id: 'link-1',
        userId: 'user-1',
        platform: SocialPlatform.LINKEDIN,
        platformUserId: 'linkedin-456',
        username: 'johndoe-updated',
        profileUrl: null,
        isPublic: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.socialLink.upsert = vi.fn().mockResolvedValue(mockLink);

      const result = await service.connectSocialLink(
        'user-1',
        SocialPlatform.LINKEDIN,
        'linkedin-456',
        'johndoe-updated',
      );

      expect(result.platformUserId).toBe('linkedin-456');
    });
  });

  describe('disconnectSocialLink', () => {
    it('should disconnect a social link', async () => {
      mockPrisma.socialLink.findFirst = vi.fn().mockResolvedValue({ id: 'link-1' });
      mockPrisma.socialLink.delete = vi.fn().mockResolvedValue({});

      await service.disconnectSocialLink('user-1', 'link-1');

      expect(mockPrisma.socialLink.delete).toHaveBeenCalledWith({ where: { id: 'link-1' } });
    });
  });

  describe('listSocialLinks', () => {
    it('should list all social links for user', async () => {
      const mockLinks = [
        {
          id: 'link-1',
          userId: 'user-1',
          platform: SocialPlatform.LINKEDIN,
          platformUserId: 'linkedin-123',
          username: 'johndoe',
          profileUrl: null,
          isPublic: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.socialLink.findMany = vi.fn().mockResolvedValue(mockLinks);

      const result = await service.listSocialLinks('user-1');

      expect(result).toHaveLength(1);
      expect(result[0].platform).toBe(SocialPlatform.LINKEDIN);
    });
  });
});
