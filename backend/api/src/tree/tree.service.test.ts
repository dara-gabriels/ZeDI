import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { TreeService } from './tree.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeTreeExpense(overrides: Record<string, unknown> = {}) {
  return {
    id: 'system-tree-u-1',
    balanceKobo: BigInt(500_000),
    ...overrides,
  };
}

function makeMember(overrides: Record<string, unknown> = {}) {
  return {
    id: 'mem-1',
    userId: 'u-1',
    treeExpenseId: 'system-tree-u-1',
    name: 'Alice',
    relationship: 'Daughter',
    allocatedKobo: BigInt(100_000),
    spentKobo: BigInt(20_000),
    status: 'ACTIVE',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeAllocator(overrides: Record<string, unknown> = {}) {
  return {
    id: 'alloc-1',
    recipientUserId: 'u-1',
    allocatorName: 'Dad',
    allocatorRelationship: 'Father',
    totalAllocatedKobo: BigInt(200_000),
    lastAllocatedAt: new Date(),
    createdAt: new Date(),
    ...overrides,
  };
}

function makePrisma(overrides: Record<string, unknown> = {}) {
  return {
    expense: {
      findUnique: vi.fn().mockResolvedValue(makeTreeExpense()),
      update: vi.fn().mockResolvedValue(makeTreeExpense()),
    },
    treeMember: {
      findMany: vi.fn().mockResolvedValue([makeMember()]),
      findFirst: vi.fn().mockResolvedValue(makeMember()),
      create: vi.fn().mockResolvedValue(makeMember()),
      update: vi.fn().mockResolvedValue(makeMember()),
    },
    treeAllocator: {
      findMany: vi.fn().mockResolvedValue([makeAllocator()]),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(makeAllocator()),
      update: vi.fn().mockResolvedValue(makeAllocator()),
    },
    wallet: {
      update: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn().mockImplementation(async (arg: unknown) => {
      if (typeof arg === 'function') {
        // Callback form used by the new atomic allocateToMember reservation.
        // $executeRaw defaults to "1 row affected" (sufficient balance);
        // individual tests override this via prisma.$transaction.mockImplementation(...)
        // to simulate the WHERE clause excluding the row.
        const tx = {
          $executeRaw: vi.fn().mockResolvedValue(1),
          treeMember: { update: vi.fn().mockResolvedValue(makeMember({ allocatedKobo: BigInt(150_000) })) },
        };
        return (arg as (tx: unknown) => unknown)(tx);
      }
      if (Array.isArray(arg)) {
        return Promise.all(arg.map(() => makeMember()));
      }
      return arg;
    }),
    ...overrides,
  };
}

function makeService(prismaOverrides: Record<string, unknown> = {}) {
  const prisma = makePrisma(prismaOverrides);
  const service = new TreeService(prisma as never);
  return { service, prisma };
}

// ── getSummary ─────────────────────────────────────────────────────────────────

describe('TreeService.getSummary', () => {
  it('returns summary with members and allocators', async () => {
    const { service } = makeService();
    const result = await service.getSummary('u-1');
    expect(result.treeExpenseId).toBe('system-tree-u-1');
    expect(result.members).toHaveLength(1);
    expect(result.allocators).toHaveLength(1);
    expect(result.members[0].name).toBe('Alice');
  });

  it('throws NotFoundException when tree expense missing', async () => {
    const { service } = makeService({
      expense: {
        findUnique: vi.fn().mockResolvedValue(null),
        update: vi.fn(),
      },
    });
    await expect(service.getSummary('u-1')).rejects.toThrow(NotFoundException);
  });

  it('computes totalAllocatedKobo and totalSpentKobo from members', async () => {
    const prisma = makePrisma();
    prisma.treeMember.findMany.mockResolvedValue([
      makeMember({ allocatedKobo: BigInt(100_000), spentKobo: BigInt(20_000) }),
      makeMember({ id: 'mem-2', allocatedKobo: BigInt(50_000), spentKobo: BigInt(10_000) }),
    ]);
    const service = new TreeService(prisma as never);
    const result = await service.getSummary('u-1');
    expect(result.totalAllocatedKobo).toBe('150000');
    expect(result.totalSpentKobo).toBe('30000');
  });
});

// ── addMember ─────────────────────────────────────────────────────────────────

describe('TreeService.addMember', () => {
  it('throws BadRequestException for blank name', async () => {
    const { service } = makeService();
    await expect(service.addMember('u-1', { name: '  ', relationship: 'Son' })).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException for blank relationship', async () => {
    const { service } = makeService();
    await expect(service.addMember('u-1', { name: 'Bob', relationship: '' })).rejects.toThrow(BadRequestException);
  });

  it('creates member and returns DTO', async () => {
    const { service } = makeService();
    const result = await service.addMember('u-1', { name: 'Alice', relationship: 'Daughter' });
    expect(result.name).toBe('Alice');
    expect(result.remainingKobo).toBe('80000');
  });

  it('calls allocateToMember when initialAllocationKobo provided', async () => {
    const prisma = makePrisma();
    // allocateToMember is called internally and uses $transaction
    const service = new TreeService(prisma as never);
    await service.addMember('u-1', {
      name: 'Alice',
      relationship: 'Daughter',
      initialAllocationKobo: BigInt(50_000),
    });
    expect(prisma.$transaction).toHaveBeenCalled();
  });
});

// ── updateMember ──────────────────────────────────────────────────────────────

describe('TreeService.updateMember', () => {
  it('throws NotFoundException for unknown member', async () => {
    const { service, prisma } = makeService();
    prisma.treeMember.findFirst.mockResolvedValue(null);
    await expect(service.updateMember('u-1', 'bad', { name: 'X' })).rejects.toThrow(NotFoundException);
  });

  it('updates name and relationship', async () => {
    const { service, prisma } = makeService();
    prisma.treeMember.update.mockResolvedValue(makeMember({ name: 'Updated' }));
    const result = await service.updateMember('u-1', 'mem-1', { name: 'Updated' });
    expect(result.name).toBe('Updated');
  });
});

// ── toggleMember ──────────────────────────────────────────────────────────────

describe('TreeService.toggleMember', () => {
  it('toggles ACTIVE → PAUSED', async () => {
    const { service, prisma } = makeService();
    prisma.treeMember.update.mockResolvedValue(makeMember({ status: 'PAUSED' }));
    const result = await service.toggleMember('u-1', 'mem-1');
    expect(result.status).toBe('PAUSED');
  });

  it('toggles PAUSED → ACTIVE', async () => {
    const { service, prisma } = makeService();
    prisma.treeMember.findFirst.mockResolvedValue(makeMember({ status: 'PAUSED' }));
    prisma.treeMember.update.mockResolvedValue(makeMember({ status: 'ACTIVE' }));
    const result = await service.toggleMember('u-1', 'mem-1');
    expect(result.status).toBe('ACTIVE');
  });
});

// ── allocateToMember ──────────────────────────────────────────────────────────

describe('TreeService.allocateToMember', () => {
  it('throws BadRequestException for zero amount', async () => {
    const { service } = makeService();
    await expect(service.allocateToMemberAndReturnDto('u-1', 'mem-1', BigInt(0))).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when member is PAUSED', async () => {
    const { service, prisma } = makeService();
    prisma.treeMember.findFirst.mockResolvedValue(makeMember({ status: 'PAUSED' }));
    await expect(service.allocateToMemberAndReturnDto('u-1', 'mem-1', BigInt(1000))).rejects.toThrow(BadRequestException);
  });

  it('throws ForbiddenException when tree expense balance is insufficient', async () => {
    const { service, prisma } = makeService();
    // executeRawResult 0 simulates the atomic UPDATE's WHERE clause
    // excluding the row — this is the real gate now, not a pre-read `if`.
    prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({ $executeRaw: vi.fn().mockResolvedValue(0), treeMember: { update: vi.fn() } }),
    );
    await expect(
      service.allocateToMemberAndReturnDto('u-1', 'mem-1', BigInt(50_000)),
    ).rejects.toThrow(ForbiddenException);
  });

  it('regression: does not gate on the stale pre-read tree expense balance (TOCTOU fix)', async () => {
    const { service, prisma } = makeService();
    // Tree expense read shows a healthy balance, but the atomic reservation
    // reports 0 rows affected — simulating a concurrent allocation to a
    // different member that drained the balance between read and write.
    prisma.expense.findUnique.mockResolvedValue(makeTreeExpense({ balanceKobo: BigInt(1_000_000) }));
    prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({ $executeRaw: vi.fn().mockResolvedValue(0), treeMember: { update: vi.fn() } }),
    );
    await expect(
      service.allocateToMemberAndReturnDto('u-1', 'mem-1', BigInt(50_000)),
    ).rejects.toThrow(ForbiddenException);
  });

  it('runs a transaction and returns updated member DTO', async () => {
    const { service, prisma } = makeService();
    prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        $executeRaw: vi.fn().mockResolvedValue(1),
        treeMember: { update: vi.fn().mockResolvedValue(makeMember({ allocatedKobo: BigInt(150_000) })) },
      }),
    );
    const result = await service.allocateToMemberAndReturnDto('u-1', 'mem-1', BigInt(50_000));
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(result.allocatedKobo).toBe('150000');
  });
});

// ── recordIncomingAllocation ───────────────────────────────────────────────────

describe('TreeService.recordIncomingAllocation', () => {
  it('throws BadRequestException for zero amount', async () => {
    const { service } = makeService();
    await expect(
      service.recordIncomingAllocation('u-1', {
        allocatorName: 'Dad',
        allocatorRelationship: 'Father',
        amountKobo: BigInt(0),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a new allocator record and credits wallet', async () => {
    const { service, prisma } = makeService();
    const result = await service.recordIncomingAllocation('u-1', {
      allocatorName: 'Dad',
      allocatorRelationship: 'Father',
      amountKobo: BigInt(200_000),
    });
    expect(prisma.treeAllocator.create).toHaveBeenCalled();
    expect(prisma.wallet.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u-1' } }),
    );
    expect(result.allocatorName).toBe('Dad');
  });

  it('updates existing allocator when allocatorId provided', async () => {
    const { service, prisma } = makeService();
    prisma.treeAllocator.findFirst.mockResolvedValue(makeAllocator());
    const result = await service.recordIncomingAllocation('u-1', {
      allocatorName: 'Dad',
      allocatorRelationship: 'Father',
      amountKobo: BigInt(50_000),
      allocatorId: 'alloc-1',
    });
    expect(prisma.treeAllocator.update).toHaveBeenCalled();
    expect(prisma.treeAllocator.create).not.toHaveBeenCalled();
    expect(result.allocatorName).toBe('Dad');
  });

  it('throws NotFoundException when allocatorId not found', async () => {
    const { service } = makeService();
    await expect(
      service.recordIncomingAllocation('u-1', {
        allocatorName: 'Dad',
        allocatorRelationship: 'Father',
        amountKobo: BigInt(50_000),
        allocatorId: 'nonexistent',
      }),
    ).rejects.toThrow(NotFoundException);
  });
});
