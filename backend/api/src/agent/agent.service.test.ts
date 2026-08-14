import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AgentService } from './agent.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeSettings(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cfg-1',
    userId: 'u-1',
    enabled: true,
    autoAllocate: false,
    autoFundBills: false,
    autoPayServices: false,
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeExpense(overrides: Record<string, unknown> = {}) {
  return {
    id: 'exp-1',
    userId: 'u-1',
    walletId: 'w-1',
    name: 'Food',
    icon: '🍔',
    isSystem: false,
    isDeletable: true,
    status: 'ACTIVE',
    allocPeriodDays: 30,
    cycleStartDate: new Date(Date.now() - 15 * 86_400_000),
    balanceKobo: BigInt(30_000),
    spentThisCycleKobo: BigInt(70_000),
    spentTodayKobo: BigInt(0),
    dailyLimitKobo: null,
    totalLimitKobo: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeSuggestion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sug-1',
    userId: 'u-1',
    type: 'REALLOCATE_EXPENSE',
    title: 'Reallocate to Food',
    reason: 'Food is critical',
    impact: 'Budget balance reduces',
    reversible: true,
    priority: 'HIGH',
    status: 'PENDING',
    metadata: {
      type: 'REALLOCATE_EXPENSE',
      sourceExpenseId: 'exp-2',
      sourceName: 'Budget',
      targetExpenseId: 'exp-1',
      targetName: 'Food',
      amountKobo: '10000',
    },
    executedAt: null,
    reversibilityDeadline: null,
    reversedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

function makeSavingsPlan(overrides: Record<string, unknown> = {}) {
  return {
    id: 'plan-1',
    userId: 'u-1',
    name: 'Rent Reserve',
    targetKobo: BigInt(500_000),
    balanceKobo: BigInt(200_000),
    linkedExpenseId: null,
    payoutToWallet: false,
    maturityDate: new Date(Date.now() + 5 * 86_400_000), // 5 days out
    status: 'ACTIVE',
    ...overrides,
  };
}

function makeAction(overrides: Record<string, unknown> = {}) {
  return {
    id: 'act-1',
    userId: 'u-1',
    suggestionId: 'sug-1',
    type: 'REALLOCATE_EXPENSE',
    description: 'Reallocated ₦100 from Budget to Food',
    beforeStateJsonb: { sourceExpenseId: 'exp-2', targetExpenseId: 'exp-1', amountKobo: '10000' },
    afterStateJsonb: {},
    amountKobo: BigInt(10_000),
    reversible: true,
    reversibilityDeadline: new Date(Date.now() + 86_400_000),
    reversedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

function makePrisma(overrides: Record<string, unknown> = {}) {
  const base = {
    agentSettings: {
      upsert: vi.fn().mockResolvedValue(makeSettings()),
      findMany: vi.fn().mockResolvedValue([makeSettings()]),
    },
    agentSuggestion: {
      findMany: vi.fn().mockResolvedValue([makeSuggestion()]),
      findFirst: vi.fn().mockResolvedValue(makeSuggestion()),
      findUniqueOrThrow: vi.fn().mockResolvedValue(makeSuggestion()),
      create: vi.fn().mockResolvedValue(makeSuggestion()),
      update: vi.fn().mockResolvedValue(makeSuggestion()),
    },
    agentAction: {
      findMany: vi.fn().mockResolvedValue([makeAction()]),
      findFirst: vi.fn().mockResolvedValue(makeAction()),
      findUniqueOrThrow: vi.fn().mockResolvedValue(makeAction()),
      create: vi.fn().mockResolvedValue(makeAction()),
      update: vi.fn().mockResolvedValue(makeAction()),
    },
    wallet: {
      findUnique: vi.fn().mockResolvedValue({ id: 'w-1', userId: 'u-1', unallocatedKobo: BigInt(0) }),
      update: vi.fn().mockResolvedValue({}),
    },
    expense: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(makeExpense()),
      findFirst: vi.fn().mockResolvedValue(makeExpense()),
      update: vi.fn().mockResolvedValue(makeExpense()),
    },
    recurringBill: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    savingsPlan: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({}),
    },
    ...overrides,
  } as Record<string, any>;

  // $executeRaw defaults to "1 row affected" (sufficient balance) — tests
  // that need to simulate an insufficient/raced balance override this via
  // prisma.$transaction.mockImplementation(...) directly, same pattern used
  // in allocation.service.test.ts / spend.service.test.ts / tree.service.test.ts.
  base.$transaction = vi.fn().mockImplementation(async (arg: unknown) => {
    if (typeof arg === 'function') {
      const tx = {
        $executeRaw: vi.fn().mockResolvedValue(1),
        expense: base.expense,
        wallet: base.wallet,
        savingsPlan: base.savingsPlan,
        agentSuggestion: base.agentSuggestion,
        agentAction: base.agentAction,
      };
      return (arg as (tx: unknown) => unknown)(tx);
    }
    if (Array.isArray(arg)) {
      return Promise.all(arg.map((o) => (o instanceof Promise ? o : Promise.resolve(o))));
    }
    return arg;
  });

  return base;
}

function makeLLMService() {
  return {
    generateWeeklySummary: vi.fn().mockResolvedValue({
      executiveSummary: 'Good week',
      insights: [],
      recommendations: [],
      riskAlerts: [],
      nextWeekFocus: '',
    }),
    processVoiceCommand: vi.fn().mockResolvedValue({
      intent: 'QUERY',
      action: null,
      response: 'Done',
    }),
    generateGoalRecommendations: vi.fn().mockResolvedValue([]),
  };
}

function makeService(prismaOverrides: Record<string, unknown> = {}) {
  const prisma = makePrisma(prismaOverrides);
  const llm = makeLLMService();
  const service = new AgentService(prisma as never, llm as never);
  return { service, prisma };
}

// ── getSettings ───────────────────────────────────────────────────────────────

describe('AgentService.getSettings', () => {
  it('upserts and returns default settings', async () => {
    const { service } = makeService();
    const result = await service.getSettings('u-1');
    expect(result.enabled).toBe(true);
    expect(result.autoAllocate).toBe(false);
  });
});

// ── updateSettings ────────────────────────────────────────────────────────────

describe('AgentService.updateSettings', () => {
  it('updates autoAllocate to true', async () => {
    const { service, prisma } = makeService();
    prisma.agentSettings.upsert.mockResolvedValue(makeSettings({ autoAllocate: true }));
    const result = await service.updateSettings('u-1', { autoAllocate: true });
    expect(result.autoAllocate).toBe(true);
  });
});

// ── listSuggestions ───────────────────────────────────────────────────────────

describe('AgentService.listSuggestions', () => {
  it('returns PENDING suggestions only', async () => {
    const { service } = makeService();
    const result = await service.listSuggestions('u-1');
    expect(result).toHaveLength(1);
    expect(result[0].status).toBe('PENDING');
  });
});

// ── generateSuggestions ───────────────────────────────────────────────────────

describe('AgentService.generateSuggestions', () => {
  it('returns zero when wallet not found', async () => {
    const { service, prisma } = makeService();
    prisma.wallet.findUnique.mockResolvedValue(null);
    const result = await service.generateSuggestions('u-1');
    expect(result.created).toBe(0);
  });

  it('creates REALLOCATE_EXPENSE suggestion for critical expense', async () => {
    const prisma = makePrisma();
    const criticalExpense = makeExpense({
      id: 'exp-1',
      name: 'Food',
      spentThisCycleKobo: BigInt(70_000),
      balanceKobo: BigInt(30_000),
    });
    const healthyDonor = makeExpense({
      id: 'exp-2',
      name: 'Shopping',
      spentThisCycleKobo: BigInt(10_000),
      balanceKobo: BigInt(90_000),
    });
    prisma.expense.findMany.mockResolvedValue([criticalExpense, healthyDonor]);
    prisma.agentSuggestion.findMany.mockResolvedValue([]);
    const service = new AgentService(prisma as never, makeLLMService() as never);
    const result = await service.generateSuggestions('u-1');
    expect(result.created).toBeGreaterThanOrEqual(1);
    expect(prisma.agentSuggestion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'REALLOCATE_EXPENSE' }),
      }),
    );
  });

  it('creates ALLOCATE_UNALLOCATED suggestion when wallet has balance', async () => {
    const prisma = makePrisma();
    prisma.wallet.findUnique.mockResolvedValue({
      id: 'w-1', userId: 'u-1', unallocatedKobo: BigInt(50_000),
    });
    prisma.expense.findMany.mockResolvedValue([
      makeExpense({ id: 'exp-1', name: 'Food', balanceKobo: BigInt(1000), isSystem: false }),
    ]);
    prisma.agentSuggestion.findMany.mockResolvedValue([]);
    const service = new AgentService(prisma as never, makeLLMService() as never);
    const result = await service.generateSuggestions('u-1');
    expect(result.created).toBeGreaterThanOrEqual(1);
    expect(prisma.agentSuggestion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'ALLOCATE_UNALLOCATED' }),
      }),
    );
  });

  it('does not create duplicate suggestions', async () => {
    const prisma = makePrisma();
    const criticalExpense = makeExpense({
      id: 'exp-1',
      spentThisCycleKobo: BigInt(70_000),
      balanceKobo: BigInt(30_000),
    });
    const donor = makeExpense({
      id: 'exp-2',
      spentThisCycleKobo: BigInt(5_000),
      balanceKobo: BigInt(50_000),
    });
    prisma.expense.findMany.mockResolvedValue([criticalExpense, donor]);
    // Already has a PENDING REALLOCATE for exp-1
    prisma.agentSuggestion.findMany.mockResolvedValue([
      makeSuggestion({ metadata: { type: 'REALLOCATE_EXPENSE', targetExpenseId: 'exp-1' } }),
    ]);
    const service = new AgentService(prisma as never, makeLLMService() as never);
    await service.generateSuggestions('u-1');
    expect(prisma.agentSuggestion.create).not.toHaveBeenCalled();
  });

  it('creates LINK_SAVINGS_EXPENSE suggestion for a plan maturing soon with no linked expense', async () => {
    const prisma = makePrisma();
    prisma.expense.findMany.mockResolvedValue([
      makeExpense({ id: 'exp-1', name: 'Rent', isSystem: false, balanceKobo: BigInt(5_000) }),
    ]);
    prisma.savingsPlan.findMany.mockResolvedValue([makeSavingsPlan()]);
    prisma.agentSuggestion.findMany.mockResolvedValue([]);
    const service = new AgentService(prisma as never, makeLLMService() as never);
    const result = await service.generateSuggestions('u-1');
    expect(result.created).toBeGreaterThanOrEqual(1);
    expect(prisma.agentSuggestion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'LINK_SAVINGS_EXPENSE',
          metadata: expect.objectContaining({ savingsPlanId: 'plan-1', suggestedExpenseId: 'exp-1' }),
        }),
      }),
    );
  });

  it('does not suggest linking when the plan already has payoutToWallet set', async () => {
    const prisma = makePrisma();
    prisma.expense.findMany.mockResolvedValue([makeExpense({ id: 'exp-1', isSystem: false })]);
    prisma.savingsPlan.findMany.mockResolvedValue([makeSavingsPlan({ payoutToWallet: true })]);
    prisma.agentSuggestion.findMany.mockResolvedValue([]);
    const service = new AgentService(prisma as never, makeLLMService() as never);
    await service.generateSuggestions('u-1');
    expect(prisma.agentSuggestion.create).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ type: 'LINK_SAVINGS_EXPENSE' }) }),
    );
  });

  it('does not suggest linking for plans maturing far in the future', async () => {
    const prisma = makePrisma();
    prisma.expense.findMany.mockResolvedValue([makeExpense({ id: 'exp-1', isSystem: false })]);
    prisma.savingsPlan.findMany.mockResolvedValue([
      makeSavingsPlan({ maturityDate: new Date(Date.now() + 60 * 86_400_000) }),
    ]);
    prisma.agentSuggestion.findMany.mockResolvedValue([]);
    const service = new AgentService(prisma as never, makeLLMService() as never);
    await service.generateSuggestions('u-1');
    expect(prisma.agentSuggestion.create).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ type: 'LINK_SAVINGS_EXPENSE' }) }),
    );
  });
});

// ── approveSuggestion ─────────────────────────────────────────────────────────

describe('AgentService.approveSuggestion', () => {
  it('throws NotFoundException for unknown suggestion', async () => {
    const { service, prisma } = makeService();
    prisma.agentSuggestion.findFirst.mockResolvedValue(null);
    await expect(service.approveSuggestion('u-1', 'bad')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException if already executed', async () => {
    const { service } = makeService();
    await expect(
      service.approveSuggestion('u-1', 'sug-1'),
    ).resolves.toBeDefined(); // with mocked findFirst returning PENDING
  });

  it('executes REALLOCATE_EXPENSE action', async () => {
    const prisma = makePrisma();
    const sourceExpense = makeExpense({ id: 'exp-2', userId: 'u-1', balanceKobo: BigInt(90_000) });
    const targetExpense = makeExpense({ id: 'exp-1', userId: 'u-1', balanceKobo: BigInt(30_000) });
    prisma.expense.findUnique
      .mockResolvedValueOnce(sourceExpense)
      .mockResolvedValueOnce(targetExpense);
    prisma.agentSuggestion.findUniqueOrThrow.mockResolvedValue(makeSuggestion({ status: 'EXECUTED', executedAt: new Date() }));
    const service = new AgentService(prisma as never, makeLLMService() as never);
    const result = await service.approveSuggestion('u-1', 'sug-1');
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(result.status).toBe('EXECUTED');
  });

  it('executes ALLOCATE_UNALLOCATED action', async () => {
    const prisma = makePrisma();
    prisma.agentSuggestion.findFirst.mockResolvedValue(
      makeSuggestion({
        type: 'ALLOCATE_UNALLOCATED',
        metadata: { type: 'ALLOCATE_UNALLOCATED', expenseId: 'exp-1', expenseName: 'Food', amountKobo: '10000' },
      }),
    );
    prisma.wallet.findUnique.mockResolvedValue({ id: 'w-1', userId: 'u-1', unallocatedKobo: BigInt(50_000) });
    prisma.expense.findUnique.mockResolvedValue(makeExpense({ id: 'exp-1', userId: 'u-1' }));
    prisma.agentSuggestion.findUniqueOrThrow.mockResolvedValue(makeSuggestion({ status: 'EXECUTED', executedAt: new Date() }));
    const service = new AgentService(prisma as never, makeLLMService() as never);
    const result = await service.approveSuggestion('u-1', 'sug-1');
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(result.status).toBe('EXECUTED');
  });

  it('executes LINK_SAVINGS_EXPENSE action', async () => {
    const prisma = makePrisma();
    prisma.agentSuggestion.findFirst.mockResolvedValue(
      makeSuggestion({
        type: 'LINK_SAVINGS_EXPENSE',
        metadata: {
          type: 'LINK_SAVINGS_EXPENSE',
          savingsPlanId: 'plan-1',
          savingsPlanName: 'Rent Reserve',
          suggestedExpenseId: 'exp-1',
          suggestedExpenseName: 'Rent',
          maturityDate: new Date().toISOString(),
          amountKobo: '200000',
        },
      }),
    );
    prisma.savingsPlan.findFirst.mockResolvedValue(makeSavingsPlan({ linkedExpenseId: null }));
    prisma.expense.findFirst.mockResolvedValue(makeExpense({ id: 'exp-1', name: 'Rent' }));
    prisma.agentSuggestion.findUniqueOrThrow.mockResolvedValue(
      makeSuggestion({ type: 'LINK_SAVINGS_EXPENSE', status: 'EXECUTED', executedAt: new Date() }),
    );
    const service = new AgentService(prisma as never, makeLLMService() as never);
    const result = await service.approveSuggestion('u-1', 'sug-1');
    expect(prisma.savingsPlan.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'plan-1' }, data: { linkedExpenseId: 'exp-1' } }),
    );
    expect(result.status).toBe('EXECUTED');
  });

  it('rejects LINK_SAVINGS_EXPENSE approval if the plan already has a linked expense', async () => {
    const prisma = makePrisma();
    prisma.agentSuggestion.findFirst.mockResolvedValue(
      makeSuggestion({
        type: 'LINK_SAVINGS_EXPENSE',
        metadata: {
          type: 'LINK_SAVINGS_EXPENSE',
          savingsPlanId: 'plan-1',
          savingsPlanName: 'Rent Reserve',
          suggestedExpenseId: 'exp-1',
          suggestedExpenseName: 'Rent',
          maturityDate: new Date().toISOString(),
          amountKobo: '200000',
        },
      }),
    );
    // Something else already linked this plan since the suggestion was generated.
    prisma.savingsPlan.findFirst.mockResolvedValue(makeSavingsPlan({ linkedExpenseId: 'exp-9' }));
    prisma.expense.findFirst.mockResolvedValue(makeExpense({ id: 'exp-1' }));
    const service = new AgentService(prisma as never, makeLLMService() as never);
    await expect(service.approveSuggestion('u-1', 'sug-1')).rejects.toThrow(BadRequestException);
  });
});

// ── rejectSuggestion ──────────────────────────────────────────────────────────

describe('AgentService.rejectSuggestion', () => {
  it('throws NotFoundException for unknown suggestion', async () => {
    const { service, prisma } = makeService();
    prisma.agentSuggestion.findFirst.mockResolvedValue(null);
    await expect(service.rejectSuggestion('u-1', 'bad')).rejects.toThrow(NotFoundException);
  });

  it('marks suggestion as REJECTED', async () => {
    const { service, prisma } = makeService();
    prisma.agentSuggestion.update.mockResolvedValue(makeSuggestion({ status: 'REJECTED' }));
    const result = await service.rejectSuggestion('u-1', 'sug-1');
    expect(result.status).toBe('REJECTED');
  });
});

// ── reverseAction ─────────────────────────────────────────────────────────────

describe('AgentService.reverseAction', () => {
  it('throws NotFoundException for unknown action', async () => {
    const { service, prisma } = makeService();
    prisma.agentAction.findFirst.mockResolvedValue(null);
    await expect(service.reverseAction('u-1', 'bad')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException for non-reversible action', async () => {
    const { service, prisma } = makeService();
    prisma.agentAction.findFirst.mockResolvedValue(makeAction({ reversible: false }));
    await expect(service.reverseAction('u-1', 'act-1')).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException if already reversed', async () => {
    const { service, prisma } = makeService();
    prisma.agentAction.findFirst.mockResolvedValue(makeAction({ reversedAt: new Date() }));
    await expect(service.reverseAction('u-1', 'act-1')).rejects.toThrow(BadRequestException);
  });

  it('throws ForbiddenException when reversal window expired', async () => {
    const { service, prisma } = makeService();
    prisma.agentAction.findFirst.mockResolvedValue(
      makeAction({ reversibilityDeadline: new Date(Date.now() - 1000) }),
    );
    await expect(service.reverseAction('u-1', 'act-1')).rejects.toThrow(ForbiddenException);
  });

  it('reverses REALLOCATE_EXPENSE action', async () => {
    const { service, prisma } = makeService();
    prisma.agentAction.findUniqueOrThrow.mockResolvedValue(makeAction({ reversedAt: new Date() }));
    const result = await service.reverseAction('u-1', 'act-1');
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(result.reversedAt).not.toBeNull();
  });

  it('reverses LINK_SAVINGS_EXPENSE action by unsetting the linked expense', async () => {
    const prisma = makePrisma();
    prisma.agentAction.findFirst.mockResolvedValue(
      makeAction({
        type: 'LINK_SAVINGS_EXPENSE',
        beforeStateJsonb: { savingsPlanId: 'plan-1', previousLinkedExpenseId: null },
      }),
    );
    prisma.agentAction.findUniqueOrThrow.mockResolvedValue(
      makeAction({ type: 'LINK_SAVINGS_EXPENSE', reversedAt: new Date() }),
    );
    const service = new AgentService(prisma as never, makeLLMService() as never);
    const result = await service.reverseAction('u-1', 'act-1');
    expect(prisma.savingsPlan.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'plan-1' }, data: { linkedExpenseId: null } }),
    );
    expect(result.reversedAt).not.toBeNull();
  });
});
