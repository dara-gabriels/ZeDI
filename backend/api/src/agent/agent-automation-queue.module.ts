import { Module } from '@nestjs/common';
import { AgentAutomationQueue } from './agent-automation-queue.service';
import { RedisModule } from '../redis/redis.module';

/**
 * Deliberately separate from AgentModule. AgentAutomationQueue has no
 * dependency on AllocationService/NotificationsService/AgentService — only
 * Redis — so this module doesn't need WalletModule, NotificationsModule, or
 * AgentModule at all. That's what lets WalletModule and ProvidersModule
 * import it directly (no forwardRef needed) instead of the 3-way circular
 * forwardRef chain (WalletModule ↔ AgentModule, ProvidersModule ↔ AgentModule)
 * that existed when both the queue and the cron/business-logic processor
 * were the same class living in AgentModule.
 */
@Module({
  imports: [RedisModule],
  providers: [AgentAutomationQueue],
  exports: [AgentAutomationQueue],
})
export class AgentAutomationQueueModule {}
