import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LLMService, WeeklyStatementData } from './llm.service';
import type {
  AgentSuggestionType,
  AgentSuggestionPriority,
  AgentSuggestionStatus,
} from '@prisma/client';

const SUGGESTION_TYPE = {
  REALLOCATE_EXPENSE: 'REALLOCATE_EXPENSE' as AgentSuggestionType,
  ALLOCATE_UNALLOCATED: 'ALLOCATE_UNALLOCATED' as AgentSuggestionType,
  BILL_REMINDER: 'BILL_REMINDER' as AgentSuggestionType,
  LINK_SAVINGS_EXPENSE: 'LINK_SAVINGS_EXPENSE' as AgentSuggestionType,
};

const PRIORITY = {
  HIGH: 'HIGH' as AgentSuggestionPriority,
  MEDIUM: 'MEDIUM' as AgentSuggestionPriority,
  LOW: 'LOW' as AgentSuggestionPriority,
};

const STATUS = {
  PENDING: 'PENDING' as AgentSuggestionStatus,
  APPROVED: 'APPROVED' as AgentSuggestionStatus,
  REJECTED: 'REJECTED' as AgentSuggestionStatus,
  EXECUTED: 'EXECUTED' as AgentSuggestionStatus,
  REVERSED: 'REVERSED' as AgentSuggestionStatus,
};

// Metadata shapes stored in AgentSuggestion.metadata JSON
type ReallocateMeta = {
  type: 'REALLOCATE_EXPENSE';
  sourceExpenseId: string;
  sourceName: string;
  targetExpenseId: string;
  targetName: string;
  amountKobo: string;
};
type AllocateUnallocatedMeta = {
  type: 'ALLOCATE_UNALLOCATED';
  expenseId: string;
  expenseName: string;
  amountKobo: string;
};
type BillReminderMeta = {
  type: 'BILL_REMINDER';
  recurringBillId: string;
  billName: string;
  amountKobo: string;
  dueDate: string;
};
type LinkSavingsExpenseMeta = {
  type: 'LINK_SAVINGS_EXPENSE';
  savingsPlanId: string;
  savingsPlanName: string;
  suggestedExpenseId: string;
  suggestedExpenseName: string;
  maturityDate: string;
  amountKobo: string;
};
type SuggestionMeta = ReallocateMeta | AllocateUnallocatedMeta | BillReminderMeta | LinkSavingsExpenseMeta;

export interface AgentSettingsDto {
  enabled: boolean;
  autoAllocate: boolean;
  autoFundBills: boolean;
  autoPayServices: boolean;
}

export interface AgentSuggestionDto {
  id: string;
  type: string;
  title: string;
  reason: string;
  impact: string;
  reversible: boolean;
  priority: string;
  status: string;
  metadata: SuggestionMeta | null;
  createdAt: string;
  executedAt: string | null;
  reversibilityDeadline: string | null;
}

export interface AgentActionDto {
  id: string;
  type: string;
  description: string;
  amountKobo: string | null;
  reversible: boolean;
  reversibilityDeadline: string | null;
  reversedAt: string | null;
  createdAt: string;
}

const REVERSAL_WINDOW_HOURS = 24;

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);

  constructor(
    private prisma: PrismaService,
    private llmService: LLMService,
  ) {}

  // ── Settings ──────────────────────────────────────────────────────────────

  async getSettings(userId: string): Promise<AgentSettingsDto> {
    const settings = await this.prisma.agentSettings.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    return this.settingsToDto(settings);
  }

  async updateSettings(
    userId: string,
    patch: {
      enabled?: boolean;
      autoAllocate?: boolean;
      autoFundBills?: boolean;
      autoPayServices?: boolean;
    },
  ): Promise<AgentSettingsDto> {
    const settings = await this.prisma.agentSettings.upsert({
      where: { userId },
      create: { userId, ...patch },
      update: {
        ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
        ...(patch.autoAllocate !== undefined ? { autoAllocate: patch.autoAllocate } : {}),
        ...(patch.autoFundBills !== undefined ? { autoFundBills: patch.autoFundBills } : {}),
        ...(patch.autoPayServices !== undefined ? { autoPayServices: patch.autoPayServices } : {}),
      },
    });
    return this.settingsToDto(settings);
  }

  // ── Suggestions ───────────────────────────────────────────────────────────

  async listSuggestions(userId: string): Promise<AgentSuggestionDto[]> {
    const suggestions = await this.prisma.agentSuggestion.findMany({
      where: { userId, status: STATUS.PENDING },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    });
    return suggestions.map((s) => this.suggestionToDto(s));
  }

  async generateSuggestions(userId: string): Promise<{ created: number }> {
    const [wallet, expenses, recurringBills, savingsPlans] = await Promise.all([
      this.prisma.wallet.findUnique({ where: { userId } }),
      this.prisma.expense.findMany({
        where: { userId, status: 'ACTIVE' as never },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.recurringBill.findMany({ where: { userId } }),
      this.prisma.savingsPlan.findMany({
        where: { userId, status: 'ACTIVE' as never, linkedExpenseId: null },
      }),
    ]);

    if (!wallet) return { created: 0 };

    let created = 0;

    // Deduplicate: fetch existing PENDING suggestions to avoid repeat
    const existing = await this.prisma.agentSuggestion.findMany({
      where: { userId, status: STATUS.PENDING },
    });
    const existingKeys = new Set(
      existing.map((s) => {
        const m = s.metadata as SuggestionMeta | null;
        if (!m) return s.type;
        if (m.type === 'REALLOCATE_EXPENSE') return `REALLOCATE_${m.targetExpenseId}`;
        if (m.type === 'ALLOCATE_UNALLOCATED') return `ALLOCATE_UNALLOCATED_${m.expenseId}`;
        if (m.type === 'BILL_REMINDER') return `BILL_${m.recurringBillId}`;
        if (m.type === 'LINK_SAVINGS_EXPENSE') return `LINK_SAVINGS_${m.savingsPlanId}`;
        return s.type;
      }),
    );

    // Rule 1: expense health — critical zones need reallocation
    const now = new Date();
    for (const expense of expenses) {
      const totalSpend = expense.spentThisCycleKobo + expense.balanceKobo;
      if (totalSpend === BigInt(0)) continue;
      const pctSpent = Number(expense.spentThisCycleKobo) / Number(totalSpend);
      if (pctSpent < 0.7) continue;

      // Find a healthy donor expense (enough balance, not system)
      const donor = expenses.find((e) => {
        if (e.id === expense.id || e.isSystem) return false;
        const t = e.spentThisCycleKobo + e.balanceKobo;
        if (t === BigInt(0)) return false;
        const p = Number(e.spentThisCycleKobo) / Number(t);
        return p < 0.4 && e.balanceKobo > BigInt(0);
      });
      if (!donor) continue;

      const key = `REALLOCATE_${expense.id}`;
      if (existingKeys.has(key)) continue;

      // Suggest moving 20% of donor's balance
      const suggestKobo = donor.balanceKobo / BigInt(5);
      if (suggestKobo <= BigInt(0)) continue;

      const meta: ReallocateMeta = {
        type: 'REALLOCATE_EXPENSE',
        sourceExpenseId: donor.id,
        sourceName: donor.name,
        targetExpenseId: expense.id,
        targetName: expense.name,
        amountKobo: suggestKobo.toString(),
      };

      await this.prisma.agentSuggestion.create({
        data: {
          userId,
          type: SUGGESTION_TYPE.REALLOCATE_EXPENSE,
          title: `Reallocate funds to ${expense.name}`,
          reason: `${expense.name} is in the critical zone — ${Math.round(pctSpent * 100)}% spent. ${donor.name} has spare balance.`,
          impact: `${donor.name} balance reduces by ₦${(Number(suggestKobo) / 100).toLocaleString()}. ${expense.name} extends through the period.`,
          reversible: true,
          priority: PRIORITY.HIGH,
          metadata: meta as never,
        },
      });
      existingKeys.add(key);
      created++;
    }

    // Rule 2: unallocated wallet balance > ₦100 (10,000 kobo) → suggest allocating
    const THRESHOLD = BigInt(10_000);
    if (wallet.unallocatedKobo > THRESHOLD) {
      // Find the most under-funded active non-system expense
      const target = expenses
        .filter((e) => !e.isSystem)
        .sort((a, b) => Number(a.balanceKobo) - Number(b.balanceKobo))[0];
      if (target) {
        const key = `ALLOCATE_UNALLOCATED_${target.id}`;
        if (!existingKeys.has(key)) {
          const suggestKobo = wallet.unallocatedKobo > BigInt(100_000)
            ? BigInt(50_000)
            : wallet.unallocatedKobo / BigInt(2);
          const meta: AllocateUnallocatedMeta = {
            type: 'ALLOCATE_UNALLOCATED',
            expenseId: target.id,
            expenseName: target.name,
            amountKobo: suggestKobo.toString(),
          };
          await this.prisma.agentSuggestion.create({
            data: {
              userId,
              type: SUGGESTION_TYPE.ALLOCATE_UNALLOCATED,
              title: `Allocate ₦${(Number(suggestKobo) / 100).toLocaleString()} to ${target.name}`,
              reason: `You have ₦${(Number(wallet.unallocatedKobo) / 100).toLocaleString()} sitting unallocated in your wallet.`,
              impact: `${target.name} balance increases. Unallocated wallet balance reduces.`,
              reversible: true,
              priority: PRIORITY.MEDIUM,
              metadata: meta as never,
            },
          });
          existingKeys.add(key);
          created++;
        }
      }
    }

    // Rule 3: bills due within 3 days
    const threeDaysOut = new Date(now.getTime() + 3 * 86_400_000);
    for (const bill of recurringBills) {
      if (!bill.nextDueDate || bill.nextDueDate > threeDaysOut) continue;
      const key = `BILL_${bill.id}`;
      if (existingKeys.has(key)) continue;
      const meta: BillReminderMeta = {
        type: 'BILL_REMINDER',
        recurringBillId: bill.id,
        billName: bill.description,
        amountKobo: bill.amountKobo.toString(),
        dueDate: bill.nextDueDate.toISOString(),
      };
      await this.prisma.agentSuggestion.create({
        data: {
          userId,
          type: SUGGESTION_TYPE.BILL_REMINDER,
          title: `${bill.description} due in ${Math.ceil((bill.nextDueDate.getTime() - now.getTime()) / 86_400_000)} day(s)`,
          reason: `Your ${bill.description} bill of ₦${(Number(bill.amountKobo) / 100).toLocaleString()} is due soon.`,
          impact: `Bills & Utilities will be debited ₦${(Number(bill.amountKobo) / 100).toLocaleString()}.`,
          reversible: false,
          priority: PRIORITY.HIGH,
          metadata: meta as never,
        },
      });
      existingKeys.add(key);
      created++;
    }

    // Rule 4: savings plans maturing soon (within 14 days) with no linked
    // expense and no wallet-payout preference set — suggest linking one now
    // so maturity routes automatically instead of landing wherever the
    // default (auto-created expense) puts it. This is the "agentic"
    // behavior described in the product spec: the app should propose the
    // link before maturity, not just handle whatever's configured on the day.
    const fourteenDaysOut = new Date(now.getTime() + 14 * 86_400_000);
    const nonSystemExpenses = expenses.filter((e) => !e.isSystem);
    for (const plan of savingsPlans) {
      if (!plan.maturityDate || plan.maturityDate > fourteenDaysOut) continue;
      if ((plan as { payoutToWallet?: boolean }).payoutToWallet) continue; // user already made a choice
      const key = `LINK_SAVINGS_${plan.id}`;
      if (existingKeys.has(key)) continue;
      if (nonSystemExpenses.length === 0) continue;

      // Heuristic: prefer an expense whose name overlaps the plan's name
      // (e.g. plan "Rent Reserve" ↔ expense "Rent"), otherwise fall back to
      // the expense with the lowest current balance — the one most likely
      // to benefit from a top-up.
      const planNameLower = plan.name.toLowerCase();
      const nameMatch = nonSystemExpenses.find(
        (e) =>
          planNameLower.includes(e.name.toLowerCase()) ||
          e.name.toLowerCase().includes(planNameLower),
      );
      const target =
        nameMatch ??
        [...nonSystemExpenses].sort((a, b) => Number(a.balanceKobo) - Number(b.balanceKobo))[0];

      const daysToMaturity = Math.max(
        0,
        Math.ceil((plan.maturityDate.getTime() - now.getTime()) / 86_400_000),
      );
      const meta: LinkSavingsExpenseMeta = {
        type: 'LINK_SAVINGS_EXPENSE',
        savingsPlanId: plan.id,
        savingsPlanName: plan.name,
        suggestedExpenseId: target.id,
        suggestedExpenseName: target.name,
        maturityDate: plan.maturityDate.toISOString(),
        amountKobo: plan.balanceKobo.toString(),
      };

      await this.prisma.agentSuggestion.create({
        data: {
          userId,
          type: SUGGESTION_TYPE.LINK_SAVINGS_EXPENSE,
          title: `Link "${plan.name}" to ${target.name} before it matures`,
          reason: `"${plan.name}" matures in ${daysToMaturity} day(s) with no destination set — linking it now means the payout tops up ${target.name} automatically.`,
          impact: `On maturity, ${target.name}'s balance increases by the plan's balance instead of landing in a new auto-created expense.`,
          reversible: true,
          priority: PRIORITY.MEDIUM,
          metadata: meta as never,
        },
      });
      existingKeys.add(key);
      created++;
    }

    this.logger.log(`Generated ${created} suggestions for user ${userId}`);
    return { created };
  }

  async approveSuggestion(userId: string, suggestionId: string): Promise<AgentSuggestionDto> {
    const suggestion = await this.prisma.agentSuggestion.findFirst({
      where: { id: suggestionId, userId },
    });
    if (!suggestion) throw new NotFoundException('Suggestion not found.');
    if (suggestion.status !== STATUS.PENDING) {
      throw new BadRequestException(`Suggestion is already ${suggestion.status.toLowerCase()}.`);
    }

    const meta = suggestion.metadata as SuggestionMeta | null;
    const now = new Date();
    const reversibilityDeadline = suggestion.reversible
      ? new Date(now.getTime() + REVERSAL_WINDOW_HOURS * 3_600_000)
      : null;

    if (meta?.type === 'REALLOCATE_EXPENSE') {
      await this.executeReallocate(userId, suggestion.id, meta, now, reversibilityDeadline);
    } else if (meta?.type === 'ALLOCATE_UNALLOCATED') {
      await this.executeAllocateUnallocated(userId, suggestion.id, meta, now, reversibilityDeadline);
    } else if (meta?.type === 'LINK_SAVINGS_EXPENSE') {
      await this.executeLinkSavingsExpense(userId, suggestion.id, meta, now, reversibilityDeadline);
    } else {
      // BILL_REMINDER — no money movement, just acknowledge
      await this.prisma.$transaction([
        this.prisma.agentSuggestion.update({
          where: { id: suggestionId },
          data: { status: STATUS.APPROVED, executedAt: now },
        }),
        this.prisma.agentAction.create({
          data: {
            userId,
            suggestionId,
            type: meta?.type ?? 'BILL_REMINDER',
            description: suggestion.title,
            beforeStateJsonb: {} as never,
            afterStateJsonb: undefined,
            reversible: false,
          },
        }),
      ]);
    }

    this.logger.log(`Suggestion ${suggestionId} approved by user ${userId}`);
    const updated = await this.prisma.agentSuggestion.findUniqueOrThrow({ where: { id: suggestionId } });
    return this.suggestionToDto(updated);
  }

  async rejectSuggestion(userId: string, suggestionId: string): Promise<AgentSuggestionDto> {
    const suggestion = await this.prisma.agentSuggestion.findFirst({
      where: { id: suggestionId, userId },
    });
    if (!suggestion) throw new NotFoundException('Suggestion not found.');
    if (suggestion.status !== STATUS.PENDING) {
      throw new BadRequestException(`Suggestion is already ${suggestion.status.toLowerCase()}.`);
    }
    const updated = await this.prisma.agentSuggestion.update({
      where: { id: suggestionId },
      data: { status: STATUS.REJECTED },
    });
    this.logger.log(`Suggestion ${suggestionId} rejected by user ${userId}`);
    return this.suggestionToDto(updated);
  }

  // ── Actions / history ─────────────────────────────────────────────────────

  async listActions(userId: string): Promise<AgentActionDto[]> {
    const actions = await this.prisma.agentAction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return actions.map((a) => this.actionToDto(a));
  }

  async reverseAction(userId: string, actionId: string): Promise<AgentActionDto> {
    const action = await this.prisma.agentAction.findFirst({ where: { id: actionId, userId } });
    if (!action) throw new NotFoundException('Action not found.');
    if (!action.reversible) throw new BadRequestException('This action is not reversible.');
    if (action.reversedAt) throw new BadRequestException('Action already reversed.');
    if (action.reversibilityDeadline && new Date() > action.reversibilityDeadline) {
      throw new ForbiddenException('Reversal window has expired.');
    }

    const before = action.beforeStateJsonb as Record<string, string>;
    const now = new Date();

    if (action.type === 'REALLOCATE_EXPENSE') {
      const { sourceExpenseId, targetExpenseId, amountKobo } = before;
      const amount = BigInt(amountKobo);
      await this.prisma.$transaction([
        this.prisma.expense.update({
          where: { id: sourceExpenseId },
          data: { balanceKobo: { increment: amount } },
        }),
        this.prisma.expense.update({
          where: { id: targetExpenseId },
          data: { balanceKobo: { decrement: amount } },
        }),
        this.prisma.agentAction.update({
          where: { id: actionId },
          data: { reversedAt: now },
        }),
        this.prisma.agentSuggestion.update({
          where: { id: action.suggestionId },
          data: { status: STATUS.REVERSED, reversedAt: now },
        }),
      ]);
    } else if (action.type === 'ALLOCATE_UNALLOCATED') {
      const { expenseId, amountKobo } = before;
      const amount = BigInt(amountKobo);
      await this.prisma.$transaction([
        this.prisma.wallet.update({
          where: { userId },
          data: { unallocatedKobo: { increment: amount } },
        }),
        this.prisma.expense.update({
          where: { id: expenseId },
          data: { balanceKobo: { decrement: amount } },
        }),
        this.prisma.agentAction.update({
          where: { id: actionId },
          data: { reversedAt: now },
        }),
        this.prisma.agentSuggestion.update({
          where: { id: action.suggestionId },
          data: { status: STATUS.REVERSED, reversedAt: now },
        }),
      ]);
    } else if (action.type === 'LINK_SAVINGS_EXPENSE') {
      const { savingsPlanId, previousLinkedExpenseId } = before as {
        savingsPlanId: string;
        previousLinkedExpenseId: string | null;
      };
      await this.prisma.$transaction([
        this.prisma.savingsPlan.update({
          where: { id: savingsPlanId },
          data: { linkedExpenseId: previousLinkedExpenseId },
        }),
        this.prisma.agentAction.update({
          where: { id: actionId },
          data: { reversedAt: now },
        }),
        this.prisma.agentSuggestion.update({
          where: { id: action.suggestionId },
          data: { status: STATUS.REVERSED, reversedAt: now },
        }),
      ]);
    } else {
      throw new BadRequestException('Reversal not supported for this action type.');
    }

    this.logger.log(`Action ${actionId} reversed by user ${userId}`);
    const updated = await this.prisma.agentAction.findUniqueOrThrow({ where: { id: actionId } });
    return this.actionToDto(updated);
  }

  // ── Internal execution helpers ─────────────────────────────────────────────

  private async executeReallocate(
    userId: string,
    suggestionId: string,
    meta: ReallocateMeta,
    now: Date,
    reversibilityDeadline: Date | null,
  ): Promise<void> {
    const [source, target] = await Promise.all([
      this.prisma.expense.findUnique({ where: { id: meta.sourceExpenseId } }),
      this.prisma.expense.findUnique({ where: { id: meta.targetExpenseId } }),
    ]);
    if (!source || source.userId !== userId) throw new NotFoundException('Source expense not found.');
    if (!target || target.userId !== userId) throw new NotFoundException('Target expense not found.');

    const amount = BigInt(meta.amountKobo);

    const beforeState = {
      sourceExpenseId: source.id,
      targetExpenseId: target.id,
      amountKobo: meta.amountKobo,
    };

    await this.prisma.$transaction(async (tx) => {
      // Same TOCTOU fix as AllocationService/SpendService/TreeService: fold
      // the sufficiency check into the UPDATE's WHERE clause instead of a
      // separate pre-read `if`.
      const affected: number = await tx.$executeRaw`
        UPDATE expenses
        SET balance_kobo = balance_kobo - ${amount}
        WHERE id = ${source.id} AND balance_kobo >= ${amount}
      `;
      if (affected === 0) {
        throw new ForbiddenException('Source expense has insufficient balance for this reallocation.');
      }

      await tx.expense.update({
        where: { id: target.id },
        data: { balanceKobo: { increment: amount } },
      });
      await tx.agentSuggestion.update({
        where: { id: suggestionId },
        data: { status: STATUS.EXECUTED, executedAt: now, reversibilityDeadline },
      });
      await tx.agentAction.create({
        data: {
          userId,
          suggestionId,
          type: 'REALLOCATE_EXPENSE',
          description: `Reallocated ₦${(Number(amount) / 100).toLocaleString()} from ${meta.sourceName} to ${meta.targetName}`,
          beforeStateJsonb: beforeState as never,
          afterStateJsonb: {} as never,
          amountKobo: amount,
          reversible: true,
          reversibilityDeadline,
        },
      });
    });
  }

  private async executeAllocateUnallocated(
    userId: string,
    suggestionId: string,
    meta: AllocateUnallocatedMeta,
    now: Date,
    reversibilityDeadline: Date | null,
  ): Promise<void> {
    const [wallet, expense] = await Promise.all([
      this.prisma.wallet.findUnique({ where: { userId } }),
      this.prisma.expense.findUnique({ where: { id: meta.expenseId } }),
    ]);
    if (!wallet) throw new NotFoundException('Wallet not found.');
    if (!expense || expense.userId !== userId) throw new NotFoundException('Expense not found.');

    const amount = BigInt(meta.amountKobo);

    const beforeState = {
      expenseId: expense.id,
      amountKobo: meta.amountKobo,
    };

    await this.prisma.$transaction(async (tx) => {
      const affected: number = await tx.$executeRaw`
        UPDATE wallets
        SET unallocated_kobo = unallocated_kobo - ${amount}
        WHERE user_id = ${userId} AND unallocated_kobo >= ${amount}
      `;
      if (affected === 0) {
        throw new ForbiddenException('Insufficient unallocated wallet balance.');
      }

      await tx.expense.update({
        where: { id: expense.id },
        data: { balanceKobo: { increment: amount } },
      });
      await tx.agentSuggestion.update({
        where: { id: suggestionId },
        data: { status: STATUS.EXECUTED, executedAt: now, reversibilityDeadline },
      });
      await tx.agentAction.create({
        data: {
          userId,
          suggestionId,
          type: 'ALLOCATE_UNALLOCATED',
          description: `Allocated ₦${(Number(amount) / 100).toLocaleString()} from wallet to ${meta.expenseName}`,
          beforeStateJsonb: beforeState as never,
          afterStateJsonb: {} as never,
          amountKobo: amount,
          reversible: true,
          reversibilityDeadline,
        },
      });
    });
  }

  private async executeLinkSavingsExpense(
    userId: string,
    suggestionId: string,
    meta: LinkSavingsExpenseMeta,
    now: Date,
    reversibilityDeadline: Date | null,
  ): Promise<void> {
    const [plan, expense] = await Promise.all([
      this.prisma.savingsPlan.findFirst({ where: { id: meta.savingsPlanId, userId } }),
      this.prisma.expense.findFirst({ where: { id: meta.suggestedExpenseId, userId } }),
    ]);
    if (!plan) throw new NotFoundException('Savings plan not found.');
    if (!expense) throw new NotFoundException('Expense not found.');
    if (plan.linkedExpenseId) {
      // Something else linked it since the suggestion was generated — don't
      // silently overwrite a link the user (or another suggestion) already set.
      throw new BadRequestException('This plan already has a linked expense.');
    }

    // No money moves here — this only changes routing metadata for the next
    // maturity event, so there's no balance race to guard against the way
    // the money-movement suggestions above do.
    const beforeState = {
      savingsPlanId: plan.id,
      previousLinkedExpenseId: plan.linkedExpenseId, // null, per the guard above
    };

    await this.prisma.$transaction([
      this.prisma.savingsPlan.update({
        where: { id: plan.id },
        data: { linkedExpenseId: expense.id },
      }),
      this.prisma.agentSuggestion.update({
        where: { id: suggestionId },
        data: { status: STATUS.EXECUTED, executedAt: now, reversibilityDeadline },
      }),
      this.prisma.agentAction.create({
        data: {
          userId,
          suggestionId,
          type: 'LINK_SAVINGS_EXPENSE',
          description: `Linked savings plan "${meta.savingsPlanName}" to ${meta.suggestedExpenseName}`,
          beforeStateJsonb: beforeState as never,
          afterStateJsonb: { linkedExpenseId: expense.id } as never,
          amountKobo: null,
          reversible: true,
          reversibilityDeadline,
        },
      }),
    ]);
  }

  // ── DTOs ──────────────────────────────────────────────────────────────────

  private settingsToDto(s: {
    enabled: boolean;
    autoAllocate: boolean;
    autoFundBills: boolean;
    autoPayServices: boolean;
  }): AgentSettingsDto {
    return {
      enabled: s.enabled,
      autoAllocate: s.autoAllocate,
      autoFundBills: s.autoFundBills,
      autoPayServices: s.autoPayServices,
    };
  }

  private suggestionToDto(s: {
    id: string;
    type: AgentSuggestionType;
    title: string;
    reason: string;
    impact: string;
    reversible: boolean;
    priority: AgentSuggestionPriority;
    status: AgentSuggestionStatus;
    metadata: unknown;
    createdAt: Date;
    executedAt: Date | null;
    reversibilityDeadline: Date | null;
  }): AgentSuggestionDto {
    return {
      id: s.id,
      type: s.type,
      title: s.title,
      reason: s.reason,
      impact: s.impact,
      reversible: s.reversible,
      priority: s.priority,
      status: s.status,
      metadata: (s.metadata as SuggestionMeta | null) ?? null,
      createdAt: s.createdAt.toISOString(),
      executedAt: s.executedAt?.toISOString() ?? null,
      reversibilityDeadline: s.reversibilityDeadline?.toISOString() ?? null,
    };
  }

  private actionToDto(a: {
    id: string;
    type: string;
    description: string;
    amountKobo: bigint | null;
    reversible: boolean;
    reversibilityDeadline: Date | null;
    reversedAt: Date | null;
    createdAt: Date;
  }): AgentActionDto {
    return {
      id: a.id,
      type: a.type,
      description: a.description,
      amountKobo: a.amountKobo !== null ? a.amountKobo.toString() : null,
      reversible: a.reversible,
      reversibilityDeadline: a.reversibilityDeadline?.toISOString() ?? null,
      reversedAt: a.reversedAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
    };
  }

  // ── LLM-Powered Intelligence (Phase 13) ────────────────────────────────────

  async generateWeeklySummary(userId: string): Promise<{
    summary: string;
    insights: string[];
    recommendations: string[];
    riskAlerts: string[];
    nextWeekFocus: string;
    generatedAt: string;
  }> {
    // Gather weekly data
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        createdAt: { gte: weekAgo },
      },
      orderBy: { createdAt: 'desc' },
    });

    const expenses = await this.prisma.expense.findMany({
      where: { userId },
    });

    const savingsGoals = await this.prisma.savingsPlan.findMany({
      where: { userId },
    });

    // Calculate weekly data
    const income = transactions
      .filter((t: { type: string; amountKobo: bigint }) => t.type === 'FUNDING')
      .reduce((sum: number, t: { amountKobo: bigint }) => sum + Number(t.amountKobo), 0);

    const spending = transactions
      .filter((t: { type: string }) => t.type === 'SPEND')
      .reduce((sum: number, t: { amountKobo: bigint }) => sum + Number(t.amountKobo), 0);

    // Build expense breakdown
    const expenseBreakdown = expenses.map((e: { name: string; balanceKobo: bigint; spentThisCycleKobo: bigint }) => {
      const spent = Number(e.spentThisCycleKobo);
      const totalSpending = spending || 1;
      return {
        category: e.name,
        amount: spent,
        percentage: (spent / totalSpending) * 100,
        trend: 'stable' as const,
      };
    }).sort((a: { amount: number }, b: { amount: number }) => b.amount - a.amount).slice(0, 5);

    const data: WeeklyStatementData = {
      period: { start: weekAgo.toISOString(), end: new Date().toISOString() },
      totalIncome: income,
      totalExpenses: spending,
      netCashflow: income - spending,
      savingsRate: income > 0 ? ((income - spending) / income) * 100 : 0,
      expenseBreakdown,
      topExpenses: expenseBreakdown.slice(0, 3).map((e: { category: string; amount: number; trend: string }) => ({
        name: e.category,
        amount: e.amount,
        changePercent: 0, // Would need historical comparison
      })),
      goalsProgress: savingsGoals.map((g: { name: string; targetKobo: bigint; balanceKobo: bigint }) => ({
        name: g.name,
        targetAmount: Number(g.targetKobo),
        currentAmount: Number(g.balanceKobo),
        percentage: Number(g.targetKobo) > 0
          ? (Number(g.balanceKobo) / Number(g.targetKobo)) * 100
          : 0,
      })),
      unusualTransactions: [], // Could flag unusual patterns
    };

    const result = await this.llmService.generateWeeklySummary(data);

    return {
      summary: result.executiveSummary,
      insights: result.insights,
      recommendations: result.recommendations,
      riskAlerts: result.riskAlerts,
      nextWeekFocus: result.nextWeekFocus,
      generatedAt: new Date().toISOString(),
    };
  }

  async parseVoiceCommand(
    userId: string,
    transcript: string,
  ): Promise<{
    action: 'spend' | 'allocate' | 'query' | 'unknown';
    params: Record<string, string | number>;
    confidence: number;
    suggestedResponse: string;
  }> {
    const result = await this.llmService.parseVoiceCommand(transcript);

    let suggestedResponse: string;
    switch (result.action) {
      case 'spend':
        suggestedResponse = `Ready to send ₦${result.params.amount}. Please confirm with your PIN.`;
        break;
      case 'allocate':
        suggestedResponse = `Allocate ₦${result.params.amount} to ${result.params.expenseName}?`;
        break;
      case 'query': {
        const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
        const unallocated = wallet?.unallocatedKobo ?? BigInt(0);
        suggestedResponse = `Your unallocated balance is ₦${(Number(unallocated) / 100).toFixed(2)}.`;
        break;
      }
      default:
        suggestedResponse = "I didn't understand that. Try saying 'send 5000 to John' or 'check my balance'.";
    }

    return {
      action: result.action,
      params: result.params,
      confidence: result.confidence,
      suggestedResponse,
    };
  }

  async generateGoalRecommendations(userId: string): Promise<{
    recommendations: Array<{
      goalName: string;
      recommendedMonthlyContribution: number;
      monthsToComplete: number;
      priority: 'high' | 'medium' | 'low';
      reasoning: string;
    }>;
  }> {
    const goals = await this.prisma.savingsPlan.findMany({
      where: { userId },
    });

    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      include: { virtualAccount: true },
    });

    // Calculate rough monthly income from recent transactions
    const monthAgo = new Date();
    monthAgo.setDate(monthAgo.getDate() - 30);

    const recentIncome = await this.prisma.transaction.findMany({
      where: {
        userId,
        type: 'FUNDING',
        createdAt: { gte: monthAgo },
      },
    });

    const monthlyIncome = recentIncome.reduce(
      (sum: number, t: { amountKobo: bigint }) => sum + Number(t.amountKobo),
      0,
    );

    const unallocated = Number(wallet?.unallocatedKobo ?? 0);

    const recommendations = await this.llmService.generateGoalRecommendations(
      goals.map((g: { name: string; targetKobo: bigint; balanceKobo: bigint; maturityDate: Date | null }) => ({
        name: g.name,
        targetAmount: Number(g.targetKobo),
        currentAmount: Number(g.balanceKobo),
        deadline: g.maturityDate?.toISOString(),
      })),
      monthlyIncome,
      unallocated,
    );

    return { recommendations };
  }
}
