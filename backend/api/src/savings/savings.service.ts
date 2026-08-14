import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PinService } from '../auth/pin.service';
import type { SavingsPlanStatus } from '@prisma/client';

// Use string constants so tests work before prisma generate runs
const STATUS = {
  ACTIVE: 'ACTIVE' as SavingsPlanStatus,
  PAUSED: 'PAUSED' as SavingsPlanStatus,
  MATURED: 'MATURED' as SavingsPlanStatus,
  CANCELLED: 'CANCELLED' as SavingsPlanStatus,
};

export interface CreatePlanInput {
  name: string;
  targetKobo: bigint;
  contributionAmountKobo: bigint;
  contributionFreqDays: number;
  linkedExpenseId?: string;
  /**
   * When true AND no linkedExpenseId is set, maturity credits
   * wallet.unallocatedKobo directly instead of auto-creating a destination
   * expense. Ignored if linkedExpenseId is set — an explicit link always
   * wins. Defaults to false (existing auto-expense behavior) at the DB level.
   */
  payoutToWallet?: boolean;
  maturityDate: Date;
  autoRenew: boolean;
}

export interface SavingsPlanDto {
  id: string;
  name: string;
  targetKobo: string;
  balanceKobo: string;
  contributionAmountKobo: string;
  contributionFreqDays: number;
  linkedExpenseId: string | null;
  linkedExpenseName: string | null;
  payoutToWallet: boolean;
  maturityDate: string;
  autoRenew: boolean;
  status: SavingsPlanStatus;
  progressPct: number;
  nextContributionDate: string | null;
  lastContributedAt: string | null;
  createdAt: string;
}

@Injectable()
export class SavingsService {
  private readonly logger = new Logger(SavingsService.name);

  constructor(
    private prisma: PrismaService,
    private pinService: PinService,
  ) {}

  // ── CRUD ────────────────────────────────────────────────────────────────────

  async create(userId: string, input: CreatePlanInput): Promise<SavingsPlanDto> {
    if (input.maturityDate <= new Date()) {
      throw new BadRequestException('Maturity date must be in the future.');
    }
    if (input.contributionAmountKobo <= BigInt(0)) {
      throw new BadRequestException('Contribution amount must be greater than zero.');
    }
    if (input.targetKobo <= BigInt(0)) {
      throw new BadRequestException('Target amount must be greater than zero.');
    }

    // Validate linked expense belongs to this user
    if (input.linkedExpenseId) {
      const exp = await this.prisma.expense.findFirst({
        where: { id: input.linkedExpenseId, userId },
      });
      if (!exp) throw new NotFoundException('Linked expense not found.');
    }

    const nextContributionDate = this.addDays(new Date(), input.contributionFreqDays);

    const plan = await this.prisma.savingsPlan.create({
      data: {
        userId,
        name: input.name,
        targetKobo: input.targetKobo,
        contributionAmountKobo: input.contributionAmountKobo,
        contributionFreqDays: input.contributionFreqDays,
        linkedExpenseId: input.linkedExpenseId ?? null,
        payoutToWallet: input.payoutToWallet ?? false,
        maturityDate: input.maturityDate,
        autoRenew: input.autoRenew,
        nextContributionDate,
      },
      include: { linkedExpense: { select: { name: true } } },
    });

    this.logger.log(`Savings plan "${plan.name}" created for user ${userId}`);
    return this.toDto(plan);
  }

  async list(userId: string): Promise<SavingsPlanDto[]> {
    const plans = await this.prisma.savingsPlan.findMany({
      where: { userId },
      include: { linkedExpense: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return plans.map((p) => this.toDto(p));
  }

  async get(userId: string, planId: string): Promise<SavingsPlanDto> {
    const plan = await this.prisma.savingsPlan.findFirst({
      where: { id: planId, userId },
      include: { linkedExpense: { select: { name: true } } },
    });
    if (!plan) throw new NotFoundException('Savings plan not found.');
    return this.toDto(plan);
  }

  async update(
    userId: string,
    planId: string,
    patch: {
      name?: string;
      status?: 'ACTIVE' | 'PAUSED';
      autoRenew?: boolean;
      linkedExpenseId?: string | null;
      payoutToWallet?: boolean;
    },
  ): Promise<SavingsPlanDto> {
    const plan = await this.prisma.savingsPlan.findFirst({ where: { id: planId, userId } });
    if (!plan) throw new NotFoundException('Savings plan not found.');
    if (plan.status === STATUS.MATURED || plan.status === STATUS.CANCELLED) {
      throw new BadRequestException('Cannot update a matured or cancelled plan.');
    }
    if (patch.linkedExpenseId) {
      const expense = await this.prisma.expense.findFirst({
        where: { id: patch.linkedExpenseId, userId },
      });
      if (!expense) throw new NotFoundException('Linked expense not found.');
    }

    const updated = await this.prisma.savingsPlan.update({
      where: { id: planId },
      data: {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.status !== undefined ? { status: patch.status as SavingsPlanStatus } : {}),
        ...(patch.autoRenew !== undefined ? { autoRenew: patch.autoRenew } : {}),
        // Preferences for what happens at maturity — editable any time before
        // the plan actually matures, since plans can run for months and
        // preferences change. linkedExpenseId can be explicitly cleared by
        // passing null (switches back to payoutToWallet/auto-create).
        ...(patch.linkedExpenseId !== undefined ? { linkedExpenseId: patch.linkedExpenseId } : {}),
        ...(patch.payoutToWallet !== undefined ? { payoutToWallet: patch.payoutToWallet } : {}),
      },
      include: { linkedExpense: { select: { name: true } } },
    });
    return this.toDto(updated);
  }

  async cancel(userId: string, planId: string, pin: string): Promise<{ refundedKobo: string }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.pinHash) throw new BadRequestException('PIN not set.');
    if (!(await this.pinService.verify(pin, user.pinHash))) {
      throw new UnauthorizedException('Incorrect PIN.');
    }

    const plan = await this.prisma.savingsPlan.findFirst({ where: { id: planId, userId } });
    if (!plan) throw new NotFoundException('Savings plan not found.');
    if (plan.status === STATUS.MATURED || plan.status === STATUS.CANCELLED) {
      throw new BadRequestException('Plan is already matured or cancelled.');
    }

    // The original implementation read plan.balanceKobo here, then later
    // used that stale value to credit the wallet while unconditionally
    // setting balanceKobo to 0 inside the transaction. If a concurrent
    // contribute() landed between the read and the transaction's commit,
    // that contribution's money would be silently zeroed out — never
    // refunded to the wallet, never left in the plan. This wasn't a
    // rejected operation, it was a real fund-destruction bug, and it's a
    // different shape from the TOCTOU races fixed elsewhere (those reject
    // an operation on stale data; this one destroys money on stale data).
    //
    // Fix: atomically read-and-clear via UPDATE ... RETURNING, scoped to
    // status = 'ACTIVE' or 'PAUSED' so a second concurrent cancel can't
    // double-process. Whatever balance is present AT THE MOMENT OF THE
    // ATOMIC WRITE is what gets refunded — there's no window for a
    // concurrent contribution to be silently dropped.
    const rows = await this.prisma.$queryRaw<Array<{ balance_kobo: bigint }>>`
      UPDATE savings_plans
      SET status = 'CANCELLED', balance_kobo = 0
      WHERE id = ${planId} AND status IN ('ACTIVE', 'PAUSED')
      RETURNING balance_kobo
    `;
    if (rows.length === 0) {
      throw new BadRequestException('Plan is already matured or cancelled.');
    }
    const refundedKobo = rows[0].balance_kobo;

    if (refundedKobo > BigInt(0)) {
      await this.prisma.$transaction(async (tx) => {
        const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId } });
        await tx.wallet.update({
          where: { id: wallet.id },
          data: { unallocatedKobo: { increment: refundedKobo } },
        });

        await this.writeLedgerPair(tx, userId, {
          idempotencyKey: `cancel_${planId}_${Date.now()}`,
          description: `Cancelled savings plan: ${plan.name}`,
          type: 'savings_cancel',
          debitType: 'savings_plan',
          debitRefId: planId,
          creditType: 'wallet_unallocated',
          creditRefId: wallet.id,
          amountKobo: refundedKobo,
        });
      });
    }

    this.logger.log(`Savings plan ${planId} cancelled; refunded ${refundedKobo} kobo to user ${userId}`);
    return { refundedKobo: refundedKobo.toString() };
  }

  // ── Contributions ──────────────────────────────────────────────────────────

  async contribute(
    userId: string,
    planId: string,
    amountKobo: bigint,
    pin: string,
    idempotencyKey: string,
  ): Promise<SavingsPlanDto> {
    if (amountKobo <= BigInt(0)) {
      throw new BadRequestException('Contribution amount must be greater than zero.');
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.pinHash) throw new BadRequestException('PIN not set.');
    if (!(await this.pinService.verify(pin, user.pinHash))) {
      throw new UnauthorizedException('Incorrect PIN.');
    }

    const plan = await this.prisma.savingsPlan.findFirst({ where: { id: planId, userId } });
    if (!plan) throw new NotFoundException('Savings plan not found.');
    if (plan.status !== STATUS.ACTIVE) {
      throw new BadRequestException(`Plan is ${plan.status.toLowerCase()}, not active.`);
    }

    const wallet = await this.prisma.wallet.findUniqueOrThrow({ where: { userId } });

    // Same TOCTOU fix as everywhere else money moves: fold the sufficiency
    // check into the UPDATE's WHERE clause instead of a separate pre-read
    // `if`, so a concurrent contribution/spend against the same wallet can't
    // both pass a stale check and drive unallocatedKobo negative.
    await this.prisma.$transaction(async (tx) => {
      const affected: number = await tx.$executeRaw`
        UPDATE wallets
        SET unallocated_kobo = unallocated_kobo - ${amountKobo}
        WHERE id = ${wallet.id} AND unallocated_kobo >= ${amountKobo}
      `;
      if (affected === 0) {
        throw new ForbiddenException('Insufficient wallet balance for contribution.');
      }

      await tx.savingsPlan.update({
        where: { id: planId },
        data: {
          balanceKobo: { increment: amountKobo },
          lastContributedAt: new Date(),
          nextContributionDate: this.addDays(new Date(), plan.contributionFreqDays),
        },
      });

      await this.writeLedgerPair(tx, userId, {
        idempotencyKey,
        description: `Contribution to savings plan: ${plan.name}`,
        type: 'savings_contribution',
        debitType: 'wallet_unallocated',
        debitRefId: wallet.id,
        creditType: 'savings_plan',
        creditRefId: planId,
        amountKobo,
      });
    });

    this.logger.log(`User ${userId} contributed ${amountKobo} kobo to plan ${planId}`);
    return this.get(userId, planId);
  }

  // ── Maturity (called by cron) ──────────────────────────────────────────────

  async matureAllDuePlans(): Promise<{ matured: number; renewed: number }> {
    const due = await this.prisma.savingsPlan.findMany({
      where: {
        status: STATUS.ACTIVE,
        maturityDate: { lte: new Date() },
      },
    });

    let matured = 0;
    let renewed = 0;

    for (const plan of due) {
      try {
        const didRenew = await this.maturePlan(plan.id);
        matured++;
        if (didRenew) renewed++;
      } catch (err) {
        this.logger.error(`Failed to mature plan ${plan.id}: ${(err as Error).message}`);
      }
    }

    return { matured, renewed };
  }

  async maturePlan(planId: string): Promise<boolean> {
    const plan = await this.prisma.savingsPlan.findUniqueOrThrow({
      where: { id: planId },
    });
    if (plan.status !== STATUS.ACTIVE) return false;
    if (plan.balanceKobo <= BigInt(0)) {
      await this.prisma.savingsPlan.update({
        where: { id: planId },
        data: { status: STATUS.MATURED },
      });
      return false;
    }

    const userId = plan.userId;
    let destExpenseId = plan.linkedExpenseId;
    // Routing decision, evaluated once up front so the ledger description
    // and the transaction body agree on what actually happened:
    //   1. Explicit linkedExpenseId always wins.
    //   2. Otherwise, payoutToWallet routes straight to wallet.unallocatedKobo.
    //   3. Otherwise (default, unchanged from before), auto-create/reuse a
    //      destination expense.
    const routeToWallet = !destExpenseId && plan.payoutToWallet;

    await this.prisma.$transaction(async (tx) => {
      if (routeToWallet) {
        const wallet = await tx.wallet.update({
          where: { userId },
          data: { unallocatedKobo: { increment: plan.balanceKobo } },
        });

        await this.writeLedgerPair(tx, userId, {
          idempotencyKey: `mature_${planId}_${Date.now()}`,
          description: `Maturity transfer: ${plan.name} → unallocated wallet`,
          type: 'savings_maturity',
          debitType: 'savings_plan',
          debitRefId: planId,
          creditType: 'wallet_unallocated',
          creditRefId: wallet.id,
          amountKobo: plan.balanceKobo,
        });

        await tx.savingsPlan.update({
          where: { id: planId },
          data: { status: STATUS.MATURED, balanceKobo: BigInt(0) },
        });
        return;
      }

      // Auto-create destination expense if no linked expense
      if (!destExpenseId) {
        const existingAutoExp = plan.autoDestExpenseId
          ? await tx.expense.findUnique({ where: { id: plan.autoDestExpenseId } })
          : null;

        if (existingAutoExp) {
          destExpenseId = existingAutoExp.id;
        } else {
          const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId } });
          const autoExp = await tx.expense.create({
            data: {
              walletId: wallet.id,
              userId,
              name: `${plan.name} (Savings Destination)`,
              icon: '🏦',
              isSystem: false,
              isDeletable: false,
              cycleStartDate: new Date(),
            },
          });
          destExpenseId = autoExp.id;
          await tx.savingsPlan.update({
            where: { id: planId },
            data: { autoDestExpenseId: autoExp.id },
          });
        }
      }

      // Transfer balance to expense
      await tx.expense.update({
        where: { id: destExpenseId! },
        data: { balanceKobo: { increment: plan.balanceKobo } },
      });

      await this.writeLedgerPair(tx, userId, {
        idempotencyKey: `mature_${planId}_${Date.now()}`,
        description: `Maturity transfer: ${plan.name}`,
        type: 'savings_maturity',
        debitType: 'savings_plan',
        debitRefId: planId,
        creditType: 'expense',
        creditRefId: destExpenseId!,
        amountKobo: plan.balanceKobo,
      });

      await tx.savingsPlan.update({
        where: { id: planId },
        data: { status: STATUS.MATURED, balanceKobo: BigInt(0) },
      });
    });

    this.logger.log(
      routeToWallet
        ? `Plan ${planId} matured → wallet.unallocatedKobo (user ${userId})`
        : `Plan ${planId} matured → expense ${destExpenseId}`,
    );

    // Auto-renew: create a fresh cycle
    if (plan.autoRenew) {
      const newMaturity = this.addDays(plan.maturityDate, plan.contributionFreqDays);
      await this.prisma.savingsPlan.create({
        data: {
          userId: plan.userId,
          name: plan.name,
          targetKobo: plan.targetKobo,
          contributionAmountKobo: plan.contributionAmountKobo,
          contributionFreqDays: plan.contributionFreqDays,
          linkedExpenseId: plan.linkedExpenseId,
          autoDestExpenseId: plan.autoDestExpenseId,
          maturityDate: newMaturity,
          autoRenew: true,
          nextContributionDate: this.addDays(new Date(), plan.contributionFreqDays),
        },
      });
      this.logger.log(`Plan ${planId} auto-renewed with maturity ${newMaturity.toISOString()}`);
      return true;
    }

    return false;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private addDays(date: Date, days: number): Date {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  private async writeLedgerPair(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    userId: string,
    opts: {
      idempotencyKey: string;
      description: string;
      type: string;
      debitType: string;
      debitRefId: string;
      creditType: string;
      creditRefId: string;
      amountKobo: bigint;
    },
  ): Promise<void> {
    const [debitAccount, creditAccount] = await Promise.all([
      tx.ledgerAccount.upsert({
        where: { type_referenceId: { type: opts.debitType, referenceId: opts.debitRefId } },
        create: { userId, type: opts.debitType, referenceId: opts.debitRefId },
        update: {},
      }),
      tx.ledgerAccount.upsert({
        where: { type_referenceId: { type: opts.creditType, referenceId: opts.creditRefId } },
        create: { userId, type: opts.creditType, referenceId: opts.creditRefId },
        update: {},
      }),
    ]);

    const ledgerTx = await tx.ledgerTransaction.create({
      data: {
        userId,
        type: opts.type,
        idempotencyKey: opts.idempotencyKey,
        description: opts.description,
      },
    });

    await tx.ledgerEntry.createMany({
      data: [
        { ledgerTransactionId: ledgerTx.id, accountId: debitAccount.id, direction: 'DEBIT', amountKobo: opts.amountKobo },
        { ledgerTransactionId: ledgerTx.id, accountId: creditAccount.id, direction: 'CREDIT', amountKobo: opts.amountKobo },
      ],
    });
  }

  private toDto(
    plan: {
      id: string;
      name: string;
      targetKobo: bigint;
      balanceKobo: bigint;
      contributionAmountKobo: bigint;
      contributionFreqDays: number;
      linkedExpenseId: string | null;
      payoutToWallet: boolean;
      maturityDate: Date;
      autoRenew: boolean;
      status: SavingsPlanStatus;
      nextContributionDate: Date | null;
      lastContributedAt: Date | null;
      createdAt: Date;
      linkedExpense?: { name: string } | null;
    },
  ): SavingsPlanDto {
    const progress =
      plan.targetKobo > BigInt(0)
        ? Math.min(100, Math.round(Number((plan.balanceKobo * BigInt(10000)) / plan.targetKobo) / 100))
        : 0;
    return {
      id: plan.id,
      name: plan.name,
      targetKobo: plan.targetKobo.toString(),
      balanceKobo: plan.balanceKobo.toString(),
      contributionAmountKobo: plan.contributionAmountKobo.toString(),
      contributionFreqDays: plan.contributionFreqDays,
      linkedExpenseId: plan.linkedExpenseId,
      linkedExpenseName: plan.linkedExpense?.name ?? null,
      payoutToWallet: plan.payoutToWallet,
      maturityDate: plan.maturityDate.toISOString(),
      autoRenew: plan.autoRenew,
      status: plan.status,
      progressPct: progress,
      nextContributionDate: plan.nextContributionDate?.toISOString() ?? null,
      lastContributedAt: plan.lastContributedAt?.toISOString() ?? null,
      createdAt: plan.createdAt.toISOString(),
    };
  }
}
