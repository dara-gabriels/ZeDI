import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { SavingsService } from './savings.service';


// ── Helpers ───────────────────────────────────────────────────────────────────

const FUTURE = new Date(Date.now() + 86400_000 * 30); // 30 days from now
const PAST   = new Date(Date.now() - 86400_000);

function makePinService(valid = true) {
  return { verify: vi.fn().mockResolvedValue(valid) };
}

function makeTx(overrides: Record<string, unknown> = {}) {
  return {
    $executeRaw: vi.fn().mockResolvedValue(1), // 1 = atomic update applied (sufficient balance)
    wallet: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'w-1', unallocatedKobo: BigInt(100_000_00) }),
      update: vi.fn().mockResolvedValue({}),
    },
    savingsPlan: {
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({}),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    expense: {
      findUnique: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({ id: 'auto-exp-1' }),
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
  plan: unknown = null,
  wallet: unknown = { id: 'w-1', unallocatedKobo: BigInt(100_000_00) },
  user: unknown = { id: 'u-1', pinHash: '$argon2id$mock' },
) {
  const tx = makeTx();
  return {
    savingsPlan: {
      create: vi.fn().mockResolvedValue({ ...makePlan(), linkedExpense: null }),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(plan),
      findUniqueOrThrow: vi.fn().mockResolvedValue(plan),
      update: vi.fn().mockResolvedValue(plan),
    },
    wallet: {
      findUniqueOrThrow: vi.fn().mockResolvedValue(wallet),
    },
    user: {
      findUniqueOrThrow: vi.fn().mockResolvedValue(user),
    },
    expense: {
      findFirst: vi.fn().mockResolvedValue({ id: 'exp-1', name: 'Food' }),
    },
    // Simulates cancel()'s atomic UPDATE...RETURNING. Returns the plan's
    // current balanceKobo (as if it were just cleared to 0) when the plan
    // is ACTIVE/PAUSED, or an empty array (0 rows matched) otherwise —
    // mirroring what the real WHERE status IN ('ACTIVE','PAUSED') clause
    // would do in Postgres.
    $queryRaw: vi.fn().mockImplementation(async () => {
      const p = plan as { status?: string; balanceKobo?: bigint } | null;
      if (!p || p.status === 'MATURED' || p.status === 'CANCELLED') return [];
      return [{ balance_kobo: p.balanceKobo ?? BigInt(0) }];
    }),
    $transaction: vi.fn().mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx)),
    _tx: tx,
  };
}

function makePlan(overrides: Record<string, unknown> = {}) {
  return {
    id: 'plan-1',
    userId: 'u-1',
    name: 'Rent Reserve',
    targetKobo: BigInt(100_000_00),
    balanceKobo: BigInt(0),
    contributionAmountKobo: BigInt(10_000_00),
    contributionFreqDays: 30,
    linkedExpenseId: null,
    payoutToWallet: false,
    autoDestExpenseId: null,
    maturityDate: FUTURE,
    autoRenew: false,
    status: 'ACTIVE',
    nextContributionDate: FUTURE,
    lastContributedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    linkedExpense: null,
    ...overrides,
  };
}

function makeService(
  plan: unknown = makePlan(),
  pinValid = true,
  wallet: unknown = { id: 'w-1', unallocatedKobo: BigInt(100_000_00) },
) {
  const prisma = makePrisma(plan, wallet);
  const pinService = makePinService(pinValid);
  const service = new SavingsService(prisma as never, pinService as never);
  return { service, prisma, pinService };
}

// ── create ────────────────────────────────────────────────────────────────────

describe('SavingsService.create', () => {
  it('throws BadRequestException for past maturity date', async () => {
    const { service } = makeService();
    await expect(service.create('u-1', {
      name: 'X', targetKobo: BigInt(1000), contributionAmountKobo: BigInt(100),
      contributionFreqDays: 30, maturityDate: PAST, autoRenew: false,
    })).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException for zero target', async () => {
    const { service } = makeService();
    await expect(service.create('u-1', {
      name: 'X', targetKobo: BigInt(0), contributionAmountKobo: BigInt(100),
      contributionFreqDays: 30, maturityDate: FUTURE, autoRenew: false,
    })).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException for zero contribution', async () => {
    const { service } = makeService();
    await expect(service.create('u-1', {
      name: 'X', targetKobo: BigInt(1000), contributionAmountKobo: BigInt(0),
      contributionFreqDays: 30, maturityDate: FUTURE, autoRenew: false,
    })).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException for unknown linked expense', async () => {
    const { service, prisma } = makeService();
    prisma.expense.findFirst.mockResolvedValue(null);
    await expect(service.create('u-1', {
      name: 'X', targetKobo: BigInt(1000), contributionAmountKobo: BigInt(100),
      contributionFreqDays: 30, maturityDate: FUTURE, autoRenew: false,
      linkedExpenseId: 'nonexistent',
    })).rejects.toThrow(NotFoundException);
  });

  it('creates plan and returns DTO', async () => {
    const { service } = makeService();
    const result = await service.create('u-1', {
      name: 'Rent Reserve', targetKobo: BigInt(100_000_00),
      contributionAmountKobo: BigInt(10_000_00),
      contributionFreqDays: 30, maturityDate: FUTURE, autoRenew: false,
    });
    expect(result.name).toBe('Rent Reserve');
    expect(result.status).toBe('ACTIVE');
  });
});

// ── update ────────────────────────────────────────────────────────────────────

describe('SavingsService.update', () => {
  it('throws NotFoundException for unknown plan', async () => {
    const { service, prisma } = makeService();
    prisma.savingsPlan.findFirst.mockResolvedValue(null);
    await expect(service.update('u-1', 'bad-id', { name: 'New' })).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException on matured plan', async () => {
    const { service } = makeService(makePlan({ status: 'MATURED' }));
    await expect(service.update('u-1', 'plan-1', { name: 'New' })).rejects.toThrow(BadRequestException);
  });

  it('allows pausing an active plan', async () => {
    const { service, prisma } = makeService();
    prisma.savingsPlan.update.mockResolvedValue({ ...makePlan(), status: 'PAUSED', linkedExpense: null });
    const result = await service.update('u-1', 'plan-1', { status: 'PAUSED' });
    expect(result.status).toBe('PAUSED');
  });

  it('allows changing payoutToWallet after creation', async () => {
    const { service, prisma } = makeService();
    prisma.savingsPlan.update.mockResolvedValue({ ...makePlan(), payoutToWallet: true, linkedExpense: null });
    const result = await service.update('u-1', 'plan-1', { payoutToWallet: true });
    expect(result.payoutToWallet).toBe(true);
    expect(prisma.savingsPlan.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ payoutToWallet: true }) }),
    );
  });

  it('allows linking/relinking an expense after creation, validating it exists', async () => {
    const { service, prisma } = makeService();
    prisma.expense.findFirst.mockResolvedValue({ id: 'exp-2', name: 'Rent' });
    prisma.savingsPlan.update.mockResolvedValue({ ...makePlan(), linkedExpenseId: 'exp-2', linkedExpense: { name: 'Rent' } });
    const result = await service.update('u-1', 'plan-1', { linkedExpenseId: 'exp-2' });
    expect(result.linkedExpenseId).toBe('exp-2');
  });

  it('throws NotFoundException when linking to an expense that does not exist', async () => {
    const { service, prisma } = makeService();
    prisma.expense.findFirst.mockResolvedValue(null);
    await expect(service.update('u-1', 'plan-1', { linkedExpenseId: 'bad-exp' })).rejects.toThrow(NotFoundException);
  });
});

// ── contribute ────────────────────────────────────────────────────────────────

describe('SavingsService.contribute', () => {
  it('throws BadRequestException for zero amount', async () => {
    const { service } = makeService();
    await expect(service.contribute('u-1', 'plan-1', BigInt(0), '123456', 'key-1')).rejects.toThrow(BadRequestException);
  });

  it('throws UnauthorizedException on wrong PIN', async () => {
    const { service } = makeService(makePlan(), false);
    await expect(service.contribute('u-1', 'plan-1', BigInt(100), 'wrong', 'key-1')).rejects.toThrow(UnauthorizedException);
  });

  it('throws NotFoundException for unknown plan', async () => {
    const { service, prisma } = makeService();
    prisma.savingsPlan.findFirst.mockResolvedValue(null);
    await expect(service.contribute('u-1', 'bad', BigInt(100), '123456', 'key')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException for paused plan', async () => {
    const { service } = makeService(makePlan({ status: 'PAUSED' }));
    await expect(service.contribute('u-1', 'plan-1', BigInt(100), '123456', 'key')).rejects.toThrow(BadRequestException);
  });

  it('throws ForbiddenException when insufficient wallet balance', async () => {
    const { service, prisma } = makeService(makePlan());
    // executeRawResult 0 simulates the atomic UPDATE's WHERE clause
    // excluding the row — this is the real gate now, not the wallet
    // fixture's unallocatedKobo value directly.
    prisma._tx.$executeRaw = vi.fn().mockResolvedValue(0);
    await expect(service.contribute('u-1', 'plan-1', BigInt(1000), '123456', 'key')).rejects.toThrow(ForbiddenException);
  });

  it('regression: does not gate on the stale pre-read wallet balance (TOCTOU fix)', async () => {
    // Wallet fixture shows a large balance, but the atomic reservation
    // reports 0 rows affected — simulating a concurrent spend/contribution
    // that drained the balance between the read and the write.
    const { service, prisma } = makeService(makePlan(), true, { id: 'w-1', unallocatedKobo: BigInt(1_000_000_00) });
    prisma._tx.$executeRaw = vi.fn().mockResolvedValue(0);
    await expect(service.contribute('u-1', 'plan-1', BigInt(1000), '123456', 'key')).rejects.toThrow(ForbiddenException);
  });

  it('completes contribution and writes ledger', async () => {
    const { service, prisma } = makeService();
    // get() is called at end — mock list/findFirst to return updated plan
    prisma.savingsPlan.findFirst
      .mockResolvedValueOnce(makePlan()) // initial plan lookup
      .mockResolvedValue({ ...makePlan(), balanceKobo: BigInt(10_000_00), linkedExpense: null });
    const result = await service.contribute('u-1', 'plan-1', BigInt(10_000_00), '123456', 'idem-1');
    expect(result.balanceKobo).toBe(BigInt(10_000_00).toString());
  });
});

// ── cancel ────────────────────────────────────────────────────────────────────

describe('SavingsService.cancel', () => {
  it('throws UnauthorizedException on wrong PIN', async () => {
    const { service } = makeService(makePlan(), false);
    await expect(service.cancel('u-1', 'plan-1', 'wrong')).rejects.toThrow(UnauthorizedException);
  });

  it('throws BadRequestException if already cancelled', async () => {
    const { service } = makeService(makePlan({ status: 'CANCELLED' }));
    await expect(service.cancel('u-1', 'plan-1', '123456')).rejects.toThrow(BadRequestException);
  });

  it('refunds balance to wallet', async () => {
    const { service } = makeService(makePlan({ balanceKobo: BigInt(5000) }));
    const result = await service.cancel('u-1', 'plan-1', '123456');
    expect(result.refundedKobo).toBe('5000');
  });

  it('regression: refunds the atomically-read balance, not the stale pre-read one (fund-destruction fix)', async () => {
    // plan.balanceKobo (the pre-read) shows 5000, but the atomic
    // UPDATE...RETURNING reports 12000 — simulating a concurrent
    // contribute() that landed between the read and the atomic clear. The
    // fix must refund the real (atomically-read) amount, not the stale one.
    const { service, prisma } = makeService(makePlan({ balanceKobo: BigInt(5000) }));
    prisma.$queryRaw = vi.fn().mockResolvedValue([{ balance_kobo: BigInt(12_000) }]);
    const result = await service.cancel('u-1', 'plan-1', '123456');
    expect(result.refundedKobo).toBe('12000');
  });

  it('throws BadRequestException when a concurrent cancel already claimed the plan', async () => {
    // Simulates two concurrent cancel() calls: this one's atomic UPDATE
    // matches 0 rows because the other one already flipped status to
    // CANCELLED first.
    const { service, prisma } = makeService(makePlan());
    prisma.$queryRaw = vi.fn().mockResolvedValue([]);
    await expect(service.cancel('u-1', 'plan-1', '123456')).rejects.toThrow(BadRequestException);
  });
});

// ── matureAllDuePlans ─────────────────────────────────────────────────────────

describe('SavingsService.matureAllDuePlans', () => {
  it('returns zero when no plans are due', async () => {
    const { service, prisma } = makeService();
    prisma.savingsPlan.findMany.mockResolvedValue([]);
    const result = await service.matureAllDuePlans();
    expect(result.matured).toBe(0);
  });
});

// ── maturePlan (routing) ────────────────────────────────────────────────────

describe('SavingsService.maturePlan', () => {
  it('routes to the linked expense when linkedExpenseId is set', async () => {
    const plan = makePlan({ balanceKobo: BigInt(20_000_00), linkedExpenseId: 'exp-1', payoutToWallet: true });
    const { service, prisma } = makeService(plan);
    await service.maturePlan('plan-1');
    // linkedExpenseId wins even though payoutToWallet is also true.
    expect(prisma._tx.expense.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'exp-1' } }),
    );
    expect(prisma._tx.wallet.update).not.toHaveBeenCalled();
  });

  it('routes to wallet.unallocatedKobo when payoutToWallet is true and no expense is linked', async () => {
    const plan = makePlan({ balanceKobo: BigInt(15_000_00), linkedExpenseId: null, payoutToWallet: true });
    const { service, prisma } = makeService(plan);
    await service.maturePlan('plan-1');
    expect(prisma._tx.wallet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u-1' },
        data: { unallocatedKobo: { increment: BigInt(15_000_00) } },
      }),
    );
    expect(prisma._tx.expense.update).not.toHaveBeenCalled();
  });

  it('auto-creates a destination expense by default (payoutToWallet false, no link)', async () => {
    const plan = makePlan({ balanceKobo: BigInt(10_000_00), linkedExpenseId: null, payoutToWallet: false });
    const { service, prisma } = makeService(plan);
    await service.maturePlan('plan-1');
    expect(prisma._tx.expense.create).toHaveBeenCalled();
    expect(prisma._tx.wallet.update).not.toHaveBeenCalled();
  });

  it('does nothing and marks MATURED when balance is already zero', async () => {
    const plan = makePlan({ balanceKobo: BigInt(0) });
    const { service, prisma } = makeService(plan);
    const renewed = await service.maturePlan('plan-1');
    expect(renewed).toBe(false);
    expect(prisma.savingsPlan.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'MATURED' } }),
    );
  });
});
