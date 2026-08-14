import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { WalletModule } from './wallet/wallet.module';
import { NotificationsModule } from './notifications/notifications.module';
import { JobsModule } from './jobs/jobs.module';
import { AgentAutomationProcessor } from './agent/agent-automation.processor';

/**
 * Bootstrapped by backend/worker/src/main.ts via
 * NestFactory.createApplicationContext — NOT imported by the API's
 * AppModule, and deliberately does not import anything HTTP-specific
 * (no Fastify adapter, no Helmet, no controllers, no ThrottlerModule).
 *
 * This is the other half of the Phase 3 worker/API split — see
 * docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md for the full rationale,
 * including why this reuses backend/api's actual service classes (via a
 * cross-package source import, resolved at runtime through ts-node +
 * tsconfig path mapping — NOT a compiled build dependency; see that doc for
 * exactly why, and what to verify first).
 *
 * JobsModule brings in the four pure-cron jobs unchanged (DailyResetJob,
 * ReconciliationJob, SavingsMaturityJob, AgentGeneratorJob) — their
 * onModuleInit() still does exactly what it always did (Queue + Worker +
 * cron schedule), just now running in this process instead of the API's.
 *
 * AgentAutomationProcessor is provided directly here (not via AgentModule,
 * which no longer has it) because it needs AllocationService
 * (WalletModule) and NotificationsService (NotificationsModule) — imported
 * here, not in the API's AgentModule, which is exactly the point: those
 * dependencies now only need to be satisfied in the process that actually
 * runs the Worker.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    WalletModule,
    NotificationsModule,
    JobsModule,
  ],
  providers: [AgentAutomationProcessor],
})
export class WorkerBootstrapModule {}
