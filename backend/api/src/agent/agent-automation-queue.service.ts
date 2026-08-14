import { Injectable, Logger, OnModuleInit, Inject } from '@nestjs/common';
import { Queue } from 'bullmq';
import { REDIS_CLIENT } from '../redis/redis.module';
import type Redis from 'ioredis';

export const AGENT_AUTOMATION_QUEUE_NAME = 'agent-automation';

/**
 * The API-side half of the AgentAutomationJob split (see
 * docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md for the full rationale).
 * This class ONLY enqueues — it never processes a job itself, so it's safe
 * to run inside the API process without pulling BullMQ Worker (consumer)
 * logic, and its business-logic dependencies (AllocationService,
 * NotificationsService), into the API's module graph.
 *
 * The actual processing (both the daily cron sweep AND jobs enqueued here)
 * happens in AgentAutomationProcessor, registered ONLY in the worker
 * process's bootstrap module.
 */
@Injectable()
export class AgentAutomationQueue implements OnModuleInit {
  private readonly logger = new Logger(AgentAutomationQueue.name);
  private queue!: Queue;

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  onModuleInit() {
    this.queue = new Queue(AGENT_AUTOMATION_QUEUE_NAME, { connection: this.redis });
  }

  /**
   * Called from wallet/webhook.controller.ts and providers/korapay/korapay.controller.ts
   * when a deposit arrives. Previously this was a direct synchronous method
   * call into the same in-process class that also ran the daily cron sweep —
   * now it's a queue write (fast, durable in Redis) and the actual
   * allocation logic runs in the worker process. The webhook handler's
   * response time no longer depends on how many expenses the user has to
   * proportionally allocate across.
   */
  async enqueueInboundDeposit(userId: string, amountKobo: bigint): Promise<void> {
    await this.queue.add('inbound-deposit', {
      userId,
      // BigInt isn't JSON-serializable — BullMQ job data goes through Redis
      // as JSON, so this crosses the process boundary as a string and is
      // converted back to bigint in AgentAutomationProcessor.
      amountKobo: amountKobo.toString(),
    });
    this.logger.log(`Enqueued inbound-deposit job for user ${userId}`);
  }
}
