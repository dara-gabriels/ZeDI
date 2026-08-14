import { Injectable, Logger, OnModuleInit, Inject } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { AgentService } from '../agent/agent.service';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import type Redis from 'ioredis';

const QUEUE_NAME = 'agent-generator';

@Injectable()
export class AgentGeneratorJob implements OnModuleInit {
  private readonly logger = new Logger(AgentGeneratorJob.name);
  private queue!: Queue;
  private worker!: Worker;

  constructor(
    private readonly agentService: AgentService,
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  onModuleInit() {
    const connection = this.redis;

    this.queue = new Queue(QUEUE_NAME, { connection });

    this.worker = new Worker<void>(
      QUEUE_NAME,
      async (_job: Job) => this.runForAllUsers(),
      { connection },
    );

    this.worker.on('completed', () => {
      this.logger.log('Agent suggestion generation complete');
    });

    this.worker.on('failed', (_, err) => {
      this.logger.error(`Agent generator job failed: ${err.message}`);
    });

    // Run daily at 08:00 UTC
    void this.queue.add(
      'daily',
      {},
      {
        repeat: { pattern: '0 8 * * *' },
        jobId: 'daily-agent-generator',
      },
    );

    this.logger.log('Agent generator job scheduled (daily 08:00 UTC)');
  }

  async runForAllUsers(): Promise<void> {
    // Only generate for users who have agent enabled (or have settings at all)
    const settings = await this.prisma.agentSettings.findMany({
      where: { enabled: true },
    });

    let total = 0;
    for (const s of settings) {
      try {
        const { created } = await this.agentService.generateSuggestions(s.userId);
        total += created;
      } catch (err) {
        this.logger.error(`Failed to generate suggestions for user ${s.userId}: ${(err as Error).message}`);
      }
    }
    this.logger.log(`Agent generator: ${total} suggestions created for ${settings.length} users`);
  }
}
