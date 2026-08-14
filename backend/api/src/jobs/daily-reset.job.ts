import { Injectable, Logger, OnModuleInit, Inject } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import type Redis from 'ioredis';

const QUEUE_NAME = 'daily-reset';

@Injectable()
export class DailyResetJob implements OnModuleInit {
  private readonly logger = new Logger(DailyResetJob.name);
  private queue!: Queue;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  onModuleInit() {
    this.queue = new Queue(QUEUE_NAME, { connection: this.redis });

    new Worker(
      QUEUE_NAME,
      async () => {
        const updated = await this.prisma.expense.updateMany({
          data: { spentTodayKobo: BigInt(0) },
        });
        this.logger.log(`Daily reset: cleared spentTodayKobo for ${updated.count} expenses`);
      },
      { connection: this.redis },
    );

    // Schedule daily at midnight Lagos time (UTC+1 → run at 23:00 UTC)
    void this.queue.upsertJobScheduler('daily-reset-cron', { pattern: '0 23 * * *' }, {
      name: 'reset-spent-today',
      data: {},
    });

    this.logger.log('DailyResetJob scheduled: 0 23 * * *');
  }
}
