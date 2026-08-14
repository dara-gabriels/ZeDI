import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { CashbackEventType } from '@prisma/client';

// Use string constants so tests work before prisma generate runs
const CASHBACK_TYPE = {
  BILL_CASHBACK: 'BILL_CASHBACK' as CashbackEventType,
  REFERRAL_COMMISSION: 'REFERRAL_COMMISSION' as CashbackEventType,
};

const BILL_CASHBACK_PCT = 0.05; // 5%
const BILL_CASHBACK_CAP_KOBO = BigInt(50_000); // ₦500/month max
const REFERRAL_COMMISSION_PCT = 0.005; // 0.5%
const REFERRAL_WINDOW_DAYS = 365;

export interface RewardsStats {
  code: string | null;
  usageCount: number;
  totalEarnedKobo: string;
  unredeemedKobo: string;
  cashbackEvents: CashbackEventDto[];
}

export interface CashbackEventDto {
  id: string;
  transactionId: string | null;
  amountKobo: string;
  type: CashbackEventType;
  redeemed: boolean;
  createdAt: string;
}

@Injectable()
export class RewardsService {
  private readonly logger = new Logger(RewardsService.name);

  constructor(private prisma: PrismaService) {}

  // ── Referral Code ───────────────────────────────────────────────────────────

  async getOrCreateCode(userId: string): Promise<{ code: string; usageCount: number }> {
    let referralCode = await this.prisma.referralCode.findUnique({
      where: { userId },
    });

    if (!referralCode) {
      const code = this.generateReferralCode();
      referralCode = await this.prisma.referralCode.create({
        data: { userId, code },
      });
      this.logger.log(`Created referral code ${code} for user ${userId}`);
    }

    return { code: referralCode.code, usageCount: referralCode.usageCount };
  }

  async applyReferralCode(userId: string, code: string): Promise<void> {
    // Cannot apply own code
    const ownCode = await this.prisma.referralCode.findUnique({
      where: { userId },
    });
    if (ownCode && ownCode.code === code) {
      throw new BadRequestException('Cannot use your own referral code.');
    }

    // Check if user already has a referral
    const existing = await this.prisma.referralUse.findUnique({
      where: { referredUserId: userId },
    });
    if (existing) {
      throw new BadRequestException('Referral already applied for this account.');
    }

    // Find the referrer's code
    const referrerCode = await this.prisma.referralCode.findUnique({
      where: { code },
      include: { user: { select: { id: true } } },
    });
    if (!referrerCode) {
      throw new NotFoundException('Invalid referral code.');
    }

    // Cannot refer yourself (double check by code owner)
    if (referrerCode.userId === userId) {
      throw new BadRequestException('Cannot use your own referral code.');
    }

    const commissionWindowEndsAt = new Date();
    commissionWindowEndsAt.setDate(commissionWindowEndsAt.getDate() + REFERRAL_WINDOW_DAYS);

    await this.prisma.$transaction(async (tx) => {
      await tx.referralUse.create({
        data: {
          codeId: referrerCode.id,
          referrerId: referrerCode.userId,
          referredUserId: userId,
          commissionWindowEndsAt,
        },
      });

      await tx.referralCode.update({
        where: { id: referrerCode.id },
        data: { usageCount: { increment: 1 } },
      });
    });

    this.logger.log(`User ${userId} applied referral code ${code} from ${referrerCode.userId}`);
  }

  // ── Bill Cashback ───────────────────────────────────────────────────────────

  async recordBillCashback(
    userId: string,
    transactionId: string,
    billAmountKobo: bigint,
  ): Promise<void> {
    // Check if already has cashback for this transaction
    const existing = await this.prisma.cashbackEvent.findUnique({
      where: { transactionId },
    });
    if (existing) {
      this.logger.warn(`Cashback already recorded for transaction ${transactionId}`);
      return;
    }

    // Calculate cashback (5% of bill amount)
    const cashbackAmount = BigInt(Math.floor(Number(billAmountKobo) * BILL_CASHBACK_PCT));

    // Check monthly cap
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const monthCashback = await this.prisma.cashbackEvent.aggregate({
      where: {
        userId,
        type: CASHBACK_TYPE.BILL_CASHBACK,
        createdAt: { gte: monthStart },
      },
      _sum: { amountKobo: true },
    });

    const alreadyEarned = monthCashback._sum.amountKobo ?? BigInt(0);
    const remainingCap = BILL_CASHBACK_CAP_KOBO - alreadyEarned;

    if (remainingCap <= BigInt(0)) {
      this.logger.log(`User ${userId} hit monthly cashback cap`);
      return;
    }

    const finalCashback = cashbackAmount > remainingCap ? remainingCap : cashbackAmount;

    await this.prisma.cashbackEvent.create({
      data: {
        userId,
        transactionId,
        amountKobo: finalCashback,
        type: CASHBACK_TYPE.BILL_CASHBACK,
      },
    });

    this.logger.log(`Recorded ${finalCashback} kobo bill cashback for user ${userId}`);
  }

  // ── Referral Commission ───────────────────────────────────────────────────────

  /**
   * Call this from any completed money-movement flow (bill payment, spend)
   * for the SPENDING user. Looks up whether they were referred and, if so,
   * routes to recordReferralCommission for their referrer. No-ops silently
   * if the user wasn't referred or the commission window has passed —
   * callers don't need to know referral internals to use this.
   */
  async maybeRecordCommissionForTransaction(
    referredUserId: string,
    txAmountKobo: bigint,
    transactionId: string,
  ): Promise<void> {
    const referralUse = await this.prisma.referralUse.findUnique({
      where: { referredUserId },
    });
    if (!referralUse) return;
    await this.recordReferralCommission(referralUse.referrerId, referredUserId, txAmountKobo, transactionId);
  }

  async recordReferralCommission(
    referrerId: string,
    referredUserId: string,
    txAmountKobo: bigint,
    transactionId: string,
  ): Promise<void> {
    // Idempotency — same pattern as recordBillCashback. transactionId is
    // @unique-but-nullable on CashbackEvent; passing the real underlying
    // transaction id here (instead of always null, as before) means a
    // retried call for the same transaction is a safe no-op instead of a
    // silent double-credit.
    const existingForTx = await this.prisma.cashbackEvent.findUnique({
      where: { transactionId },
    });
    if (existingForTx) {
      this.logger.warn(`Commission already recorded for transaction ${transactionId}`);
      return;
    }
    // Find the referral use record
    const referralUse = await this.prisma.referralUse.findUnique({
      where: { referredUserId },
    });
    if (!referralUse) {
      this.logger.warn(`No referral record for user ${referredUserId}`);
      return;
    }

    // Check if still within window
    if (new Date() > referralUse.commissionWindowEndsAt) {
      this.logger.log(`Commission window expired for referral of ${referredUserId}`);
      return;
    }

    // Calculate commission (0.5% of transaction)
    const commission = BigInt(Math.floor(Number(txAmountKobo) * REFERRAL_COMMISSION_PCT));
    if (commission <= BigInt(0)) {
      return;
    }

    // Create cashback event
    await this.prisma.cashbackEvent.create({
      data: {
        userId: referrerId,
        transactionId,
        amountKobo: commission,
        type: CASHBACK_TYPE.REFERRAL_COMMISSION,
      },
    });

    // Update total earned in referral use
    await this.prisma.referralUse.update({
      where: { id: referralUse.id },
      data: {
        totalCommissionEarnedKobo: { increment: commission },
      },
    });

    this.logger.log(`Recorded ${commission} kobo commission for referrer ${referrerId}`);
  }

  // ── Redemption ────────────────────────────────────────────────────────────────

  async getUnredeemedBalance(userId: string): Promise<bigint> {
    const result = await this.prisma.cashbackEvent.aggregate({
      where: {
        userId,
        redeemedAt: null,
      },
      _sum: { amountKobo: true },
    });

    return result._sum.amountKobo ?? BigInt(0);
  }

  async redeem(userId: string): Promise<{ redeemedKobo: string }> {
    const hasAny = await this.prisma.cashbackEvent.findFirst({
      where: { userId, redeemedAt: null },
      select: { id: true },
    });
    if (!hasAny) {
      throw new BadRequestException('No cashback to redeem.');
    }

    // The original implementation read the unredeemed events and summed
    // them BEFORE the transaction, then unconditionally marked ALL
    // currently-null-redeemedAt events as redeemed inside the transaction.
    // If a new cashback event (from a bill payment completing concurrently)
    // was created in that window, it would get swept into the `updateMany`
    // and marked redeemed WITHOUT its amount ever being included in
    // `totalAmount` — silently destroying that cashback. Fix: mark first
    // (stamping a specific timestamp), then sum exactly the rows that got
    // that timestamp, both inside the same transaction. Any event created
    // after the updateMany runs simply won't have been touched by it, so it
    // can't be swept up by the aggregate that follows.
    const redeemedAmount = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const { count } = await tx.cashbackEvent.updateMany({
        where: { userId, redeemedAt: null },
        data: { redeemedAt: now },
      });
      if (count === 0) return BigInt(0);

      const sum = await tx.cashbackEvent.aggregate({
        where: { userId, redeemedAt: now },
        _sum: { amountKobo: true },
      });
      const totalAmount = sum._sum.amountKobo ?? BigInt(0);

      const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId } });
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { unallocatedKobo: { increment: totalAmount } },
      });

      await this.writeLedgerPair(tx, userId, {
        idempotencyKey: `redeem_${userId}_${now.getTime()}`,
        description: 'Redeemed cashback rewards',
        type: 'cashback_redeem',
        debitType: 'external',
        debitRefId: 'cashback_pool',
        creditType: 'wallet_unallocated',
        creditRefId: wallet.id,
        amountKobo: totalAmount,
      });

      return totalAmount;
    });

    this.logger.log(`User ${userId} redeemed ${redeemedAmount} kobo in cashback`);
    return { redeemedKobo: redeemedAmount.toString() };
  }

  // ── Stats ──────────────────────────────────────────────────────────────────────

  async getStats(userId: string): Promise<RewardsStats> {
    const [codeRecord, events, totalEarnedAgg] = await Promise.all([
      this.prisma.referralCode.findUnique({
        where: { userId },
      }),
      this.prisma.cashbackEvent.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.cashbackEvent.aggregate({
        where: { userId },
        _sum: { amountKobo: true },
      }),
    ]);

    const unredeemedEvents = events.filter((e) => !e.redeemedAt);
    const totalEarned = totalEarnedAgg._sum.amountKobo ?? BigInt(0);
    const unredeemed = unredeemedEvents.reduce((sum, e) => sum + e.amountKobo, BigInt(0));

    return {
      code: codeRecord?.code ?? null,
      usageCount: codeRecord?.usageCount ?? 0,
      totalEarnedKobo: totalEarned.toString(),
      unredeemedKobo: unredeemed.toString(),
      cashbackEvents: events.map((e) => this.toEventDto(e)),
    };
  }

  // ── Helpers ────────────────────────────────────────────────────────────────────

  private generateReferralCode(): string {
    // Generate a 8-character alphanumeric code (excluding confusing chars)
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = '';
    for (let i = 0; i < 8; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  private toEventDto(event: {
    id: string;
    transactionId: string | null;
    amountKobo: bigint;
    type: CashbackEventType;
    redeemedAt: Date | null;
    createdAt: Date;
  }): CashbackEventDto {
    return {
      id: event.id,
      transactionId: event.transactionId,
      amountKobo: event.amountKobo.toString(),
      type: event.type,
      redeemed: event.redeemedAt !== null,
      createdAt: event.createdAt.toISOString(),
    };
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
}
