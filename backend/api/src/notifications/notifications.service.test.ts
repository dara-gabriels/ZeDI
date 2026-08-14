import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrisma = {
  notification: {
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
} as unknown as PrismaService;

describe('NotificationsService', () => {
  let service: NotificationsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new NotificationsService(mockPrisma);
  });

  describe('create', () => {
    it('should create a notification', async () => {
      const mockNotif = {
        id: 'notif-1',
        userId: 'user-1',
        title: 'Test',
        body: 'Test body',
        type: 'DEPOSIT' as const,
        refId: 'ref-1',
        read: false,
        createdAt: new Date(),
      };
      mockPrisma.notification.create = vi.fn().mockResolvedValue(mockNotif);

      const result = await service.create(
        'user-1',
        'Test',
        'Test body',
        'DEPOSIT' as never,
        'ref-1'
      );

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          title: 'Test',
          body: 'Test body',
          type: 'DEPOSIT',
          refId: 'ref-1',
        },
      });
      expect(result.id).toBe('notif-1');
      expect(result.title).toBe('Test');
    });
  });

  describe('list', () => {
    it('should return notifications sorted by date', async () => {
      const mockNotifs = [
        {
          id: 'notif-1',
          userId: 'user-1',
          title: 'First',
          body: 'Body',
          type: 'DEPOSIT' as const,
          refId: null,
          read: false,
          createdAt: new Date('2024-01-02'),
        },
        {
          id: 'notif-2',
          userId: 'user-1',
          title: 'Second',
          body: 'Body',
          type: 'BILL_DUE' as const,
          refId: null,
          read: true,
          createdAt: new Date('2024-01-01'),
        },
      ];
      mockPrisma.notification.findMany = vi.fn().mockResolvedValue(mockNotifs);

      const result = await service.list('user-1');

      expect(result).toHaveLength(2);
      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
    });
  });

  describe('getUnreadCount', () => {
    it('should return count of unread notifications', async () => {
      mockPrisma.notification.count = vi.fn().mockResolvedValue(5);

      const result = await service.getUnreadCount('user-1');

      expect(result).toBe(5);
      expect(mockPrisma.notification.count).toHaveBeenCalledWith({
        where: { userId: 'user-1', read: false },
      });
    });
  });

  describe('markAsRead', () => {
    it('should mark a notification as read', async () => {
      const mockNotif = {
        id: 'notif-1',
        userId: 'user-1',
        title: 'Test',
        body: 'Body',
        type: 'DEPOSIT' as const,
        refId: null,
        read: true,
        createdAt: new Date(),
      };
      mockPrisma.notification.update = vi.fn().mockResolvedValue(mockNotif);

      const result = await service.markAsRead('user-1', 'notif-1');

      expect(mockPrisma.notification.update).toHaveBeenCalledWith({
        where: { id: 'notif-1', userId: 'user-1' },
        data: { read: true },
      });
      expect(result.read).toBe(true);
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all notifications as read', async () => {
      mockPrisma.notification.updateMany = vi.fn().mockResolvedValue({ count: 3 });

      const result = await service.markAllAsRead('user-1');

      expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', read: false },
        data: { read: true },
      });
      expect(result.count).toBe(3);
    });
  });

  describe('convenience methods', () => {
    it('should create deposit notification', async () => {
      mockPrisma.notification.create = vi.fn().mockResolvedValue({ id: 'n1', title: '', body: '', type: 'DEPOSIT', refId: null, read: false, createdAt: new Date() });

      await service.notifyDeposit('user-1', BigInt(50000), 'tx-1');

      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            title: 'Wallet Funded',
            type: 'DEPOSIT',
            refId: 'tx-1',
          }),
        })
      );
    });

    it('should create red zone notification', async () => {
      mockPrisma.notification.create = vi.fn().mockResolvedValue({ id: 'n1', title: '', body: '', type: 'DEPOSIT', refId: null, read: false, createdAt: new Date() });

      await service.notifyRedZone('user-1', 'Food Budget', 'exp-1');

      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            title: 'Budget Alert',
            type: 'RED_ZONE',
            refId: 'exp-1',
          }),
        })
      );
    });

    it('should create savings maturity notification', async () => {
      mockPrisma.notification.create = vi.fn().mockResolvedValue({ id: 'n1', title: '', body: '', type: 'DEPOSIT', refId: null, read: false, createdAt: new Date() });

      await service.notifySavingsMaturity('user-1', 'Vacation Fund', BigInt(100000), 'plan-1');

      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            title: 'Savings Plan Matured',
            type: 'SAVINGS_MATURITY',
            refId: 'plan-1',
          }),
        })
      );
    });

    it('should create agent suggestion notification', async () => {
      mockPrisma.notification.create = vi.fn().mockResolvedValue({ id: 'n1', title: '', body: '', type: 'DEPOSIT', refId: null, read: false, createdAt: new Date() });

      await service.notifyAgentSuggestion('user-1', 'Consider saving 10% of income', 'sugg-1');

      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            title: 'New Suggestion',
            body: 'Consider saving 10% of income',
            type: 'AGENT_SUGGESTION',
            refId: 'sugg-1',
          }),
        })
      );
    });

    it('should create bill due notification', async () => {
      mockPrisma.notification.create = vi.fn().mockResolvedValue({ id: 'n1', title: '', body: '', type: 'DEPOSIT', refId: null, read: false, createdAt: new Date() });

      await service.notifyBillDue('user-1', 'Electricity Bill', 3, 'bill-1');

      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            title: 'Bill Due Soon',
            type: 'BILL_DUE',
            refId: 'bill-1',
          }),
        })
      );
    });
  });
});
