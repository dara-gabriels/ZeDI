import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { BillsService, BillPayInput } from './bills.service';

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

const BILLS_EXPENSE_ID = 'system-bills-&-utilities-user-1';

function makeBillsExpense(overrides: Record<string, unknown> = {}) {
  return {
    id: BILLS_EXPENSE_ID,
    userId: 'user-1',
    status: 'ACTIVE',
    balanceKobo: BigInt(50_000_00), // ₦50,000
    spentTodayKobo: BigInt(0),
    spentThisCycleKobo: BigInt(0),
    dailyLimitKobo: null,
    ...overrides,
  };
}

function makeLedgerAccount() {
  return { id: 'ledger-acc-1' };
}

function makePrisma(user: unknown, expense: any) {
  // Simulates the atomic conditional UPDATE that now gates the reservation —
  // see spend.service.test.ts for the same pattern and rationale.
  const executeRaw = vi.fn().mockImplementation((_strings: unknown, ...values: unknown[]) => {
    if (!expense) return 0;
    const amount = values[0] as bigint;
    const sufficientBalance = expense.balanceKobo >= amount;
    const withinDaily =
      expense.dailyLimitKobo === null ||
      expense.dailyLimitKobo === undefined ||
      expense.spentTodayKobo + amount <= expense.dailyLimitKobo;
    return sufficientBalance && withinDaily ? 1 : 0;
  });

  return {
    transaction: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({
        id: 'tx-1',
        status: 'SUCCESS',
        providerRef: 'mock_bill_ref',
        idempotencyKey: 'idem-1',
      }),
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
    ledgerAccount: {
      findUnique: vi.fn().mockResolvedValue(makeLedgerAccount()),
    },
    $transaction: vi.fn().mockImplementation(async (fn: (db: unknown) => unknown) => {
      const db = {
        $executeRaw: executeRaw,
        ledgerTransaction: { create: vi.fn().mockResolvedValue({ id: 'ltx-1' }) },
        ledgerEntry: { create: vi.fn().mockResolvedValue({}) },
        expense: {
          update: vi.fn().mockResolvedValue({}),
          findUnique: vi.fn().mockResolvedValue(expense),
        },
        transaction: {
          create: vi.fn().mockResolvedValue({ id: 'tx-1', status: 'PENDING', providerRef: null }),
          update: vi.fn().mockResolvedValue({}),
        },
      };
      return fn(db);
    }),
  };
}

function makePin(valid: boolean) {
  return {
    verify: vi.fn().mockResolvedValue(valid),
    checkLockout: vi.fn().mockReturnValue({ shouldLock: false }),
  };
}

function makeBillsAdapter(status: 'success' | 'failed' = 'success') {
  return {
    validateCustomer: vi.fn().mockResolvedValue({ customerName: 'ADEYEMI OLUWASEUN' }),
    pay: vi.fn().mockResolvedValue({ providerRef: 'mock_bill_idem-1', status }),
  };
}

function makeRewardsService() {
  return {
    recordBillCashback: vi.fn().mockResolvedValue(undefined),
    maybeRecordCommissionForTransaction: vi.fn().mockResolvedValue(undefined),
  };
}

function makeService(prisma: unknown, pin: unknown, bills: unknown, rewards: unknown = makeRewardsService()) {
  return new BillsService(prisma as never, pin as never, rewards as never, bills as never);
}

const BASE_INPUT: BillPayInput = {
  userId: 'user-1',
  category: 'electricity',
  billerCode: 'IKEDC_PREPAID',
  customerId: '12345678901',
  customerName: 'ADEYEMI OLUWASEUN',
  amountKobo: BigInt(5_000_00), // ₦5,000
  description: 'Electricity',
  pin: '123456',
  idempotencyKey: 'idem-1',
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('BillsService.validateCustomer', () => {
  it('delegates to the bills adapter', async () => {
    const adapter = makeBillsAdapter();
    const svc = makeService({}, {}, adapter);
    const result = await svc.validateCustomer('electricity', 'IKEDC_PREPAID', '12345678901');
    expect(result.customerName).toBe('ADEYEMI OLUWASEUN');
    expect(adapter.validateCustomer).toHaveBeenCalledWith('electricity', 'IKEDC_PREPAID', '12345678901');
  });
});

describe('BillsService.payBill', () => {
  it('returns existing transaction on duplicate idempotency key', async () => {
    const existing = { id: 'tx-existing', status: 'SUCCESS', providerRef: 'ref-x' };
    const prisma = makePrisma(makeUser(), makeBillsExpense());
    prisma.transaction.findUnique = vi.fn().mockResolvedValue(existing);

    const svc = makeService(prisma, makePin(true), makeBillsAdapter());
    const result = await svc.payBill(BASE_INPUT);
    expect(result.providerRef).toBe('ref-x');
    expect(result.status).toBe('success');
  });

  it('throws NotFoundException when user not found', async () => {
    const prisma = makePrisma(null, makeBillsExpense());
    const svc = makeService(prisma, makePin(true), makeBillsAdapter());
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException when account is locked', async () => {
    const prisma = makePrisma(makeUser({ lockedUntil: new Date(Date.now() + 60_000) }), makeBillsExpense());
    const svc = makeService(prisma, makePin(true), makeBillsAdapter());
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when PIN not set', async () => {
    const prisma = makePrisma(makeUser({ pinHash: null }), makeBillsExpense());
    const svc = makeService(prisma, makePin(true), makeBillsAdapter());
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(ForbiddenException);
  });

  it('throws UnauthorizedException on wrong PIN', async () => {
    const prisma = makePrisma(makeUser(), makeBillsExpense());
    const svc = makeService(prisma, makePin(false), makeBillsAdapter());
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(UnauthorizedException);
  });

  it('throws NotFoundException when Bills & Utilities expense not found', async () => {
    const prisma = makePrisma(makeUser(), null);
    const svc = makeService(prisma, makePin(true), makeBillsAdapter());
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException when Bills & Utilities expense is paused', async () => {
    const prisma = makePrisma(makeUser(), makeBillsExpense({ status: 'PAUSED' }));
    const svc = makeService(prisma, makePin(true), makeBillsAdapter());
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException on insufficient balance', async () => {
    const prisma = makePrisma(makeUser(), makeBillsExpense({ balanceKobo: BigInt(100) }));
    const svc = makeService(prisma, makePin(true), makeBillsAdapter());
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when daily limit exceeded', async () => {
    const expense = makeBillsExpense({
      dailyLimitKobo: BigInt(3_000_00),
      spentTodayKobo: BigInt(2_000_00),
    });
    const prisma = makePrisma(makeUser(), expense);
    const svc = makeService(prisma, makePin(true), makeBillsAdapter());
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(BadRequestException);
  });

  it('regression: does not gate on the stale pre-read balance (TOCTOU fix)', async () => {
    // expense.findFirst reports a healthy balance, but the atomic
    // reservation ($executeRaw) reports 0 rows affected — simulating a
    // concurrent bill payment that drained the balance between the read
    // and the write.
    const expense = makeBillsExpense();
    const prisma = makePrisma(makeUser(), expense);
    (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(
      async (fn: (db: unknown) => unknown) =>
        fn({
          $executeRaw: vi.fn().mockResolvedValue(0),
          ledgerTransaction: { create: vi.fn().mockResolvedValue({ id: 'ltx-1' }) },
          ledgerEntry: { create: vi.fn().mockResolvedValue({}) },
          expense: { update: vi.fn().mockResolvedValue({}), findUnique: vi.fn().mockResolvedValue(expense) },
          transaction: { create: vi.fn(), update: vi.fn() },
        }),
    );
    const adapter = makeBillsAdapter();
    const svc = makeService(prisma, makePin(true), adapter);
    await expect(svc.payBill(BASE_INPUT)).rejects.toThrow(BadRequestException);
    // The provider must never be called for a reservation that didn't commit.
    expect(adapter.pay).not.toHaveBeenCalled();
  });

  it('returns BillPaymentResult on success', async () => {
    const prisma = makePrisma(makeUser(), makeBillsExpense());
    const rewards = makeRewardsService();
    const svc = makeService(prisma, makePin(true), makeBillsAdapter('success'), rewards);
    const result = await svc.payBill(BASE_INPUT);
    expect(result.status).toBe('success');
    expect(result.providerRef).toBe('mock_bill_idem-1');
    // Cashback and referral commission are triggered on successful bill payments.
    expect(rewards.recordBillCashback).toHaveBeenCalledWith('user-1', 'tx-1', BASE_INPUT.amountKobo);
    expect(rewards.maybeRecordCommissionForTransaction).toHaveBeenCalledWith(
      'user-1',
      BASE_INPUT.amountKobo,
      'tx-1',
    );
  });

  it('does not trigger cashback/commission when the provider reports failure', async () => {
    const prisma = makePrisma(makeUser(), makeBillsExpense());
    const rewards = makeRewardsService();
    const svc = makeService(prisma, makePin(true), makeBillsAdapter('failed'), rewards);
    await svc.payBill(BASE_INPUT);
    expect(rewards.recordBillCashback).not.toHaveBeenCalled();
    expect(rewards.maybeRecordCommissionForTransaction).not.toHaveBeenCalled();
  });

  it('does not fail the bill payment if rewards recording throws', async () => {
    const prisma = makePrisma(makeUser(), makeBillsExpense());
    const rewards = makeRewardsService();
    rewards.recordBillCashback.mockRejectedValue(new Error('rewards db down'));
    const svc = makeService(prisma, makePin(true), makeBillsAdapter('success'), rewards);
    const result = await svc.payBill(BASE_INPUT);
    expect(result.status).toBe('success');
  });

  it('still records transaction when provider returns failed', async () => {
    const prisma = makePrisma(makeUser(), makeBillsExpense());
    const adapter = makeBillsAdapter('failed');
    const svc = makeService(prisma, makePin(true), adapter);
    const result = await svc.payBill(BASE_INPUT);
    expect(result.status).toBe('failed');
    // $transaction was still called (to write the FAILED transaction record)
    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
