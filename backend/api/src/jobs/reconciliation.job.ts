import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { Inject } from '@nestjs/common';
import type Redis from 'ioredis';

const QUEUE_NAME = 'reconciliation';

interface ReconciliationResult {
  usersChecked: number;
  discrepancies: Array<{
    userId: string;
    walletId: string;
    storedKobo: string;
    derivedKobo: string;
    deltaKobo: string;
  }>;
}

@Injectable()
export class ReconciliationJob implements OnModuleInit {
  private readonly logger = new Logger(ReconciliationJob.name);
  private queue!: Queue;
  private worker!: Worker;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  onModuleInit() {
    const connection = this.redis;

    this.queue = new Queue(QUEUE_NAME, { connection });

    // Worker processes reconciliation jobs
    this.worker = new Worker<void, ReconciliationResult>(
      QUEUE_NAME,
      async (_job: Job) => this.runReconciliation(),
      { connection },
    );

    this.worker.on('completed', (job, result) => {
      if (result.discrepancies.length > 0) {
        this.logger.error(
          `Reconciliation found ${result.discrepancies.length} discrepancies: ${JSON.stringify(result.discrepancies)}`,
        );
        // TODO Phase 14: page on-call via PagerDuty
      } else {
        this.logger.log(
          `Reconciliation OK — ${result.usersChecked} wallets checked, zero discrepancies`,
        );
      }
    });

    this.worker.on('failed', (job, err) => {
      this.logger.error(`Reconciliation job failed: ${err.message}`);
    });

    // Schedule nightly at 02:00 WAT (01:00 UTC)
    void this.queue.add(
      'nightly',
      {},
      {
        repeat: { pattern: '0 1 * * *' }, // cron: 01:00 UTC daily
        jobId: 'nightly-reconciliation',
      },
    );

    this.logger.log('Reconciliation job scheduled (nightly 01:00 UTC)');
  }

  /** Run immediately (for testing or manual triggers). */
  async triggerNow(): Promise<ReconciliationResult> {
    return this.runReconciliation();
  }

  private async runReconciliation(): Promise<ReconciliationResult> {
    this.logger.log('Starting nightly reconciliation…');

    const wallets = await this.prisma.wallet.findMany({
      select: { id: true, userId: true, unallocatedKobo: true },
    });

    const discrepancies: ReconciliationResult['discrepancies'] = [];

    for (const wallet of wallets) {
      // Derive balance from ledger: sum(CREDIT) - sum(DEBIT) for wallet_unallocated account
      const account = await this.prisma.ledgerAccount.findUnique({
        where: { type_referenceId: { type: 'wallet_unallocated', referenceId: wallet.id } },
      });

      if (!account) continue;

      const [credits, debits] = await Promise.all([
        this.prisma.ledgerEntry.aggregate({
          where: { accountId: account.id, direction: 'CREDIT' },
          _sum: { amountKobo: true },
        }),
        this.prisma.ledgerEntry.aggregate({
          where: { accountId: account.id, direction: 'DEBIT' },
          _sum: { amountKobo: true },
        }),
      ]);

      const derivedKobo =
        (credits._sum.amountKobo ?? BigInt(0)) - (debits._sum.amountKobo ?? BigInt(0));

      if (derivedKobo !== wallet.unallocatedKobo) {
        discrepancies.push({
          userId: wallet.userId,
          walletId: wallet.id,
          storedKobo: wallet.unallocatedKobo.toString(),
          derivedKobo: derivedKobo.toString(),
          deltaKobo: (wallet.unallocatedKobo - derivedKobo).toString(),
        });
      }
    }

    return { usersChecked: wallets.length, discrepancies };
  }
}
