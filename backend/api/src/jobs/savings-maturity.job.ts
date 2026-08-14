import { Injectable, Logger, OnModuleInit, Inject } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { SavingsService } from '../savings/savings.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import type Redis from 'ioredis';

const QUEUE_NAME = 'savings-maturity';

@Injectable()
export class SavingsMaturityJob implements OnModuleInit {
  private readonly logger = new Logger(SavingsMaturityJob.name);
  private queue!: Queue;
  private worker!: Worker;

  constructor(
    private readonly savingsService: SavingsService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  onModuleInit() {
    const connection = this.redis;

    this.queue = new Queue(QUEUE_NAME, { connection });

    this.worker = new Worker<void, { matured: number; renewed: number }>(
      QUEUE_NAME,
      async (_job: Job) => this.savingsService.matureAllDuePlans(),
      { connection },
    );

    this.worker.on('completed', (_, result) => {
      this.logger.log(
        `Savings maturity run: ${result.matured} matured, ${result.renewed} auto-renewed`,
      );
    });

    this.worker.on('failed', (_, err) => {
      this.logger.error(`Savings maturity job failed: ${err.message}`);
    });

    // Run daily at 01:30 UTC (just after reconciliation)
    void this.queue.add(
      'daily',
      {},
      {
        repeat: { pattern: '30 1 * * *' },
        jobId: 'daily-savings-maturity',
      },
    );

    this.logger.log('Savings maturity job scheduled (daily 01:30 UTC)');
  }

  async triggerNow(): Promise<{ matured: number; renewed: number }> {
    return this.savingsService.matureAllDuePlans();
  }
}
