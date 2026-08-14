import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface SpendingBreakdownItem {
  expenseId: string;
  name: string;
  icon: string;
  totalSpentKobo: string;
  pct: number;
}

export interface WeeklyBar {
  weekStart: string;
  weekEnd: string;
  totalSpentKobo: string;
}

export interface PeriodSummary {
  totalInKobo: string;
  totalOutKobo: string;
  topCategory: {
    expenseId: string;
    name: string;
    totalSpentKobo: string;
  } | null;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Group transactions by expense category for a period */
  async getSpendingBreakdown(
    userId: string,
    periodDays: number,
  ): Promise<SpendingBreakdownItem[]> {
    const since = new Date();
    since.setDate(since.getDate() - periodDays);

    // Get all SPEND and BILL_PAYMENT transactions with their expenses
    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        type: { in: ['SPEND', 'BILL_PAYMENT'] },
        status: 'SUCCESS',
        createdAt: { gte: since },
      },
      include: { expense: { select: { id: true, name: true, icon: true } } },
    });

    // Group by expense
    const byExpense = new Map<
      string,
      { name: string; icon: string; total: bigint }
    >();

    for (const tx of transactions) {
      if (!tx.expense) continue;
      const expId = tx.expense.id;
      const existing = byExpense.get(expId);
      if (existing) {
        existing.total += tx.amountKobo;
      } else {
        byExpense.set(expId, {
          name: tx.expense.name,
          icon: tx.expense.icon,
          total: tx.amountKobo,
        });
      }
    }

    // Calculate total for percentages
    const grandTotal = Array.from(byExpense.values()).reduce(
      (sum, e) => sum + e.total,
      BigInt(0),
    );

    // Convert to array with percentages
    const result: SpendingBreakdownItem[] = [];
    for (const [expenseId, data] of byExpense) {
      const pct =
        grandTotal > BigInt(0)
          ? Math.round((Number(data.total) / Number(grandTotal)) * 100)
          : 0;
      result.push({
        expenseId,
        name: data.name,
        icon: data.icon,
        totalSpentKobo: data.total.toString(),
        pct,
      });
    }

    // Sort by amount descending
    return result.sort(
      (a, b) => Number(BigInt(b.totalSpentKobo)) - Number(BigInt(a.totalSpentKobo)),
    );
  }

  /** Get weekly spending bars for the last N weeks */
  async getWeeklyBars(userId: string, weeks = 8): Promise<WeeklyBar[]> {
    const now = new Date();
    const result: WeeklyBar[] = [];

    for (let i = weeks - 1; i >= 0; i--) {
      const weekEnd = new Date(now);
      weekEnd.setDate(weekEnd.getDate() - i * 7);
      weekEnd.setHours(23, 59, 59, 999);

      const weekStart = new Date(weekEnd);
      weekStart.setDate(weekStart.getDate() - 6);
      weekStart.setHours(0, 0, 0, 0);

      const agg = await this.prisma.transaction.aggregate({
        where: {
          userId,
          type: { in: ['SPEND', 'BILL_PAYMENT'] },
          status: 'SUCCESS',
          createdAt: { gte: weekStart, lte: weekEnd },
        },
        _sum: { amountKobo: true },
      });

      result.push({
        weekStart: weekStart.toISOString().split('T')[0],
        weekEnd: weekEnd.toISOString().split('T')[0],
        totalSpentKobo: (agg._sum.amountKobo ?? BigInt(0)).toString(),
      });
    }

    return result;
  }

  /** Get summary for a period: total in, total out, top category */
  async getPeriodSummary(
    userId: string,
    periodDays: number,
  ): Promise<PeriodSummary> {
    const since = new Date();
    since.setDate(since.getDate() - periodDays);

    // Total in (FUNDING)
    const inAgg = await this.prisma.transaction.aggregate({
      where: {
        userId,
        type: 'FUNDING',
        status: 'SUCCESS',
        createdAt: { gte: since },
      },
      _sum: { amountKobo: true },
    });

    // Total out (SPEND + BILL_PAYMENT)
    const outAgg = await this.prisma.transaction.aggregate({
      where: {
        userId,
        type: { in: ['SPEND', 'BILL_PAYMENT'] },
        status: 'SUCCESS',
        createdAt: { gte: since },
      },
      _sum: { amountKobo: true },
    });

    // Get breakdown to find top category
    const breakdown = await this.getSpendingBreakdown(userId, periodDays);
    const topCategory = breakdown[0] ?? null;

    return {
      totalInKobo: (inAgg._sum.amountKobo ?? BigInt(0)).toString(),
      totalOutKobo: (outAgg._sum.amountKobo ?? BigInt(0)).toString(),
      topCategory: topCategory
        ? {
            expenseId: topCategory.expenseId,
            name: topCategory.name,
            totalSpentKobo: topCategory.totalSpentKobo,
          }
        : null,
    };
  }
}
