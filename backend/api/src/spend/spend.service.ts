import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  Inject,
  Logger,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PinService } from '../auth/pin.service';
import { RewardsService } from '../rewards/rewards.service';
import { NAME_ENQUIRY_ADAPTER } from '../providers/name-enquiry/name-enquiry.adapter';
import { TRANSFER_ADAPTER } from '../providers/transfer/transfer.adapter';
import type { NameEnquiryAdapter, NameEnquiryResult } from '../providers/name-enquiry/name-enquiry.adapter';
import type { TransferAdapter, TransferResult } from '../providers/transfer/transfer.adapter';

export interface SpendInput {
  userId: string;
  expenseId: string;
  amountKobo: bigint;
  recipientAccount: string;
  recipientBank: string;
  recipientName: string;  // confirmed by caller from name-enquiry step
  description: string;
  pin: string;
  idempotencyKey: string;
  /**
   * Required when expenseId is the user's Tree system expense
   * (`system-tree-${userId}`), forbidden otherwise. Identifies which Tree
   * member's allocation this spend draws down — Tree's per-member
   * remainingKobo (allocatedKobo - spentKobo) is meaningless without this.
   */
  treeMemberId?: string;
}

export interface SpendResult {
  transactionId: string;
  status: 'pending' | 'success' | 'failed';
  providerRef: string;
}

const MIN_CONFIDENCE = 0.6;

@Injectable()
export class SpendService {
  private readonly logger = new Logger(SpendService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pinService: PinService,
    private readonly rewardsService: RewardsService,
    @Inject(NAME_ENQUIRY_ADAPTER)
    private readonly nameEnquiry: NameEnquiryAdapter,
    @Inject(TRANSFER_ADAPTER)
    private readonly transfer: TransferAdapter,
  ) {}

  /**
   * Resolve account name — §2.10.
   * Must be called and confirmed by the user before initiateSpend.
   */
  async resolveAccountName(
    accountNumber: string,
    bankCode: string,
  ): Promise<NameEnquiryResult> {
    const result = await this.nameEnquiry.resolve(accountNumber, bankCode);
    if (result.confidence < MIN_CONFIDENCE) {
      throw new BadRequestException(
        'Account name resolution returned low confidence. Transfer blocked per §2.10.',
      );
    }
    return result;
  }

  /**
   * Execute an outbound spend from an expense envelope.
   * §2.1  — debits expense, never wallet directly.
   * §2.9  — PIN is the final confirmation gate.
   * §2.10 — recipientName must have been confirmed by the user.
   * §2.15 — atomic: expense balance + ledger entries in one $transaction.
   */
  async initiateSpend(input: SpendInput): Promise<SpendResult> {
    const { userId, expenseId, amountKobo, pin, idempotencyKey } = input;

    // ── Idempotency ──────────────────────────────────────────────────────────
    const existing = await this.prisma.transaction.findUnique({
      where: { idempotencyKey },
    });
    if (existing) {
      this.logger.warn(`Duplicate spend key ${idempotencyKey}`);
      return {
        transactionId: existing.id,
        status: existing.status.toLowerCase() as 'pending' | 'success' | 'failed',
        providerRef: existing.providerRef ?? idempotencyKey,
      };
    }

    // ── PIN verification §2.9 ────────────────────────────────────────────────
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException(
        `PIN locked until ${user.lockedUntil.toISOString()}.`,
      );
    }

    if (!user.pinHash) {
      throw new ForbiddenException('PIN not set. Set a PIN before making transfers.');
    }

    const pinValid = await this.pinService.verify(pin, user.pinHash);
    if (!pinValid) {
      const newFailCount = user.pinFailCount + 1;
      const { shouldLock, lockedUntil } = this.pinService.checkLockout(newFailCount);
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          pinFailCount: newFailCount,
          ...(shouldLock ? { lockedUntil } : {}),
        },
      });
      throw new UnauthorizedException('Incorrect PIN.');
    }

    // Reset fail count on success
    if (user.pinFailCount > 0) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { pinFailCount: 0, lockedUntil: null },
      });
    }

    // ── Expense existence / paused check ────────────────────────────────────
    // Balance and daily/cycle limit checks are deliberately NOT done here as
    // a plain `if`. They're folded into the atomic reservation UPDATE below
    // so concurrent spends against the same expense can't both pass a stale
    // check (see the comment on the reservation query for the full rationale).
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, userId },
    });
    if (!expense) throw new NotFoundException('Expense not found.');
    if (expense.status === 'PAUSED') {
      throw new BadRequestException('This action is blocked because the expense is paused.');
    }

    // ── Tree attribution ──────────────────────────────────────────────────────
    // Spending from the Tree expense without saying which member's
    // allocation it draws from would leave TreeMember.spentKobo permanently
    // at zero — the per-member "remaining" display would be meaningless.
    // So: required for Tree, forbidden everywhere else (a treeMemberId on a
    // non-Tree spend would silently do nothing useful and likely indicates
    // a client bug).
    const isTreeExpense = expenseId === `system-tree-${userId}`;
    if (isTreeExpense && !input.treeMemberId) {
      throw new BadRequestException(
        'Spending from Tree requires specifying which member this draws from.',
      );
    }
    if (!isTreeExpense && input.treeMemberId) {
      throw new BadRequestException('treeMemberId is only valid when spending from the Tree expense.');
    }
    if (isTreeExpense) {
      const member = await this.prisma.treeMember.findFirst({
        where: { id: input.treeMemberId, userId },
      });
      if (!member) throw new NotFoundException('Tree member not found.');
      if (member.status === 'PAUSED') {
        throw new BadRequestException('Cannot spend against a paused Tree member.');
      }
    }

    // ── Get ledger accounts ──────────────────────────────────────────────────
    const expenseAccount = await this.prisma.ledgerAccount.findUnique({
      where: { type_referenceId: { type: 'expense', referenceId: expenseId } },
    });
    if (!expenseAccount) throw new NotFoundException('Expense ledger account not found.');

    // ── Reserve the debit atomically, BEFORE any external call ───────────────
    // Two things this fixes vs. the old ordering:
    //  1. TOCTOU: balance/limit checks and the decrement used to be separate
    //     steps, so two concurrent spends could both pass the check and both
    //     decrement, driving the expense balance negative. Folding the checks
    //     into the UPDATE's WHERE clause makes it one atomic DB operation.
    //  2. Money-without-a-record: the provider used to be called BEFORE the DB
    //     write, so a crash between those two steps meant money could leave
    //     with no transaction row to show for it. Now nothing external happens
    //     until a PENDING transaction row (holding the reserved funds) has
    //     committed. If the provider call never completes, the reconciliation
    //     job (jobs/reconciliation.job.ts) resolves the stuck PENDING row
    //     against the provider's status API instead of silently losing it.
    let reservation: { id: string };
    try {
      reservation = await this.prisma.$transaction(async (db) => {
        const updated: number = await db.$executeRaw`
          UPDATE expenses
          SET balance_kobo = balance_kobo - ${amountKobo},
              spent_this_cycle_kobo = spent_this_cycle_kobo + ${amountKobo},
              spent_today_kobo = spent_today_kobo + ${amountKobo}
          WHERE id = ${expenseId}
            AND balance_kobo >= ${amountKobo}
            AND (daily_limit_kobo IS NULL OR spent_today_kobo + ${amountKobo} <= daily_limit_kobo)
            AND (total_limit_kobo IS NULL OR spent_this_cycle_kobo + ${amountKobo} <= total_limit_kobo)
        `;

        if (updated === 0) {
          // The reservation didn't apply. Re-read to report a precise reason —
          // this read is only used for the error message, not to gate anything.
          const current = await db.expense.findUnique({ where: { id: expenseId } });
          if (!current) throw new NotFoundException('Expense not found.');
          if (current.balanceKobo < amountKobo) {
            throw new BadRequestException(
              `This action is blocked because the expense balance (₦${(
                Number(current.balanceKobo) / 100
              ).toFixed(2)}) is insufficient.`,
            );
          }
          if (
            current.dailyLimitKobo !== null &&
            current.spentTodayKobo + amountKobo > current.dailyLimitKobo
          ) {
            throw new BadRequestException(
              `This action is blocked because it exceeds the daily limit (₦${(
                Number(current.dailyLimitKobo) / 100
              ).toFixed(2)}).`,
            );
          }
          throw new BadRequestException(
            `This action is blocked because it exceeds the cycle limit (₦${(
              Number(current.totalLimitKobo ?? 0n) / 100
            ).toFixed(2)}).`,
          );
        }

        if (isTreeExpense) {
          // Same atomic check-and-increment pattern as the expense-level
          // reservation above, scoped to this specific member's allocation.
          // Throwing here rolls back the WHOLE transaction (including the
          // expense decrement above) — Prisma's interactive transaction
          // guarantees that, so there's no risk of debiting the Tree
          // expense while failing to attribute it to a member.
          const memberAffected: number = await db.$executeRaw`
            UPDATE tree_members
            SET spent_kobo = spent_kobo + ${amountKobo}
            WHERE id = ${input.treeMemberId} AND user_id = ${userId}
              AND allocated_kobo - spent_kobo >= ${amountKobo}
          `;
          if (memberAffected === 0) {
            throw new BadRequestException(
              'This action is blocked because this Tree member has insufficient remaining balance.',
            );
          }
        }

        const ledgerTx = await db.ledgerTransaction.create({
          data: {
            userId,
            type: 'spend',
            idempotencyKey: `ledger:${idempotencyKey}`,
            description: input.description,
          },
        });

        // Expense DEBIT (suspense CREDIT is written on webhook settlement)
        await db.ledgerEntry.create({
          data: {
            ledgerTransactionId: ledgerTx.id,
            accountId: expenseAccount.id,
            direction: 'DEBIT',
            amountKobo,
          },
        });

        return db.transaction.create({
          data: {
            userId,
            expenseId,
            type: 'SPEND',
            status: 'PENDING',
            amountKobo,
            description: input.description,
            recipientAccount: input.recipientAccount,
            recipientBank: input.recipientBank,
            recipientName: input.recipientName,
            providerRef: null,
            idempotencyKey,
          },
        });
      });
    } catch (err) {
      // A concurrent identical request may have won the idempotencyKey unique
      // constraint between our earlier findUnique check and this write —
      // treat that as a duplicate, not a failure.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const winner = await this.prisma.transaction.findUnique({ where: { idempotencyKey } });
        if (winner) {
          return {
            transactionId: winner.id,
            status: winner.status.toLowerCase() as 'pending' | 'success' | 'failed',
            providerRef: winner.providerRef ?? idempotencyKey,
          };
        }
      }
      throw err;
    }

    // ── Call the provider now that the debit is safely reserved ──────────────
    let providerResult: TransferResult;
    try {
      providerResult = await this.transfer.initiate({
        amountKobo,
        accountNumber: input.recipientAccount,
        bankCode: input.recipientBank,
        accountName: input.recipientName,
        narration: input.description,
        reference: idempotencyKey,
      });
    } catch (err) {
      // Provider call itself threw (timeout, network error, etc). Leave the
      // transaction PENDING with funds reserved — do NOT guess at the
      // outcome. The reconciliation job is the source of truth for resolving
      // this against the provider's own status API.
      this.logger.error(
        `Provider transfer threw for reserved spend ${reservation.id}: ${(err as Error).message}`,
      );
      throw err;
    }

    const txStatus =
      providerResult.status === 'failed'
        ? ('FAILED' as const)
        : providerResult.status === 'success'
        ? ('SUCCESS' as const)
        : ('PENDING' as const);

    if (txStatus === 'FAILED') {
      // Provider confirmed the transfer did not happen — reverse the
      // reservation so the envelope (and, for Tree, the member) gets its
      // balance back.
      await this.prisma.$transaction(async (db) => {
        await db.expense.update({
          where: { id: expenseId },
          data: {
            balanceKobo: { increment: amountKobo },
            spentThisCycleKobo: { decrement: amountKobo },
            spentTodayKobo: { decrement: amountKobo },
          },
        });
        if (isTreeExpense) {
          await db.treeMember.update({
            where: { id: input.treeMemberId },
            data: { spentKobo: { decrement: amountKobo } },
          });
        }
        const reversalTx = await db.ledgerTransaction.create({
          data: {
            userId,
            type: 'reversal',
            idempotencyKey: `reversal:${idempotencyKey}`,
            description: `Reversal — ${input.description}`,
          },
        });
        await db.ledgerEntry.create({
          data: {
            ledgerTransactionId: reversalTx.id,
            accountId: expenseAccount.id,
            direction: 'CREDIT',
            amountKobo,
          },
        });
        await db.transaction.update({
          where: { id: reservation.id },
          data: { status: 'FAILED', providerRef: providerResult.providerRef },
        });
      });
    } else {
      await this.prisma.transaction.update({
        where: { id: reservation.id },
        data: { status: txStatus, providerRef: providerResult.providerRef },
      });

      if (txStatus === 'SUCCESS') {
        // Referral commission is a secondary effect of a successful spend,
        // not part of the spend itself — a bug here must never fail or roll
        // back a transfer that already succeeded with the provider. Note:
        // unlike bills, general spend doesn't earn cashback (that's
        // bill-specific, 5% of the bill amount) — only commission applies
        // broadly across transaction types.
        try {
          await this.rewardsService.maybeRecordCommissionForTransaction(
            userId,
            amountKobo,
            reservation.id,
          );
        } catch (err) {
          this.logger.error(`Referral commission failed for ${reservation.id}: ${(err as Error).message}`);
        }
      }
    }

    this.logger.log(
      `Spend ${reservation.id}: ₦${Number(amountKobo) / 100} from expense ${expenseId} → ${input.recipientName}`,
    );

    return {
      transactionId: reservation.id,
      status: providerResult.status,
      providerRef: providerResult.providerRef,
    };
  }

  /** Build a stable idempotency key for client use. */
  static buildKey(...parts: string[]): string {
    return createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 32);
  }
}
