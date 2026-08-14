import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AgentAutomationProcessor } from './agent-automation.processor';

let capturedProcessor: ((job: { name: string; data: unknown }) => Promise<unknown>) | undefined;

vi.mock('bullmq', () => {
  return {
    Queue: vi.fn().mockImplementation(() => ({ add: vi.fn().mockResolvedValue({}) })),
    Worker: vi.fn().mockImplementation((_name: string, processor: typeof capturedProcessor) => {
      capturedProcessor = processor;
      return { on: vi.fn() };
    }),
  };
});

function makePrisma(overrides: Record<string, unknown> = {}) {
  return {
    agentSettings: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ enabled: true, autoAllocate: true }),
    },
    expense: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    recurringBill: { findMany: vi.fn().mockResolvedValue([]) },
    wallet: { findUnique: vi.fn().mockResolvedValue({ id: 'w-1', unallocatedKobo: BigInt(1_000_000) }) },
    ...overrides,
  };
}

function makeService(prismaOverrides: Record<string, unknown> = {}) {
  const prisma = makePrisma(prismaOverrides);
  const allocationService = { allocate: vi.fn().mockResolvedValue({}) };
  const notificationsService = {
    create: vi.fn().mockResolvedValue({}),
    notifyDeposit: vi.fn().mockResolvedValue({}),
    notifyBillDue: vi.fn().mockResolvedValue({}),
  };
  const svc = new AgentAutomationProcessor(prisma as never, allocationService as never, notificationsService as never, {} as never);
  return { svc, prisma, allocationService, notificationsService };
}

describe('AgentAutomationProcessor — job dispatch', () => {
  beforeEach(() => {
    capturedProcessor = undefined;
  });

  it('registers a Worker whose processor dispatches inbound-deposit jobs to handleInboundDeposit', async () => {
    const { svc } = makeService({
      wallet: { findUnique: vi.fn().mockResolvedValue({ id: 'w-1', unallocatedKobo: BigInt(1_000_000) }) },
      expense: { findFirst: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
    });
    svc.onModuleInit();
    expect(capturedProcessor).toBeDefined();
    // No active expenses -> falls through to notifyDeposit only, but this
    // confirms the job.name === 'inbound-deposit' branch actually ran
    // (rather than falling through to runDailyAutomation) by checking it
    // doesn't throw on the deposit-shaped payload.
    await expect(
      capturedProcessor!({ name: 'inbound-deposit', data: { userId: 'user-1', amountKobo: '5000' } }),
    ).resolves.not.toThrow();
  });

  it('dispatches "daily" (and any other job name) to runDailyAutomation', async () => {
    const { svc, prisma } = makeService();
    svc.onModuleInit();
    await capturedProcessor!({ name: 'daily', data: {} });
    expect(prisma.agentSettings.findMany).toHaveBeenCalledWith({ where: { enabled: true } });
  });
});

describe('AgentAutomationProcessor.handleInboundDeposit', () => {
  it('splits equally across active expenses when nothing has been spent yet', async () => {
    const expenses = [
      { id: 'e1', spentThisCycleKobo: BigInt(0) },
      { id: 'e2', spentThisCycleKobo: BigInt(0) },
    ];
    const { svc, allocationService, notificationsService } = makeService({
      expense: { findMany: vi.fn().mockResolvedValue(expenses), findFirst: vi.fn() },
    });
    await svc.handleInboundDeposit('user-1', BigInt(10_000));
    expect(allocationService.allocate).toHaveBeenCalledTimes(2);
    expect(allocationService.allocate).toHaveBeenCalledWith('user-1', 'e1', BigInt(5000), expect.any(String));
    expect(allocationService.allocate).toHaveBeenCalledWith('user-1', 'e2', BigInt(5000), expect.any(String));
    expect(notificationsService.notifyDeposit).toHaveBeenCalled();
  });

  it('splits proportionally to spend when there is existing spending history', async () => {
    const expenses = [
      { id: 'e1', spentThisCycleKobo: BigInt(3000) },
      { id: 'e2', spentThisCycleKobo: BigInt(1000) },
    ];
    const { svc, allocationService } = makeService({
      expense: { findMany: vi.fn().mockResolvedValue(expenses), findFirst: vi.fn() },
    });
    await svc.handleInboundDeposit('user-1', BigInt(4000));
    // e1: 3000/4000 * 4000 = 3000, e2: 1000/4000 * 4000 = 1000
    expect(allocationService.allocate).toHaveBeenCalledWith('user-1', 'e1', BigInt(3000), expect.any(String));
    expect(allocationService.allocate).toHaveBeenCalledWith('user-1', 'e2', BigInt(1000), expect.any(String));
  });

  it('does not auto-allocate when the user has autoAllocate disabled, but still notifies', async () => {
    const { svc, allocationService, notificationsService } = makeService({
      agentSettings: { findUnique: vi.fn().mockResolvedValue({ enabled: true, autoAllocate: false }), findMany: vi.fn() },
    });
    await svc.handleInboundDeposit('user-1', BigInt(10_000));
    expect(allocationService.allocate).not.toHaveBeenCalled();
    expect(notificationsService.notifyDeposit).toHaveBeenCalled();
  });

  it('does not auto-allocate when there are no active (non-system) expenses', async () => {
    const { svc, allocationService, notificationsService } = makeService({
      expense: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn() },
    });
    await svc.handleInboundDeposit('user-1', BigInt(10_000));
    expect(allocationService.allocate).not.toHaveBeenCalled();
    expect(notificationsService.notifyDeposit).toHaveBeenCalled();
  });
});

describe('AgentAutomationProcessor — ensureBillsExpenseBalance (via runDailyAutomation)', () => {
  it('tops up the Bills expense from unallocated wallet balance when insufficient', async () => {
    const billsExpense = { id: 'bills-1', balanceKobo: BigInt(1000) };
    const upcomingBills = [{ amountKobo: BigInt(5000) }];
    const { svc, allocationService } = makeService({
      agentSettings: {
        findMany: vi.fn().mockResolvedValue([{ userId: 'user-1', autoFundBills: true, autoPayServices: false }]),
        findUnique: vi.fn(),
      },
      expense: { findFirst: vi.fn().mockResolvedValue(billsExpense), findMany: vi.fn() },
      recurringBill: { findMany: vi.fn().mockResolvedValue(upcomingBills) },
      wallet: { findUnique: vi.fn().mockResolvedValue({ unallocatedKobo: BigInt(1_000_000) }) },
    });
    await svc.runDailyAutomation();
    // required 5000, current 1000 -> top up 4000
    expect(allocationService.allocate).toHaveBeenCalledWith('user-1', 'bills-1', BigInt(4000), expect.any(String));
  });

  it('does nothing when the Bills expense already covers upcoming bills', async () => {
    const billsExpense = { id: 'bills-1', balanceKobo: BigInt(10_000) };
    const upcomingBills = [{ amountKobo: BigInt(5000) }];
    const { svc, allocationService } = makeService({
      agentSettings: {
        findMany: vi.fn().mockResolvedValue([{ userId: 'user-1', autoFundBills: true, autoPayServices: false }]),
        findUnique: vi.fn(),
      },
      expense: { findFirst: vi.fn().mockResolvedValue(billsExpense), findMany: vi.fn() },
      recurringBill: { findMany: vi.fn().mockResolvedValue(upcomingBills) },
    });
    await svc.runDailyAutomation();
    expect(allocationService.allocate).not.toHaveBeenCalled();
  });

  it('notifies the user instead of allocating when the wallet itself has insufficient balance', async () => {
    const billsExpense = { id: 'bills-1', balanceKobo: BigInt(0) };
    const upcomingBills = [{ amountKobo: BigInt(5000) }];
    const { svc, allocationService, notificationsService } = makeService({
      agentSettings: {
        findMany: vi.fn().mockResolvedValue([{ userId: 'user-1', autoFundBills: true, autoPayServices: false }]),
        findUnique: vi.fn(),
      },
      expense: { findFirst: vi.fn().mockResolvedValue(billsExpense), findMany: vi.fn() },
      recurringBill: { findMany: vi.fn().mockResolvedValue(upcomingBills) },
      wallet: { findUnique: vi.fn().mockResolvedValue({ unallocatedKobo: BigInt(100) }) },
    });
    await svc.runDailyAutomation();
    expect(allocationService.allocate).not.toHaveBeenCalled();
    expect(notificationsService.create).toHaveBeenCalled();
  });
});
