import { Module, forwardRef } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { AllocationService } from './allocation.service';
import { WalletController } from './wallet.controller';
import { WebhookController } from './webhook.controller';
import { ProvidersModule } from '../providers/providers.module';
import { AgentAutomationQueueModule } from '../agent/agent-automation-queue.module';

@Module({
  // AgentAutomationQueueModule has no dependency on WalletModule (or
  // AgentModule), so it's a plain import — no forwardRef needed. This used
  // to be forwardRef(() => AgentModule) when WebhookController injected the
  // combined AgentAutomationJob; see docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md.
  imports: [forwardRef(() => ProvidersModule), AgentAutomationQueueModule],
  providers: [WalletService, AllocationService],
  controllers: [WalletController, WebhookController],
  exports: [WalletService, AllocationService],
})
export class WalletModule {}
