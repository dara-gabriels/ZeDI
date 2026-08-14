import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { RewardsService } from './rewards.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeTx(overrides: Record<string, unknown> = {}) {
  return {
    wallet: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'w-1', unallocatedKobo: BigInt(100_000_00) }),
      update: vi.fn().mockResolvedValue({}),
    },
    cashbackEvent: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'cb-1' }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      aggregate: vi.fn().mockResolvedValue({ _sum: { amountKobo: BigInt(7500) } }),
    },
    referralCode: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'rc-1', code: 'ABCDEF12', usageCount: 0 }),
      update: vi.fn().mockResolvedValue({}),
    },
    referralUse: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'ru-1' }),
      update: vi.fn().mockResolvedValue({}),
    },
    ledgerAccount: {
      upsert: vi.fn().mockResolvedValue({ id: 'acc-1' }),
    },
    ledgerTransaction: {
      create: vi.fn().mockResolvedValue({ id: 'ltx-1' }),
    },
    ledgerEntry: {
      createMany: vi.fn().mockResolvedValue({}),
    },
    ...overrides,
  };
}

function makePrisma(
  referralCode: unknown = null,
  referralUse: unknown = null,
  cashbackEvents: unknown = [],
  wallet: unknown = { id: 'w-1', unallocatedKobo: BigInt(100_000_00) },
) {
  const tx = makeTx();
  return {
    referralCode: {
      findUnique: vi.fn().mockResolvedValue(referralCode),
      create: vi.fn().mockResolvedValue(referralCode ?? { id: 'rc-1', code: 'ABCDEF12', usageCount: 0, userId: 'u-1' }),
      update: vi.fn().mockResolvedValue({}),
    },
    referralUse: {
      findUnique: vi.fn().mockResolvedValue(referralUse),
      create: vi.fn().mockResolvedValue({ id: 'ru-1' }),
      update: vi.fn().mockResolvedValue({}),
    },
    cashbackEvent: {
      findMany: vi.fn().mockResolvedValue(cashbackEvents),
      findFirst: vi.fn().mockResolvedValue(
        Array.isArray(cashbackEvents) && cashbackEvents.length > 0 ? cashbackEvents[0] : null,
      ),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'cb-1' }),
      updateMany: vi.fn().mockResolvedValue({ count: Array.isArray(cashbackEvents) ? cashbackEvents.length : 0 }),
      aggregate: vi.fn().mockResolvedValue({ _sum: { amountKobo: BigInt(5000) } }),
    },
    wallet: {
      findUniqueOrThrow: vi.fn().mockResolvedValue(wallet),
      update: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn().mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx)),
    _tx: tx,
  };
}

function makeService(
  referralCode: unknown = null,
  referralUse: unknown = null,
  cashbackEvents: unknown = [],
  wallet: unknown = { id: 'w-1', unallocatedKobo: BigInt(100_000_00) },
) {
  const prisma = makePrisma(referralCode, referralUse, cashbackEvents, wallet);
  const service = new RewardsService(prisma as never);
  return { service, prisma };
}

function makeReferralCode(overrides: Record<string, unknown> = {}) {
  return {
    id: 'rc-1',
    userId: 'u-1',
    code: 'ABCDEF12',
    usageCount: 2,
    createdAt: new Date(),
    ...overrides,
  };
}

function makeCashbackEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cb-1',
    userId: 'u-1',
    transactionId: 'tx-1',
    amountKobo: BigInt(2500),
    type: 'BILL_CASHBACK',
    redeemedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

// ── getOrCreateCode ───────────────────────────────────────────────────────────

describe('RewardsService.getOrCreateCode', () => {
  it('returns existing code if present', async () => {
    const code = makeReferralCode({ code: 'EXISTS1', usageCount: 5 });
    const { service, prisma } = makeService();
    prisma.referralCode.findUnique.mockResolvedValue(code);

    const result = await service.getOrCreateCode('u-1');
    expect(result.code).toBe('EXISTS1');
    expect(result.usageCount).toBe(5);
    expect(prisma.referralCode.create).not.toHaveBeenCalled();
  });

  it('creates new code if not present', async () => {
    const { service, prisma } = makeService();
    prisma.referralCode.findUnique.mockResolvedValue(null);
    prisma.referralCode.create.mockResolvedValue({ id: 'rc-new', code: 'NEWCODE1', usageCount: 0 });

    const result = await service.getOrCreateCode('u-1');
    expect(result.code).toHaveLength(8);
    expect(prisma.referralCode.create).toHaveBeenCalled();
  });
});

// ── applyReferralCode ───────────────────────────────────────────────────────────

describe('RewardsService.applyReferralCode', () => {
  it('throws BadRequestException for own code', async () => {
    const { service, prisma } = makeService();
    prisma.referralCode.findUnique.mockResolvedValue(makeReferralCode({ userId: 'u-1' }));

    await expect(service.applyReferralCode('u-1', 'ABCDEF12')).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException if already has referral', async () => {
    const { service, prisma } = makeService();
    prisma.referralCode.findUnique.mockResolvedValue(makeReferralCode({ userId: 'u-other' }));
    prisma.referralUse.findUnique.mockResolvedValue({ id: 'ru-1', referredUserId: 'u-1' });

    await expect(service.applyReferralCode('u-1', 'ABCDEF12')).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException for invalid code', async () => {
    const { service, prisma } = makeService();
    prisma.referralCode.findUnique.mockResolvedValue(null);

    await expect(service.applyReferralCode('u-1', 'INVALID1')).rejects.toThrow(NotFoundException);
  });

  it('applies referral code successfully', async () => {
    const referrerCode = makeReferralCode({ id: 'rc-ref', userId: 'u-referrer' });
    const { service, prisma } = makeService();
    // First call: own-code check (user u-1 has no code), second call: find referrer's code
    prisma.referralCode.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(referrerCode);
    prisma.referralUse.findUnique.mockResolvedValue(null);

    await service.applyReferralCode('u-1', 'ABCDEF12');
    // referralUse.create and referralCode.update run inside $transaction callback (tx)
    expect((prisma as any)._tx.referralUse.create).toHaveBeenCalled();
    expect((prisma as any)._tx.referralCode.update).toHaveBeenCalledWith({
      where: { id: 'rc-ref' },
      data: { usageCount: { increment: 1 } },
    });
  });
});

// ── recordBillCashback ────────────────────────────────────────────────────────

describe('RewardsService.recordBillCashback', () => {
  it('skips if cashback already exists for transaction', async () => {
    const { service, prisma } = makeService();
    prisma.cashbackEvent.findUnique.mockResolvedValue(makeCashbackEvent());

    await service.recordBillCashback('u-1', 'tx-1', BigInt(10_000_00));
    expect(prisma.cashbackEvent.create).not.toHaveBeenCalled();
  });

  it('creates 5% cashback capped at 50000 kobo', async () => {
    const { service, prisma } = makeService();
    prisma.cashbackEvent.findUnique.mockResolvedValue(null);
    prisma.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: BigInt(0) } });

    await service.recordBillCashback('u-1', 'tx-1', BigInt(10_000_00)); // ₦10,000
    expect(prisma.cashbackEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'u-1',
          transactionId: 'tx-1',
          amountKobo: BigInt(50_000), // 5% of 10,000 = 500 = 50,000 kobo
          type: 'BILL_CASHBACK',
        }),
      }),
    );
  });

  it('respects monthly cap', async () => {
    const { service, prisma } = makeService();
    prisma.cashbackEvent.findUnique.mockResolvedValue(null);
    // Already earned 40,000 kobo this month
    prisma.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: BigInt(40_000) } });

    await service.recordBillCashback('u-1', 'tx-1', BigInt(10_000_00)); // Would be 50,000 kobo
    expect(prisma.cashbackEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amountKobo: BigInt(10_000), // Capped at remaining 10,000 kobo
        }),
      }),
    );
  });

  it('skips when monthly cap already reached', async () => {
    const { service, prisma } = makeService();
    prisma.cashbackEvent.findUnique.mockResolvedValue(null);
    // Already earned 50,000 kobo this month (at cap)
    prisma.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: BigInt(50_000) } });

    await service.recordBillCashback('u-1', 'tx-1', BigInt(10_000_00));
    expect(prisma.cashbackEvent.create).not.toHaveBeenCalled();
  });
});

// ── recordReferralCommission ──────────────────────────────────────────────────

describe('RewardsService.recordReferralCommission', () => {
  it('does nothing if no referral record exists', async () => {
    const { service, prisma } = makeService();
    prisma.referralUse.findUnique.mockResolvedValue(null);

    await service.recordReferralCommission('u-ref', 'u-1', BigInt(10_000_00), 'tx-1');
    expect(prisma.cashbackEvent.create).not.toHaveBeenCalled();
  });

  it('does nothing if commission window expired', async () => {
    const { service, prisma } = makeService();
    const pastDate = new Date(Date.now() - 86400_000 * 400); // 400 days ago
    prisma.referralUse.findUnique.mockResolvedValue({
      id: 'ru-1',
      commissionWindowEndsAt: pastDate,
    });

    await service.recordReferralCommission('u-ref', 'u-1', BigInt(10_000_00), 'tx-1');
    expect(prisma.cashbackEvent.create).not.toHaveBeenCalled();
  });

  it('does nothing if a commission was already recorded for this transaction', async () => {
    const { service, prisma } = makeService();
    prisma.cashbackEvent.findUnique.mockResolvedValue({ id: 'cb-existing', transactionId: 'tx-1' });

    await service.recordReferralCommission('u-ref', 'u-1', BigInt(10_000_00), 'tx-1');
    expect(prisma.cashbackEvent.create).not.toHaveBeenCalled();
    expect(prisma.referralUse.findUnique).not.toHaveBeenCalled();
  });

  it('creates 0.5% commission within window', async () => {
    const futureDate = new Date(Date.now() + 86400_000 * 100); // 100 days in future
    const { service, prisma } = makeService();
    prisma.referralUse.findUnique.mockResolvedValue({
      id: 'ru-1',
      commissionWindowEndsAt: futureDate,
      totalCommissionEarnedKobo: BigInt(0),
    });

    await service.recordReferralCommission('u-ref', 'u-1', BigInt(10_000_00), 'tx-1'); // ₦10,000
    expect(prisma.cashbackEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'u-ref',
          amountKobo: BigInt(5000), // 0.5% of 10,000 = 50 = 5,000 kobo
          type: 'REFERRAL_COMMISSION',
          transactionId: 'tx-1',
        }),
      }),
    );
    expect(prisma.referralUse.update).toHaveBeenCalled();
  });
});

// ── maybeRecordCommissionForTransaction ─────────────────────────────────────────

describe('RewardsService.maybeRecordCommissionForTransaction', () => {
  it('no-ops when the spending user was never referred', async () => {
    const { service, prisma } = makeService();
    prisma.referralUse.findUnique.mockResolvedValue(null);
    await service.maybeRecordCommissionForTransaction('u-1', BigInt(10_000_00), 'tx-1');
    expect(prisma.cashbackEvent.create).not.toHaveBeenCalled();
  });

  it('records commission for the referrer when the spending user was referred', async () => {
    const futureDate = new Date(Date.now() + 86400_000 * 100);
    const { service, prisma } = makeService();
    prisma.referralUse.findUnique.mockResolvedValue({
      id: 'ru-1',
      referrerId: 'u-ref',
      commissionWindowEndsAt: futureDate,
      totalCommissionEarnedKobo: BigInt(0),
    });
    await service.maybeRecordCommissionForTransaction('u-1', BigInt(10_000_00), 'tx-1');
    expect(prisma.cashbackEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ userId: 'u-ref', transactionId: 'tx-1' }) }),
    );
  });
});

// ── getUnredeemedBalance ───────────────────────────────────────────────────────

describe('RewardsService.getUnredeemedBalance', () => {
  it('returns zero when no unredeemed events', async () => {
    const { service, prisma } = makeService();
    prisma.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: null } });

    const result = await service.getUnredeemedBalance('u-1');
    expect(result).toBe(BigInt(0));
  });

  it('returns sum of unredeemed events', async () => {
    const { service, prisma } = makeService();
    prisma.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: BigInt(12_500) } });

    const result = await service.getUnredeemedBalance('u-1');
    expect(result).toBe(BigInt(12_500));
  });
});

// ── redeem ───────────────────────────────────────────────────────────────────────

describe('RewardsService.redeem', () => {
  it('throws BadRequestException when no cashback to redeem', async () => {
    const { service, prisma } = makeService();
    prisma.cashbackEvent.findFirst.mockResolvedValue(null);

    await expect(service.redeem('u-1')).rejects.toThrow(BadRequestException);
  });

  it('redeems all unredeemed cashback to wallet', async () => {
    const events = [
      makeCashbackEvent({ id: 'cb-1', amountKobo: BigInt(2500) }),
      makeCashbackEvent({ id: 'cb-2', amountKobo: BigInt(5000) }),
    ];
    const { service, prisma } = makeService(null, null, events);
    (prisma as any)._tx.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: BigInt(7500) } });

    const result = await service.redeem('u-1');
    expect(result.redeemedKobo).toBe('7500');
    // wallet.update, cashbackEvent.updateMany, AND the aggregate that sums
    // exactly what updateMany just touched all run inside the $transaction
    // callback (tx) — this ordering (mark first, then sum) is the fix for
    // the race where a concurrently-created cashback event could otherwise
    // be swept into updateMany without its amount being credited.
    expect((prisma as any)._tx.wallet.update).toHaveBeenCalled();
    expect((prisma as any)._tx.cashbackEvent.updateMany).toHaveBeenCalled();
    expect((prisma as any)._tx.cashbackEvent.aggregate).toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('regression: only sums events actually marked in this redemption, not a stale pre-read total', async () => {
    // Even if the outer findFirst/findMany fixtures suggest a certain set of
    // events, the amount actually credited comes from the tx-scoped
    // aggregate keyed to the exact timestamp updateMany just stamped — this
    // test pins that behavior so it can't regress back to a pre-transaction sum.
    const events = [makeCashbackEvent({ id: 'cb-1', amountKobo: BigInt(2500) })];
    const { service, prisma } = makeService(null, null, events);
    (prisma as any)._tx.cashbackEvent.updateMany.mockResolvedValue({ count: 3 });
    (prisma as any)._tx.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: BigInt(9_999) } });

    const result = await service.redeem('u-1');
    expect(result.redeemedKobo).toBe('9999');
  });
});

// ── getStats ────────────────────────────────────────────────────────────────────

describe('RewardsService.getStats', () => {
  it('returns stats with null code if not created', async () => {
    const { service, prisma } = makeService();
    prisma.referralCode.findUnique.mockResolvedValue(null);
    prisma.cashbackEvent.findMany.mockResolvedValue([]);
    prisma.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: BigInt(0) } });

    const result = await service.getStats('u-1');
    expect(result.code).toBeNull();
    expect(result.usageCount).toBe(0);
    expect(result.totalEarnedKobo).toBe('0');
    expect(result.unredeemedKobo).toBe('0');
  });

  it('returns full stats with code and events', async () => {
    const code = makeReferralCode({ code: 'MYCODE12', usageCount: 5 });
    const events = [
      makeCashbackEvent({ id: 'cb-1', amountKobo: BigInt(2500), redeemedAt: new Date() }),
      makeCashbackEvent({ id: 'cb-2', amountKobo: BigInt(5000), redeemedAt: null }),
    ];
    const { service, prisma } = makeService(code, null, events);
    prisma.referralCode.findUnique.mockResolvedValue(code);
    prisma.cashbackEvent.aggregate.mockResolvedValue({ _sum: { amountKobo: BigInt(7500) } });

    const result = await service.getStats('u-1');
    expect(result.code).toBe('MYCODE12');
    expect(result.usageCount).toBe(5);
    expect(result.totalEarnedKobo).toBe('7500');
    expect(result.unredeemedKobo).toBe('5000');
    expect(result.cashbackEvents).toHaveLength(2);
  });
});
