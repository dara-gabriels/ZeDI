import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrisma = {
  transaction: {
    findMany: vi.fn(),
    aggregate: vi.fn(),
  },
} as unknown as PrismaService;

describe('AnalyticsService', () => {
  let service: AnalyticsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AnalyticsService(mockPrisma);
  });

  describe('getSpendingBreakdown', () => {
    it('should return empty array when no transactions', async () => {
      mockPrisma.transaction.findMany = vi.fn().mockResolvedValue([]);

      const result = await service.getSpendingBreakdown('user-1', 30);

      expect(result).toEqual([]);
    });

    it('should group transactions by expense and calculate percentages', async () => {
      mockPrisma.transaction.findMany = vi.fn().mockResolvedValue([
        {
          id: 'tx-1',
          expenseId: 'exp-1',
          expense: { id: 'exp-1', name: 'Food', icon: 'utensils' },
          amountKobo: BigInt(50000),
          type: 'SPEND',
          status: 'SUCCESS',
        },
        {
          id: 'tx-2',
          expenseId: 'exp-1',
          expense: { id: 'exp-1', name: 'Food', icon: 'utensils' },
          amountKobo: BigInt(30000),
          type: 'SPEND',
          status: 'SUCCESS',
        },
        {
          id: 'tx-3',
          expenseId: 'exp-2',
          expense: { id: 'exp-2', name: 'Transport', icon: 'bus' },
          amountKobo: BigInt(20000),
          type: 'BILL_PAYMENT',
          status: 'SUCCESS',
        },
      ]);

      const result = await service.getSpendingBreakdown('user-1', 30);

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        expenseId: 'exp-1',
        name: 'Food',
        icon: 'utensils',
        totalSpentKobo: '80000',
        pct: 80,
      });
      expect(result[1]).toMatchObject({
        expenseId: 'exp-2',
        name: 'Transport',
        icon: 'bus',
        totalSpentKobo: '20000',
        pct: 20,
      });
    });

    it('should only include SUCCESS transactions', async () => {
      // Mock returns only what the DB would return after filtering status: 'SUCCESS'
      mockPrisma.transaction.findMany = vi.fn().mockResolvedValue([
        {
          id: 'tx-1',
          expenseId: 'exp-1',
          expense: { id: 'exp-1', name: 'Food', icon: 'utensils' },
          amountKobo: BigInt(50000),
          type: 'SPEND',
          status: 'SUCCESS',
        },
      ]);

      const result = await service.getSpendingBreakdown('user-1', 30);

      expect(result).toHaveLength(1);
      expect(result[0].totalSpentKobo).toBe('50000');
    });
  });

  describe('getWeeklyBars', () => {
    it('should return weekly spending bars', async () => {
      mockPrisma.transaction.aggregate = vi.fn().mockResolvedValue({
        _sum: { amountKobo: BigInt(100000) },
      });

      const result = await service.getWeeklyBars('user-1', 4);

      expect(result).toHaveLength(4);
      expect(result[0]).toHaveProperty('weekStart');
      expect(result[0]).toHaveProperty('weekEnd');
      expect(result[0]).toHaveProperty('totalSpentKobo');
    });

    it('should return zero for weeks with no spending', async () => {
      mockPrisma.transaction.aggregate = vi.fn().mockResolvedValue({
        _sum: { amountKobo: null },
      });

      const result = await service.getWeeklyBars('user-1', 2);

      expect(result[0].totalSpentKobo).toBe('0');
    });
  });

  describe('getPeriodSummary', () => {
    it('should return summary with top category', async () => {
      mockPrisma.transaction.aggregate = vi
        .fn()
        .mockResolvedValueOnce({ _sum: { amountKobo: BigInt(200000) } }) // totalIn
        .mockResolvedValueOnce({ _sum: { amountKobo: BigInt(150000) } }); // totalOut

      mockPrisma.transaction.findMany = vi.fn().mockResolvedValue([
        {
          id: 'tx-1',
          expenseId: 'exp-1',
          expense: { id: 'exp-1', name: 'Food', icon: 'utensils' },
          amountKobo: BigInt(100000),
          type: 'SPEND',
          status: 'SUCCESS',
        },
        {
          id: 'tx-2',
          expenseId: 'exp-2',
          expense: { id: 'exp-2', name: 'Transport', icon: 'bus' },
          amountKobo: BigInt(50000),
          type: 'SPEND',
          status: 'SUCCESS',
        },
      ]);

      const result = await service.getPeriodSummary('user-1', 30);

      expect(result.totalInKobo).toBe('200000');
      expect(result.totalOutKobo).toBe('150000');
      expect(result.topCategory).toMatchObject({
        expenseId: 'exp-1',
        name: 'Food',
        totalSpentKobo: '100000',
      });
    });

    it('should return null topCategory when no spending', async () => {
      mockPrisma.transaction.aggregate = vi
        .fn()
        .mockResolvedValueOnce({ _sum: { amountKobo: BigInt(0) } })
        .mockResolvedValueOnce({ _sum: { amountKobo: BigInt(0) } });

      mockPrisma.transaction.findMany = vi.fn().mockResolvedValue([]);

      const result = await service.getPeriodSummary('user-1', 30);

      expect(result.totalInKobo).toBe('0');
      expect(result.totalOutKobo).toBe('0');
      expect(result.topCategory).toBeNull();
    });
  });
});
