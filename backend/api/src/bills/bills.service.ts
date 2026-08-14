import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  Inject,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { PinService } from '../auth/pin.service';
import { RewardsService } from '../rewards/rewards.service';
import { BILLS_ADAPTER } from '../providers/bills/bills.adapter';
import type { BillsAdapter, BillCategory, CustomerValidationResult, BillPaymentResult } from '../providers/bills/bills.adapter';

export interface BillPayInput {
  userId: string;
  category: BillCategory;
  billerCode: string;
  customerId: string;
  customerName: string;  // confirmed by caller from validate-customer step
  amountKobo: bigint;
  planCode?: string;
  description: string;   // service name — §2.4: description = service name
  pin: string;
  idempotencyKey: string;
}

@Injectable()
export class BillsService {
  private readonly logger = new Logger(BillsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pinService: PinService,
    private readonly rewardsService: RewardsService,
    @Inject(BILLS_ADAPTER)
    private readonly bills: BillsAdapter,
  ) {}

  /** §2.10 equivalent: validate customer ID before PIN step */
  async validateCustomer(
    category: BillCategory,
    billerCode: string,
    customerId: string,
  ): Promise<CustomerValidationResult> {
    return this.bills.validateCustomer(category, billerCode, customerId);
  }

  /**
   * Pay a bill from the Bills & Utilities expense envelope.
   * §2.4  — hard-coded to Bills & Utilities, no expense picker.
   * §2.9  — PIN is the final gate.
   * §2.15 — atomic ledger write.
   */
  async payBill(input: BillPayInput): Promise<BillPaymentResult> {
    const { userId, pin, idempotencyKey } = input;

    // ── Idempotency ──────────────────────────────────────────────────────────
    const existing = await this.prisma.transaction.findUnique({
      where: { idempotencyKey },
    });
    if (existing) {
      this.logger.warn(`Duplicate bill key ${idempotencyKey}`);
      return {
        providerRef: existing.providerRef ?? idempotencyKey,
        status: existing.status.toLowerCase() as 'pending' | 'success' | 'failed',
      };
    }

    // ── PIN verification §2.9 ────────────────────────────────────────────────
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException(`PIN locked until ${user.lockedUntil.toISOString()}.`);
    }
    if (!user.pinHash) {
      throw new ForbiddenException('PIN not set. Set a PIN before making payments.');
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

    if (user.pinFailCount > 0) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { pinFailCount: 0, lockedUntil: null },
      });
    }

    // ── Find Bills & Utilities expense §2.4 ─────────────────────────────────
    // System expense seeded with deterministic ID at account creation
    const billsExpenseId = `system-bills-&-utilities-${userId}`;
    const expense = await this.prisma.expense.findFirst({
      where: { id: billsExpenseId, userId },
    });
    if (!expense) throw new NotFoundException('Bills & Utilities expense not found.');
    if (expense.status === 'PAUSED') {
      throw new BadRequestException('This action is blocked because the Bills & Utilities expense is paused.');
    }

    // ── Ledger account ───────────────────────────────────────────────────────
    const expenseAccount = await this.prisma.ledgerAccount.findUnique({
      where: { type_referenceId: { type: 'expense', referenceId: billsExpenseId } },
    });
    if (!expenseAccount) throw new NotFoundException('Bills ledger account not found.');

    // ── Reserve the debit atomically, BEFORE calling the provider ────────────
    // Same fix as SpendService.initiateSpend: the balance/limit check and the
    // decrement used to be separate steps (pre-read `if`, then a decrement
    // after the provider call), which meant (a) two concurrent bill payments
    // could both pass a stale balance check and drive the balance negative,
    // and (b) a crash between the provider call and the DB write could send
    // money with no record of it. Folding the check into the UPDATE's WHERE
    // clause, and reserving BEFORE the provider call, closes both.
    let reservation: { id: string };
    try {
      reservation = await this.prisma.$transaction(async (db) => {
        const updated: number = await db.$executeRaw`
          UPDATE expenses
          SET balance_kobo = balance_kobo - ${input.amountKobo},
              spent_this_cycle_kobo = spent_this_cycle_kobo + ${input.amountKobo},
              spent_today_kobo = spent_today_kobo + ${input.amountKobo}
          WHERE id = ${billsExpenseId}
            AND balance_kobo >= ${input.amountKobo}
            AND (daily_limit_kobo IS NULL OR spent_today_kobo + ${input.amountKobo} <= daily_limit_kobo)
        `;

        if (updated === 0) {
          const current = await db.expense.findUnique({ where: { id: billsExpenseId } });
          if (!current) throw new NotFoundException('Bills & Utilities expense not found.');
          if (current.balanceKobo < input.amountKobo) {
            throw new BadRequestException(
              `This action is blocked because the Bills & Utilities balance (₦${(
                Number(current.balanceKobo) / 100
              ).toFixed(2)}) is insufficient.`,
            );
          }
          throw new BadRequestException(
            `This action is blocked because it exceeds the daily limit (₦${(
              Number(current.dailyLimitKobo ?? 0n) / 100
            ).toFixed(2)}).`,
          );
        }

        const ledgerTx = await db.ledgerTransaction.create({
          data: {
            userId,
            type: 'bill_payment',
            idempotencyKey: `ledger:${idempotencyKey}`,
            description: input.description,
          },
        });
        await db.ledgerEntry.create({
          data: {
            ledgerTransactionId: ledgerTx.id,
            accountId: expenseAccount.id,
            direction: 'DEBIT',
            amountKobo: input.amountKobo,
          },
        });

        return db.transaction.create({
          data: {
            userId,
            expenseId: billsExpenseId,
            type: 'BILL_PAYMENT',
            status: 'PENDING',
            amountKobo: input.amountKobo,
            description: input.description,
            recipientAccount: input.customerId,
            recipientName: input.customerName,
            providerRef: null,
            idempotencyKey,
          },
        });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const winner = await this.prisma.transaction.findUnique({ where: { idempotencyKey } });
        if (winner) {
          return {
            providerRef: winner.providerRef ?? idempotencyKey,
            status: winner.status.toLowerCase() as 'pending' | 'success' | 'failed',
          };
        }
      }
      throw err;
    }

    // ── Call provider now that the debit is safely reserved ─────────────────
    let providerResult: BillPaymentResult;
    try {
      providerResult = await this.bills.pay({
        category: input.category,
        billerCode: input.billerCode,
        customerId: input.customerId,
        amountKobo: input.amountKobo,
        planCode: input.planCode,
        description: input.description,
        reference: idempotencyKey,
      });
    } catch (err) {
      this.logger.error(
        `Bills provider call threw for reserved payment ${reservation.id}: ${(err as Error).message}`,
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
      await this.prisma.$transaction(async (db) => {
        await db.expense.update({
          where: { id: billsExpenseId },
          data: {
            balanceKobo: { increment: input.amountKobo },
            spentThisCycleKobo: { decrement: input.amountKobo },
            spentTodayKobo: { decrement: input.amountKobo },
          },
        });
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
            amountKobo: input.amountKobo,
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
        // Cashback and referral commission are secondary effects of a
        // successful payment, not part of the payment itself — a bug here
        // must never fail or roll back a bill payment that already
        // succeeded with the biller. Errors are logged, not thrown.
        try {
          await this.rewardsService.recordBillCashback(userId, reservation.id, input.amountKobo);
        } catch (err) {
          this.logger.error(`Bill cashback failed for ${reservation.id}: ${(err as Error).message}`);
        }
        try {
          await this.rewardsService.maybeRecordCommissionForTransaction(userId, input.amountKobo, reservation.id);
        } catch (err) {
          this.logger.error(`Referral commission failed for ${reservation.id}: ${(err as Error).message}`);
        }
      }
    }

    this.logger.log(
      `Bill payment ${idempotencyKey}: ₦${Number(input.amountKobo) / 100} for ${input.description} → ${input.customerId}`,
    );

    return providerResult;
  }
}
