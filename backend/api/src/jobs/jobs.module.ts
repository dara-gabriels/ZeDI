import { Module } from '@nestjs/common';
import { ReconciliationJob } from './reconciliation.job';
import { DailyResetJob } from './daily-reset.job';
import { SavingsMaturityJob } from './savings-maturity.job';
import { AgentGeneratorJob } from './agent-generator.job';
import { SavingsModule } from '../savings/savings.module';
import { AgentModule } from '../agent/agent.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [SavingsModule, AgentModule, PrismaModule],
  providers: [ReconciliationJob, DailyResetJob, SavingsMaturityJob, AgentGeneratorJob],
  exports: [ReconciliationJob, DailyResetJob, SavingsMaturityJob, AgentGeneratorJob],
})
export class JobsModule {}
