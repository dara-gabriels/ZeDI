import { Injectable, Logger, OnModuleInit, Inject } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { AllocationService } from '../wallet/allocation.service';
import { NotificationsService } from '../notifications/notifications.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import type Redis from 'ioredis';

const QUEUE_NAME = 'agent-automation'; // must match AGENT_AUTOMATION_QUEUE_NAME in agent-automation-queue.service.ts
const BILLS_EXPENSE_NAME = 'Bills & Utilities';
const DAYS_AHEAD = 3; // Look for bills due in next 3 days

/**
 * WORKER-ONLY. Registered in backend/api/src/worker-bootstrap.module.ts,
 * imported by backend/worker's main.ts — never registered in the API's own
 * AppModule. See docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md.
 *
 * Processes two job types on the same 'agent-automation' queue:
 *   - 'daily'           — the cron sweep this class always ran (auto-fund
 *                          Bills, notify of due bills), self-scheduled here.
 *   - 'inbound-deposit'  — enqueued by AgentAutomationQueue (API-side) when
 *                          a wallet webhook fires. Previously this was
 *                          `handleInboundDeposit` called directly, in-process,
 *                          from the webhook handler; now it's queued and
 *                          processed here instead, in the worker process.
 *
 * All the actual business logic below is UNCHANGED from before the
 * worker/API split — only how it gets triggered changed.
 */
@Injectable()
export class AgentAutomationProcessor implements OnModuleInit {
  private readonly logger = new Logger(AgentAutomationProcessor.name);
  private queue!: Queue;
  private worker!: Worker;

  constructor(
    private readonly prisma: PrismaService,
    private readonly allocationService: AllocationService,
    private readonly notificationsService: NotificationsService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  onModuleInit() {
    const connection = this.redis;

    this.queue = new Queue(QUEUE_NAME, { connection });

    this.worker = new Worker(
      QUEUE_NAME,
      async (job: Job) => {
        if (job.name === 'inbound-deposit') {
          const { userId, amountKobo } = job.data as { userId: string; amountKobo: string };
          return this.handleInboundDeposit(userId, BigInt(amountKobo));
        }
        // 'daily' (cron) and any other/legacy job name fall through to the sweep.
        return this.runDailyAutomation();
      },
      { connection },
    );

    this.worker.on('completed', (job) => {
      this.logger.log(`Agent automation job completed (${job.name})`);
    });

    this.worker.on('failed', (job, err) => {
      this.logger.error(`Agent automation job failed (${job?.name}): ${err.message}`);
    });

    // Run daily at 06:00 UTC (before most bills are typically due)
    void this.queue.add(
      'daily',
      {},
      {
        repeat: { pattern: '0 6 * * *' },
        jobId: 'daily-agent-automation',
      },
    );

    this.logger.log('Agent automation processor scheduled (daily 06:00 UTC) and listening for inbound-deposit jobs');
  }

  async runDailyAutomation(): Promise<void> {
    const settings = await this.prisma.agentSettings.findMany({
      where: { enabled: true },
    });

    for (const s of settings) {
      try {
        await this.processUserAutomation(s.userId, s);
      } catch (err) {
        this.logger.error(`Automation failed for user ${s.userId}: ${(err as Error).message}`);
      }
    }
  }

  private async processUserAutomation(
    userId: string,
    settings: { autoFundBills: boolean; autoPayServices: boolean },
  ): Promise<void> {
    // ── Auto-fund Bills expense ───────────────────────────────────────────────
    if (settings.autoFundBills) {
      await this.ensureBillsExpenseBalance(userId);
    }

    // ── Auto-pay due bills ────────────────────────────────────────────────────
    if (settings.autoPayServices) {
      // Note: Auto-pay requires PIN which we don't have in background job context
      // For now, we notify the user that bills are due and need manual payment
      await this.notifyDueBills(userId);
    }
  }

  private async ensureBillsExpenseBalance(userId: string): Promise<void> {
    const billsExpense = await this.prisma.expense.findFirst({
      where: {
        userId,
        name: BILLS_EXPENSE_NAME,
        isSystem: true,
      },
    });

    if (!billsExpense) {
      this.logger.warn(`Bills expense not found for user ${userId}`);
      return;
    }

    // Calculate required balance for upcoming bills
    const upcomingBills = await this.prisma.recurringBill.findMany({
      where: {
        userId,
        nextDueDate: {
          gte: new Date(),
          lte: new Date(Date.now() + DAYS_AHEAD * 24 * 60 * 60 * 1000),
        },
      },
    });

    if (upcomingBills.length === 0) return;

    const requiredKobo = upcomingBills.reduce(
      (sum, bill) => sum + bill.amountKobo,
      BigInt(0),
    );

    const currentBalance = billsExpense.balanceKobo;

    if (currentBalance >= requiredKobo) {
      this.logger.log(`User ${userId} has sufficient bills balance (${currentBalance} >= ${requiredKobo})`);
      return;
    }

    // Need to top up from unallocated
    const topUpAmount = requiredKobo - currentBalance;

    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (!wallet || wallet.unallocatedKobo < topUpAmount) {
      // Notify user they need to fund their wallet
      await this.notificationsService.create(
        userId,
        'Low Wallet Balance',
        `Your wallet needs ₦${Number(topUpAmount) / 100} to cover upcoming bills. Please add funds.`,
        'BILL_DUE' as never,
        billsExpense.id,
      );
      this.logger.log(`User ${userId} has insufficient wallet balance for bills auto-fund`);
      return;
    }

    // Allocate from unallocated to Bills expense
    const idempotencyKey = `auto-fund-bills-${userId}-${Date.now()}`;
    await this.allocationService.allocate(
      userId,
      billsExpense.id,
      topUpAmount,
      idempotencyKey,
    );

    this.logger.log(`Auto-funded Bills expense with ₦${Number(topUpAmount) / 100} for user ${userId}`);
  }

  private async notifyDueBills(userId: string): Promise<void> {
    const dueBills = await this.prisma.recurringBill.findMany({
      where: {
        userId,
        nextDueDate: {
          gte: new Date(),
          lte: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000), // Due within 24h
        },
      },
    });

    for (const bill of dueBills) {
      await this.notificationsService.notifyBillDue(
        userId,
        bill.description,
        1,
        bill.id,
      );
    }
  }

  /**
   * Called by the worker's job dispatch above for 'inbound-deposit' jobs.
   * Previously called directly, synchronously, from wallet/webhook.controller.ts
   * and providers/korapay/korapay.controller.ts — those now call
   * AgentAutomationQueue.enqueueInboundDeposit() instead. Logic unchanged.
   */
  async handleInboundDeposit(userId: string, amountKobo: bigint): Promise<void> {
    const settings = await this.prisma.agentSettings.findUnique({
      where: { userId },
    });

    if (!settings || !settings.enabled || !settings.autoAllocate) {
      // Still notify about deposit even if auto-allocate is off
      await this.notificationsService.notifyDeposit(userId, amountKobo, `deposit-${Date.now()}`);
      return;
    }

    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) return;

    // Get active expenses to distribute to
    const expenses = await this.prisma.expense.findMany({
      where: {
        userId,
        status: 'ACTIVE',
        isSystem: false, // Don't auto-allocate to Tree or Bills
      },
    });

    if (expenses.length === 0) {
      await this.notificationsService.notifyDeposit(userId, amountKobo, `deposit-${Date.now()}`);
      return;
    }

    // Distribute proportionally based on spentThisCycle ratio
    const totalSpent = expenses.reduce((sum, e) => sum + e.spentThisCycleKobo, BigInt(0));

    if (totalSpent === BigInt(0)) {
      // Equal distribution if no spending yet
      const perExpense = amountKobo / BigInt(expenses.length);
      for (const exp of expenses) {
        const key = `auto-alloc-${userId}-${exp.id}-${Date.now()}`;
        await this.allocationService.allocate(userId, exp.id, perExpense, key);
      }
    } else {
      // Proportional distribution
      for (const exp of expenses) {
        const ratio = Number(exp.spentThisCycleKobo) / Number(totalSpent);
        const allocAmount = BigInt(Math.floor(Number(amountKobo) * ratio));
        if (allocAmount > BigInt(0)) {
          const key = `auto-alloc-${userId}-${exp.id}-${Date.now()}`;
          await this.allocationService.allocate(userId, exp.id, allocAmount, key);
        }
      }
    }

    await this.notificationsService.notifyDeposit(userId, amountKobo, `deposit-${Date.now()}`);
    this.logger.log(`Auto-allocated ₦${Number(amountKobo) / 100} deposit for user ${userId}`);
  }
}
