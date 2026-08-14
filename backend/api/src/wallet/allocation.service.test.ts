import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AllocationService } from './allocation.service';

function makePrisma(overrides: Partial<{
  wallet: ReturnType<typeof vi.fn>;
  expense: ReturnType<typeof vi.fn>;
  walletAccount: ReturnType<typeof vi.fn>;
  expenseAccount: ReturnType<typeof vi.fn>;
  /**
   * Simulates the affected-row-count of the atomic conditional UPDATE
   * ($executeRaw) that now gates sufficiency. 1 = update applied (funds
   * were sufficient), 0 = WHERE clause excluded the row (insufficient
   * funds/limit) — mirrors what Postgres would actually return.
   */
  executeRawResult: number;
}> = {}) {
  const walletRecord = { id: 'w1', userId: 'u1', unallocatedKobo: BigInt(100_000) };
  const expenseRecord = { id: 'e1', userId: 'u1', name: 'Food', status: 'ACTIVE', balanceKobo: BigInt(0) };
  const walletAccountRecord = { id: 'la1' };
  const expenseAccountRecord = { id: 'la2' };
  const executeRawResult = overrides.executeRawResult ?? 1;

  return {
    wallet: {
      findUnique: overrides.wallet ?? vi.fn().mockResolvedValue(walletRecord),
      update: vi.fn().mockResolvedValue({}),
    },
    expense: {
      findFirst: overrides.expense ?? vi.fn().mockResolvedValue(expenseRecord),
      update: vi.fn().mockResolvedValue({}),
    },
    ledgerAccount: {
      findUnique: vi.fn().mockImplementation(({ where }: { where: { type_referenceId: { type: string } } }) => {
        if (where.type_referenceId.type === 'wallet_unallocated') return walletAccountRecord;
        if (where.type_referenceId.type === 'expense') return expenseAccountRecord;
        return null;
      }),
    },
    ledgerTransaction: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'lt1' }),
    },
    ledgerEntry: {
      createMany: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn().mockImplementation((fn: (tx: unknown) => unknown) => fn({
      $executeRaw: vi.fn().mockResolvedValue(executeRawResult),
      ledgerTransaction: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'lt1' }),
      },
      ledgerEntry: { createMany: vi.fn().mockResolvedValue({}) },
      wallet: { update: vi.fn().mockResolvedValue({}) },
      expense: { update: vi.fn().mockResolvedValue({}) },
    })),
  };
}

function makeService(prismaOverrides = {}) {
  const prisma = makePrisma(prismaOverrides) as any;
  return new AllocationService(prisma);
}

describe('AllocationService', () => {
  describe('allocate', () => {
    it('throws BadRequestException for zero amount', async () => {
      const svc = makeService();
      await expect(svc.allocate('u1', 'e1', BigInt(0), 'key1')).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when unallocated balance is insufficient', async () => {
      // executeRawResult: 0 simulates the atomic UPDATE's WHERE clause
      // excluding the row because unallocated_kobo < amount — this is the
      // real gate now, not the pre-transaction `if` check.
      const svc = makeService({ executeRawResult: 0 });
      await expect(
        svc.allocate('u1', 'e1', BigInt(5000), 'key2'),
      ).rejects.toThrow(BadRequestException);
    });

    it('regression: does not gate on the stale pre-read balance (TOCTOU fix)', async () => {
      // Wallet read shows a HIGH balance, but the atomic reservation
      // reports 0 rows affected — simulating a concurrent request that
      // drained the balance between the read and the write. The old
      // implementation trusted the stale read and would have let this
      // through; the fix must still reject it.
      const svc = makeService({
        wallet: vi.fn().mockResolvedValue({ id: 'w1', userId: 'u1', unallocatedKobo: BigInt(1_000_000) }),
        executeRawResult: 0,
      });
      await expect(
        svc.allocate('u1', 'e1', BigInt(5000), 'key2b'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when wallet does not exist', async () => {
      const svc = makeService({ wallet: vi.fn().mockResolvedValue(null) });
      await expect(
        svc.allocate('u1', 'e1', BigInt(1000), 'key3'),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when expense does not exist', async () => {
      const svc = makeService({ expense: vi.fn().mockResolvedValue(null) });
      await expect(
        svc.allocate('u1', 'e1', BigInt(1000), 'key4'),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException for paused expense', async () => {
      const svc = makeService({
        expense: vi.fn().mockResolvedValue({ id: 'e1', userId: 'u1', name: 'Food', status: 'PAUSED', balanceKobo: BigInt(0) }),
      });
      await expect(
        svc.allocate('u1', 'e1', BigInt(1000), 'key5'),
      ).rejects.toThrow(BadRequestException);
    });

    it('resolves without error for valid allocation', async () => {
      const svc = makeService();
      await expect(
        svc.allocate('u1', 'e1', BigInt(10_000), 'key6'),
      ).resolves.toBeUndefined();
    });
  });

  describe('deallocate', () => {
    it('throws BadRequestException when expense balance is insufficient', async () => {
      const svc = makeService({ executeRawResult: 0 });
      await expect(
        svc.deallocate('u1', 'e1', BigInt(5000), 'key7'),
      ).rejects.toThrow(BadRequestException);
    });

    it('regression: does not gate on the stale pre-read balance (TOCTOU fix)', async () => {
      const svc = makeService({
        expense: vi.fn().mockResolvedValue({ id: 'e1', userId: 'u1', name: 'Food', status: 'ACTIVE', balanceKobo: BigInt(1_000_000) }),
        executeRawResult: 0,
      });
      await expect(
        svc.deallocate('u1', 'e1', BigInt(5000), 'key7b'),
      ).rejects.toThrow(BadRequestException);
    });

    it('resolves for valid deallocation', async () => {
      const svc = makeService({
        expense: vi.fn().mockResolvedValue({ id: 'e1', userId: 'u1', name: 'Food', status: 'ACTIVE', balanceKobo: BigInt(50_000) }),
      });
      await expect(
        svc.deallocate('u1', 'e1', BigInt(10_000), 'key8'),
      ).resolves.toBeUndefined();
    });
  });
});
