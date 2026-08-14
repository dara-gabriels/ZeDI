import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import type { Expense } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { computeExpenseHealth, type HealthResult } from './expense-health';

type SerializedHealth = Omit<HealthResult, 'suggestedDailySpendKobo'> & {
  suggestedDailySpendKobo: string | null;
};

export interface ExpenseView extends Omit<Expense, 'balanceKobo' | 'spentThisCycleKobo' | 'spentTodayKobo' | 'dailyLimitKobo' | 'totalLimitKobo'> {
  balanceKobo: string;
  spentThisCycleKobo: string;
  spentTodayKobo: string;
  dailyLimitKobo: string | null;
  totalLimitKobo: string | null;
  health: SerializedHealth;
}

const SYSTEM_EXPENSES: ReadonlyArray<{
  name: string;
  icon: string;
  isDeletable: false;
}> = [
  { name: 'Tree', icon: 'users', isDeletable: false },
  { name: 'Bills & Utilities', icon: 'receipt', isDeletable: false },
];

@Injectable()
export class ExpenseService {
  private readonly logger = new Logger(ExpenseService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Seed system expenses (Tree, Bills & Utilities) for a new user.
   * Called once from AuthService.completeSignup.
   * Idempotent — skips if they already exist.
   */
  async seedSystemExpenses(userId: string, walletId: string): Promise<void> {
    const now = new Date();
    for (const template of SYSTEM_EXPENSES) {
      await this.prisma.expense.upsert({
        where: {
          // We don't have a composite unique, so find by userId + name
          // Use a raw findFirst + create pattern
          id: `system-${template.name.toLowerCase().replace(/ /g, '-')}-${userId}`,
        },
        update: {}, // already exists, leave it
        create: {
          id: `system-${template.name.toLowerCase().replace(/ /g, '-')}-${userId}`,
          walletId,
          userId,
          name: template.name,
          icon: template.icon,
          isSystem: true,
          isDeletable: false,
          status: 'ACTIVE',
          allocPeriodDays: 30,
          cycleStartDate: now,
          balanceKobo: BigInt(0),
          spentThisCycleKobo: BigInt(0),
        },
      });

      // Create ledger account for system expense
      await this.prisma.ledgerAccount.upsert({
        where: {
          type_referenceId: {
            type: 'expense',
            referenceId: `system-${template.name.toLowerCase().replace(/ /g, '-')}-${userId}`,
          },
        },
        update: {},
        create: {
          userId,
          type: 'expense',
          referenceId: `system-${template.name.toLowerCase().replace(/ /g, '-')}-${userId}`,
        },
      });
    }
  }

  async list(userId: string): Promise<ExpenseView[]> {
    const expenses = await this.prisma.expense.findMany({
      where: { userId },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    });
    return expenses.map((e) => this.toView(e));
  }

  async getById(userId: string, expenseId: string): Promise<ExpenseView> {
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, userId },
    });
    if (!expense) throw new NotFoundException('Expense not found.');
    return this.toView(expense);
  }

  async create(
    userId: string,
    walletId: string,
    data: {
      name: string;
      icon: string;
      allocPeriodDays?: number;
      dailyLimitKobo?: bigint;
      totalLimitKobo?: bigint;
    },
  ): Promise<ExpenseView> {
    const expense = await this.prisma.expense.create({
      data: {
        walletId,
        userId,
        name: data.name,
        icon: data.icon,
        isSystem: false,
        isDeletable: true,
        status: 'ACTIVE',
        allocPeriodDays: data.allocPeriodDays ?? 30,
        cycleStartDate: new Date(),
        balanceKobo: BigInt(0),
        spentThisCycleKobo: BigInt(0),
        dailyLimitKobo: data.dailyLimitKobo ?? null,
        totalLimitKobo: data.totalLimitKobo ?? null,
      },
    });

    // Create ledger account for this expense
    await this.prisma.ledgerAccount.create({
      data: {
        userId,
        type: 'expense',
        referenceId: expense.id,
      },
    });

    return this.toView(expense);
  }

  async update(
    userId: string,
    expenseId: string,
    data: Partial<{
      name: string;
      icon: string;
      status: 'ACTIVE' | 'PAUSED';
      allocPeriodDays: number;
      dailyLimitKobo: bigint | null;
      totalLimitKobo: bigint | null;
    }>,
  ): Promise<ExpenseView> {
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, userId },
    });
    if (!expense) throw new NotFoundException('Expense not found.');

    const updated = await this.prisma.expense.update({
      where: { id: expenseId },
      data,
    });
    return this.toView(updated);
  }

  async delete(userId: string, expenseId: string): Promise<void> {
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, userId },
    });
    if (!expense) throw new NotFoundException('Expense not found.');
    if (!expense.isDeletable) {
      throw new ForbiddenException('This is a system expense and cannot be deleted.');
    }
    if (expense.balanceKobo > BigInt(0)) {
      throw new BadRequestException(
        'Cannot delete an expense with remaining balance. Deallocate funds first.',
      );
    }
    await this.prisma.expense.delete({ where: { id: expenseId } });
  }

  private toView(expense: Expense): ExpenseView {
    const health = computeExpenseHealth({
      balanceKobo: expense.balanceKobo,
      spentThisCycleKobo: expense.spentThisCycleKobo,
      cycleStartDate: expense.cycleStartDate,
      allocPeriodDays: expense.allocPeriodDays,
    });

    return {
      ...expense,
      balanceKobo: expense.balanceKobo.toString(),
      spentThisCycleKobo: expense.spentThisCycleKobo.toString(),
      spentTodayKobo: expense.spentTodayKobo.toString(),
      dailyLimitKobo: expense.dailyLimitKobo?.toString() ?? null,
      totalLimitKobo: expense.totalLimitKobo?.toString() ?? null,
      health: {
        ...health,
        suggestedDailySpendKobo: health.suggestedDailySpendKobo?.toString() ?? null,
      },
    };
  }
}
