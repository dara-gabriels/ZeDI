/**
 * ZeDI Worker — BullMQ job processor.
 *
 * This process does NOT serve HTTP. It bootstraps a NestJS application
 * *context* (NestFactory.createApplicationContext, not NestFactory.create)
 * from WorkerBootstrapModule, which pulls in exactly the job-processing
 * pieces from @zedi/api: the four pure-cron jobs (daily reset,
 * reconciliation, savings maturity, agent-suggestion generation) plus
 * AgentAutomationProcessor (daily bills auto-fund sweep + inbound-deposit
 * auto-allocation, the latter enqueued by the API's webhook handlers
 * instead of called in-process — see AgentAutomationQueue in @zedi/api).
 *
 * How `@zedi/api/worker-bootstrap.module` resolves, in each mode:
 *   - dev (`pnpm dev`, ts-node-dev): resolved via the
 *     `@zedi/api/worker-bootstrap.module` entry in this package's
 *     tsconfig.json `paths`, pointing directly at the TypeScript source in
 *     ../api/src/. Always fresh, no build step needed.
 *   - production (`pnpm build` then `pnpm start`, i.e. `tsc` then
 *     `node dist/main.js`): `paths` is compile-time-only and is NOT
 *     rewritten in tsc's emitted output, so the compiled `require`
 *     resolves through real Node module resolution instead — @zedi/api's
 *     package.json `exports` map exposes exactly this one subpath, backed
 *     by a real compiled build (`@zedi/api`'s own `nest build`, which now
 *     emits declarations too). This requires @zedi/api (and the shared
 *     packages it depends on) to have already been built — see this
 *     package's Dockerfile for the required build order, and
 *     docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md for the full
 *     history of why this needed fixing (this repo's shared packages had
 *     never actually been proven to resolve correctly in a compiled build
 *     before this — nothing crossed a package boundary at runtime until
 *     this worker did).
 *
 * MUST be verified with a real `pnpm install && pnpm --filter @zedi/worker
 * build && pnpm --filter @zedi/worker start` before this is trusted in any
 * real deployment — this environment could not run that command to confirm
 * it end-to-end.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { WorkerBootstrapModule } from '@zedi/api/worker-bootstrap.module';

async function bootstrap() {
  const logger = new Logger('Worker');

  const app = await NestFactory.createApplicationContext(WorkerBootstrapModule, {
    logger: ['error', 'warn', 'log'],
  });

  // Nothing else to do — every job class's own onModuleInit() (already run
  // by the line above, as part of Nest instantiating the module graph)
  // registers its Queue, Worker, and cron schedule. This process just needs
  // to stay alive so those Workers keep listening.
  logger.log('ZeDI Worker running — job processors registered via WorkerBootstrapModule');

  const shutdown = async (signal: string) => {
    logger.log(`Received ${signal}, shutting down gracefully…`);
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Worker failed to start:', err);
  process.exit(1);
});
