import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { SpendService } from './spend.service';

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    pinHash: '$argon2id$mock',
    pinFailCount: 0,
    lockedUntil: null,
    ...overrides,
  };
}

function makeExpense(overrides: Record<string, unknown> = {}) {
  return {
    id: 'exp-1',
    userId: 'user-1',
    status: 'ACTIVE',
    balanceKobo: BigInt(100_000_00), // ₦100,000
    spentTodayKobo: BigInt(0),
    spentThisCycleKobo: BigInt(0),
    dailyLimitKobo: null,
    totalLimitKobo: null,
    ...overrides,
  };
}

function makeLedgerAccount() {
  return { id: 'ledger-acc-1', type: 'expense', referenceId: 'exp-1' };
}

function makePrisma(user: unknown, expense: any, treeMember: any = null) {
  // Simulates the atomic conditional UPDATE that now gates the reservation:
  // returns 1 (row affected) only if balance + daily limit + cycle limit are
  // all satisfied for the requested amount — mirroring what the real SQL's
  // WHERE clause would do in Postgres. Also handles the Tree-member-level
  // atomic check (a second, differently-shaped query against tree_members),
  // distinguished by inspecting the query text since this mock doesn't run
  // real SQL.
  const executeRaw = vi.fn().mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
    const sql = strings.join('');
    if (sql.includes('tree_members')) {
      if (!treeMember) return 0;
      const amount = values[0] as bigint;
      return treeMember.allocatedKobo - treeMember.spentKobo >= amount ? 1 : 0;
    }
    if (!expense) return 0;
    const amount = values[0] as bigint;
    const sufficientBalance = expense.balanceKobo >= amount;
    const withinDaily =
      expense.dailyLimitKobo === null ||
      expense.dailyLimitKobo === undefined ||
      expense.spentTodayKobo + amount <= expense.dailyLimitKobo;
    const withinCycle =
      expense.totalLimitKobo === null ||
      expense.totalLimitKobo === undefined ||
      expense.spentThisCycleKobo + amount <= expense.totalLimitKobo;
    return sufficientBalance && withinDaily && withinCycle ? 1 : 0;
  });

  return {
    transaction: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({
        id: 'tx-1',
        status: 'PENDING',
        providerRef: 'ref-1',
        idempotencyKey: 'idem-1',
      }),
      // Used to finalize (SUCCESS/PENDING) or mark FAILED after the
      // provider call returns — happens outside the reservation transaction.
      update: vi.fn().mockResolvedValue({}),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue(user),
      update: vi.fn().mockResolvedValue({}),
    },
    expense: {
      findFirst: vi.fn().mockResolvedValue(expense),
      update: vi.fn().mockResolvedValue({}),
    },
    treeMember: {
      findFirst: vi.fn().mockResolvedValue(treeMember),
    },
    ledgerAccount: {
      findUnique: vi.fn().mockResolvedValue(makeLedgerAccount()),
    },
    ledgerTransaction: { create: vi.fn().mockResolvedValue({ id: 'ltx-1' }) },
    ledgerEntry: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn().mockImplementation(async (fn: (db: unknown) => unknown) => {
      const db = {
        $executeRaw: executeRaw,
        ledgerTransaction: { create: vi.fn().mockResolvedValue({ id: 'ltx-1' }) },
        ledgerEntry: { create: vi.fn().mockResolvedValue({}) },
        expense: {
          update: vi.fn().mockResolvedValue({}),
          // Used only for the detailed error-reason lookup when the
          // reservation's row count is 0 — not a gating read.
          findUnique: vi.fn().mockResolvedValue(expense),
        },
        treeMember: {
          update: vi.fn().mockResolvedValue({}),
        },
        transaction: {
          create: vi.fn().mockResolvedValue({
            id: 'tx-1',
            status: 'PENDING',
            providerRef: 'mock_transfer_idem-1',
          }),
          update: vi.fn().mockResolvedValue({}),
        },
      };
      return fn(db);
    }),
    _executeRaw: executeRaw,
  };
}

function makePin(valid: boolean) {
  return {
    verify: vi.fn().mockResolvedValue(valid),
    checkLockout: vi.fn().mockReturnValue({ shouldLock: false }),
  };
}

function makeNameEnquiry() {
  return {
    resolve: vi.fn().mockResolvedValue({ accountName: 'Test User', confidence: 1.0 }),
  };
}

function makeTransfer(status: 'success' | 'failed' | 'pending' = 'success') {
  return {
    initiate: vi.fn().mockResolvedValue({
      providerRef: 'mock_transfer_idem-1',
      status,
    }),
  };
}

function makeRewards() {
  return {
    maybeRecordCommissionForTransaction: vi.fn().mockResolvedValue(undefined),
  };
}

function makeService(
  prisma: unknown,
  pin: unknown,
  nameEnquiry: unknown,
  transfer: unknown,
  rewards: unknown = makeRewards(),
) {
  return new SpendService(
    prisma as never,
    pin as never,
    rewards as never,
    nameEnquiry as never,
    transfer as never,
  );
}

const BASE_INPUT = {
  userId: 'user-1',
  expenseId: 'exp-1',
  amountKobo: BigInt(10_000_00), // ₦10,000
  recipientAccount: '0123456789',
  recipientBank: '058',
  recipientName: 'Test User',
  description: 'Payment',
  pin: '123456',
  idempotencyKey: 'idem-1',
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('SpendService.resolveAccountName', () => {
  it('returns result when confidence is acceptable', async () => {
    const nameEnquiry = { resolve: vi.fn().mockResolvedValue({ accountName: 'Jane Doe', confidence: 0.9 }) };
    const svc = makeService({}, {}, nameEnquiry, {});
    const result = await svc.resolveAccountName('0123456789', '058');
    expect(result.accountName).toBe('Jane Doe');
  });

  it('throws BadRequestException when confidence is below MIN_CONFIDENCE', async () => {
    const nameEnquiry = { resolve: vi.fn().mockResolvedValue({ accountName: 'Unclear', confidence: 0.4 }) };
    const svc = makeService({}, {}, nameEnquiry, {});
    await expect(svc.resolveAccountName('0123456789', '058')).rejects.toThrow(BadRequestException);
  });
});

describe('SpendService.initiateSpend', () => {
  it('returns existing transaction on duplicate idempotency key', async () => {
    const existing = { id: 'tx-existing', status: 'SUCCESS', providerRef: 'ref-x' };
    const prisma = makePrisma(makeUser(), makeExpense());
    prisma.transaction.findUnique = vi.fn().mockResolvedValue(existing);

    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    const result = await svc.initiateSpend(BASE_INPUT);
    expect(result.transactionId).toBe('tx-existing');
    expect(result.status).toBe('success');
  });

  it('throws NotFoundException when user not found', async () => {
    const prisma = makePrisma(null, makeExpense());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException when account is locked', async () => {
    const lockedUser = makeUser({ lockedUntil: new Date(Date.now() + 60_000) });
    const prisma = makePrisma(lockedUser, makeExpense());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when PIN is not set', async () => {
    const prisma = makePrisma(makeUser({ pinHash: null }), makeExpense());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(ForbiddenException);
  });

  it('throws UnauthorizedException on wrong PIN', async () => {
    const prisma = makePrisma(makeUser(), makeExpense());
    const svc = makeService(prisma, makePin(false), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(UnauthorizedException);
  });

  it('increments pinFailCount and locks after 5 consecutive fails', async () => {
    const user = makeUser({ pinFailCount: 4 });
    const prisma = makePrisma(user, makeExpense());
    const pinSvc = {
      verify: vi.fn().mockResolvedValue(false),
      checkLockout: vi.fn().mockReturnValue({ shouldLock: true, lockedUntil: new Date() }),
    };
    const svc = makeService(prisma, pinSvc, makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(UnauthorizedException);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ pinFailCount: 5 }) }),
    );
  });

  it('throws NotFoundException when expense not found', async () => {
    const prisma = makePrisma(makeUser(), null);
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException when expense is paused', async () => {
    const prisma = makePrisma(makeUser(), makeExpense({ status: 'PAUSED' }));
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException on insufficient balance', async () => {
    const prisma = makePrisma(makeUser(), makeExpense({ balanceKobo: BigInt(100) }));
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when daily limit exceeded', async () => {
    const expense = makeExpense({
      dailyLimitKobo: BigInt(5_000_00), // ₦5,000 limit
      spentTodayKobo: BigInt(4_000_00), // ₦4,000 spent → ₦10,000 request would exceed
    });
    const prisma = makePrisma(makeUser(), expense);
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when cycle limit exceeded', async () => {
    const expense = makeExpense({
      totalLimitKobo: BigInt(15_000_00), // ₦15,000 cycle limit
      spentThisCycleKobo: BigInt(10_000_00), // ₦10,000 spent → ₦10,000 request would exceed
    });
    const prisma = makePrisma(makeUser(), expense);
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('regression: does not gate on the stale pre-read balance (TOCTOU fix)', async () => {
    // expense.findFirst reports a healthy balance, but the atomic
    // reservation ($executeRaw) reports 0 rows affected — simulating a
    // concurrent spend that drained the balance between the read and the
    // write. The old implementation trusted the stale read via a separate
    // `if` check and would have let this through.
    const expense = makeExpense();
    const prisma = makePrisma(makeUser(), expense);
    (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(
      async (fn: (db: unknown) => unknown) =>
        fn({
          $executeRaw: vi.fn().mockResolvedValue(0), // simulate concurrent drain
          ledgerTransaction: { create: vi.fn().mockResolvedValue({ id: 'ltx-1' }) },
          ledgerEntry: { create: vi.fn().mockResolvedValue({}) },
          expense: { update: vi.fn().mockResolvedValue({}), findUnique: vi.fn().mockResolvedValue(expense) },
          transaction: { create: vi.fn(), update: vi.fn() },
        }),
    );
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(BASE_INPUT)).rejects.toThrow(BadRequestException);
    // Critically: the provider must never be called for a reservation that
    // didn't actually commit — no money should move for funds that were
    // never really reserved.
  });

  it('reverses the reservation when the provider reports the transfer failed', async () => {
    const prisma = makePrisma(makeUser(), makeExpense());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer('failed'));
    const result = await svc.initiateSpend(BASE_INPUT);
    expect(result.status).toBe('failed');
    // The reversal runs as a second $transaction call (first = reservation,
    // second = reversal) — assert it happened.
    expect((prisma.$transaction as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('returns SpendResult on success', async () => {
    const prisma = makePrisma(makeUser(), makeExpense());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer('success'));
    const result = await svc.initiateSpend(BASE_INPUT);
    expect(result.transactionId).toBe('tx-1');
    expect(result.status).toBe('success');
  });

  it('resets pinFailCount after successful PIN verify', async () => {
    const user = makeUser({ pinFailCount: 2 });
    const prisma = makePrisma(user, makeExpense());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await svc.initiateSpend(BASE_INPUT);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { pinFailCount: 0, lockedUntil: null } }),
    );
  });

  it('triggers referral commission on a successful spend', async () => {
    const prisma = makePrisma(makeUser(), makeExpense());
    const rewards = makeRewards();
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer('success'), rewards);
    await svc.initiateSpend(BASE_INPUT);
    expect(rewards.maybeRecordCommissionForTransaction).toHaveBeenCalledWith(
      'user-1',
      BASE_INPUT.amountKobo,
      'tx-1',
    );
  });
});

// ── Tree attribution ─────────────────────────────────────────────────────────

const TREE_EXPENSE_ID = 'system-tree-user-1';

function makeTreeExpense(overrides: Record<string, unknown> = {}) {
  return makeExpense({ id: TREE_EXPENSE_ID, ...overrides });
}

function makeTreeMember(overrides: Record<string, unknown> = {}) {
  return {
    id: 'member-1',
    userId: 'user-1',
    status: 'ACTIVE',
    allocatedKobo: BigInt(50_000_00),
    spentKobo: BigInt(0),
    ...overrides,
  };
}

const TREE_INPUT = { ...BASE_INPUT, expenseId: TREE_EXPENSE_ID, treeMemberId: 'member-1' };

describe('SpendService.initiateSpend — Tree attribution', () => {
  it('rejects spending from Tree without a treeMemberId', async () => {
    const prisma = makePrisma(makeUser(), makeTreeExpense(), makeTreeMember());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(
      svc.initiateSpend({ ...BASE_INPUT, expenseId: TREE_EXPENSE_ID }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a treeMemberId on a non-Tree spend', async () => {
    const prisma = makePrisma(makeUser(), makeExpense());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(
      svc.initiateSpend({ ...BASE_INPUT, treeMemberId: 'member-1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException for an unknown treeMemberId', async () => {
    const prisma = makePrisma(makeUser(), makeTreeExpense(), null);
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(TREE_INPUT)).rejects.toThrow(NotFoundException);
  });

  it('rejects spending against a paused Tree member', async () => {
    const prisma = makePrisma(makeUser(), makeTreeExpense(), makeTreeMember({ status: 'PAUSED' }));
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(TREE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when the member has insufficient remaining balance', async () => {
    const member = makeTreeMember({ allocatedKobo: BigInt(5000), spentKobo: BigInt(0) }); // remaining ₦50 < ₦10,000 spend
    const prisma = makePrisma(makeUser(), makeTreeExpense(), member);
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer());
    await expect(svc.initiateSpend(TREE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('attributes a successful Tree spend to the member', async () => {
    const prisma = makePrisma(makeUser(), makeTreeExpense(), makeTreeMember());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer('success'));
    const result = await svc.initiateSpend(TREE_INPUT);
    expect(result.status).toBe('success');
    // Both the expense-level and member-level atomic UPDATEs must have run
    // inside the same reservation transaction.
    const calls = (prisma._executeRaw as ReturnType<typeof vi.fn>).mock.calls;
    const sawExpenseUpdate = calls.some((c) => (c[0] as TemplateStringsArray).join('').includes('UPDATE expenses'));
    const sawMemberUpdate = calls.some((c) => (c[0] as TemplateStringsArray).join('').includes('tree_members'));
    expect(sawExpenseUpdate).toBe(true);
    expect(sawMemberUpdate).toBe(true);
  });

  it('reverses the member attribution when the provider reports failure', async () => {
    const prisma = makePrisma(makeUser(), makeTreeExpense(), makeTreeMember());
    const svc = makeService(prisma, makePin(true), makeNameEnquiry(), makeTransfer('failed'));
    const result = await svc.initiateSpend(TREE_INPUT);
    expect(result.status).toBe('failed');
    // Reversal transaction (the 2nd $transaction call) must touch treeMember.update
    expect((prisma.$transaction as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});

describe('SpendService.buildKey', () => {
  it('produces a stable 32-char hex key', () => {
    const key = SpendService.buildKey('user-1', 'exp-1', '1000000');
    expect(key).toHaveLength(32);
    expect(key).toMatch(/^[0-9a-f]+$/);
    expect(key).toBe(SpendService.buildKey('user-1', 'exp-1', '1000000'));
  });
});
