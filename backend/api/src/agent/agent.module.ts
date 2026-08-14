import { Module } from '@nestjs/common';
import { AgentService } from './agent.service';
import { AgentController } from './agent.controller';
import { LLMService } from './llm.service';
import { PrismaModule } from '../prisma/prisma.module';

/**
 * AgentAutomationProcessor (the cron sweep + inbound-deposit handling) used
 * to live here, which is what forced this module into a 3-way circular
 * forwardRef with WalletModule and ProvidersModule (both needed
 * AgentAutomationJob for its enqueue-adjacent API; this module needed
 * WalletModule back for AllocationService). Moving the processor to be
 * worker-only (see agent-automation.processor.ts, worker-bootstrap.module.ts)
 * removed that dependency entirely — AgentService itself never used
 * AllocationService or NotificationsService. See
 * docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md.
 */
@Module({
  imports: [PrismaModule],
  providers: [AgentService, LLMService],
  controllers: [AgentController],
  exports: [AgentService, LLMService],
})
export class AgentModule {}
