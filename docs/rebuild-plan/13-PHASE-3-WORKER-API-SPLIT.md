# Phase 3 (3.0) — Worker/API Split

**Status: implemented properly, still NOT verified.** This is the highest-risk change of the
entire rebuild — the first time this monorepo has a real cross-package runtime dependency, and
this environment has no way to run `pnpm install`/`tsc`/`node`/`docker build` to confirm it
actually boots. This doc went through one revision already: the first version worked around a
build-pipeline gap by running the worker's production code via `ts-node` instead of compiled
output; this version fixes that gap properly instead (see "The fix" below) rather than shipping
the workaround. Read "what to verify before trusting this" before deploying it anywhere real.

## What this fixes

`docs/ARCHITECTURE.md` §8 documented that all five background job classes ran both their
BullMQ `Queue` (producer) *and* `Worker` (consumer) inside the API process, and the dedicated
`backend/worker` container built in Phase 1 did nothing real. This closes that gap.

## The structural refactor (low-risk, done first, independently valuable)

`AgentAutomationJob` was the one job class that couldn't just move wholesale to the worker,
because `handleInboundDeposit` was called as a **direct synchronous method call** from two
webhook handlers (`wallet/webhook.controller.ts`, `providers/korapay/korapay.controller.ts`),
not enqueued. Splitting it into two classes turned out to also fix something else:

- **`AgentAutomationQueue`** (new, `agent/agent-automation-queue.service.ts`) — API-side,
  enqueue-only, no Worker, no business-logic dependencies. Both webhook handlers now call
  `enqueueInboundDeposit(userId, amountKobo)` instead of `handleInboundDeposit(...)` directly —
  a Redis write instead of a synchronous allocation loop, so webhook response time no longer
  depends on how many expenses a user has.
- **`AgentAutomationProcessor`** (renamed from `agent-automation.job.ts`) — worker-only,
  unchanged business logic, now dispatches on `job.name` to handle both the daily cron sweep
  and enqueued `inbound-deposit` jobs on the same queue.

**The side effect worth calling out**: `AgentAutomationQueue` needs nothing but Redis — no
`AllocationService`, no `NotificationsService`. That's what let it live in its own tiny module
(`AgentAutomationQueueModule`) with zero dependency on `WalletModule` or `AgentModule`. Since
the *only* reason `WalletModule ↔ AgentModule` and `ProvidersModule ↔ AgentModule` needed
`forwardRef()` was each side injecting the old combined `AgentAutomationJob`, all **three**
`forwardRef` circular dependencies collapsed once the split was made — not a deliberate goal
going in, but a genuine architectural improvement that fell out of doing the split correctly.
(`WalletModule ↔ ProvidersModule`'s `forwardRef` is unrelated and untouched — that's a real
cycle, `WalletService` needs virtual-account provider adapters.)

This part is ordinary NestJS refactoring, hand-traced the same way as every other change in
this rebuild (see the consistency sweep below) — the risk in this phase is entirely in what
follows.

## The actual process split — and how its risk was reduced

`backend/worker` was previously a bare Node process using raw `bullmq`/`ioredis`, not a NestJS
application at all. Making it run `WorkerBootstrapModule` (a new, slim module in
`backend/api/src/` — imports `PrismaModule`, `RedisModule`, `WalletModule`,
`NotificationsModule`, `JobsModule`, and provides `AgentAutomationProcessor`) means the worker
needs to import a NestJS module that lives in a **different package** (`@zedi/api`).

**This surfaced a previously-undocumented gap while investigating it**: `shared/money` and
`shared/shared-types` both had `"main": "./src/index.ts"` — pointing at raw TypeScript source,
with no build step, and configured for `moduleResolution: "bundler"` (assuming a bundler like
Vite would handle resolution — which is a *different* module system than the plain-Node
CommonJS runtime `backend/api`/`backend/worker` actually use). This worked for type-checking
and for `ts-node`-based dev servers, which resolve `tsconfig.json` `paths` at import time. It
did **not** work for a real `tsc`-compiled production build: TypeScript does not rewrite
non-relative import specifiers to match `paths` in its emitted output, so a compiled
`require('@zedi/money')` would try to resolve via plain Node module resolution, find a raw
`.ts` file, and fail. **This had never actually been exercised** — both packages were confirmed
unused at runtime in `backend/api` back in Phase 0's audit. No compiled production code path in
this repo had ever crossed a package boundary at runtime until this change needed one to.

### The fix (not a workaround this time)

Rather than route around the problem (an earlier version of this change ran the worker's
production build via `ts-node` instead of compiled output — functional, but shipped a larger
image and a transpilation tax on every cold start, and didn't actually fix the underlying gap).
This pass fixes it properly:

- **`shared/money`, `shared/shared-types`, `shared/ledger`** each gained a `tsconfig.build.json`
  (extends the existing bundler-mode `tsconfig.json`, overrides to `module: commonjs`,
  `moduleResolution: node10`, `outDir: dist`) and a `build` script. Their `package.json`
  `main`/`types` now point at `./dist/index.js`/`./dist/index.d.ts` — real compiled output,
  resolvable by plain Node. The original bundler-mode `tsconfig.json` is untouched, so IDE
  support and any future frontend consumption via Vite are unaffected — confirmed neither
  `frontend/web` nor `frontend/admin` imports any of these packages today, so there was nothing
  to risk breaking there.
- **`@zedi/api` (`backend/api`)** gained `"declaration": true` in its `tsconfig.json` (so its
  build now emits `.d.ts` alongside `.js`) and a package.json `exports` map exposing **exactly
  one** subpath: `"./worker-bootstrap.module"`. Deliberately no root `"."` export —
  `require('@zedi/api')` bare should fail, since this package is an app (its own `main.ts` boots
  an HTTP server as a side effect), not a library; only the one legitimate cross-process entry
  point resolves.
- **`backend/worker`** goes back to a proper multi-stage Docker build (build stage compiles
  everything in dependency order, runtime stage copies only compiled `dist/` output) — matching
  the other three services' Dockerfiles instead of being the odd one out. `package.json`'s
  `start` script is `node dist/main.js` again, not a `ts-node` invocation. `ts-node`,
  `ts-node-dev`, and `tsconfig-paths` moved to `devDependencies` — only the `dev` script needs
  them now, matching how every other dev-mode convenience in this repo already works.
- **`backend/worker/tsconfig.json`**'s path mapping narrowed from a wildcard `@zedi/api/*` to
  the single, exact subpath `@zedi/api/worker-bootstrap.module` that's actually exported in
  production — a wildcard would have let dev-mode silently accept imports that couldn't
  possibly resolve once compiled, which is exactly the kind of gap that bit this change in the
  first place.

**Why this is materially lower-risk than the `ts-node` version, even though neither has been
run**: if the build ordering or an export path is wrong, `docker build` now fails loudly, at
build time, with a clear "cannot find module" error — not silently at container startup, and
not as a subtle runtime behavior difference between dev and production. Wrong is now loud.

### Build ordering uses Turborepo's real dependency graph, not a hand-maintained sequence

An earlier version of this Dockerfile hand-sequenced `RUN pnpm --filter <package> build` steps
in a specific order. That's fragile — it silently drifts out of sync if the real dependency
graph ever changes, and it's exactly the kind of thing that's easy to get subtly wrong without
being able to run it. This repo already has Turborepo configured (`turbo.json`, `build` task
with `dependsOn: ["^build"]`), so the Dockerfile now runs
`pnpm exec turbo run build --filter=@zedi/worker...` instead — Turbo computes the correct order
from `@zedi/worker`'s actual `package.json` `dependencies` (`@zedi/api`, `@zedi/shared-types`),
transitively. This is also what makes the earlier concern moot: `@zedi/money` and
`@zedi/ledger` are correctly **excluded** from this build, because neither `@zedi/worker` nor
`@zedi/api` actually declares them as a dependency (they're still not wired into `backend/api`'s
code — the separate, long-standing Phase 0 finding). Their own `tsconfig.build.json`/`build`
script fixes stand on their own merit regardless — ready for whenever that wiring happens —
but nothing forces them into this specific image today, which is the correct outcome, not a
gap. `prisma generate` still runs as an explicit step before the Turbo build, since Prisma
client generation isn't part of Turbo's task graph in this repo.

## What to verify before trusting this in a real deployment

In priority order, because this environment could not run any of these:

1. **`pnpm install` at the repo root succeeds** with the updated dependencies across
   `@zedi/worker`, `@zedi/api`, and `@zedi/shared-types` (and, separately, `@zedi/money`/
   `@zedi/ledger` — not needed for the worker specifically, but worth confirming their new
   `build` scripts work too, since they're now claimed as fixed).
2. **`pnpm --filter @zedi/shared-types build` succeeds** — confirms `tsconfig.build.json`'s
   CommonJS override compiles cleanly against source that was written assuming bundler-mode
   resolution. Same check for `@zedi/money` and `@zedi/ledger` independently, even though
   neither is in the worker's build path.
3. **`pnpm --filter @zedi/api build` succeeds** and actually emits `dist/worker-bootstrap.module.js`
   *and* `dist/worker-bootstrap.module.d.ts` — confirms the `declaration: true` addition took
   effect the way `nest build` (no `nest-cli.json` present, so it should fall through to plain
   `tsc` against `tsconfig.json`) is expected to handle it.
4. **`pnpm exec turbo run build --filter=@zedi/worker...` succeeds** from the repo root —
   confirms Turbo's dependency-graph-based ordering actually builds `@zedi/shared-types` then
   `@zedi/api` then `@zedi/worker`, and that `@zedi/api/worker-bootstrap.module` resolves
   through the real `exports` map once built, not just through the dev-mode `paths` fallback.
5. **`pnpm --filter @zedi/worker start` actually boots** the compiled output
   (`node dist/main.js`) — the real end-to-end test. Confirm: no unresolved module errors, all
   four cron jobs log their "scheduled" message, `AgentAutomationProcessor` logs its "scheduled
   ... and listening" message.
6. **`docker build -f backend/worker/Dockerfile .`** from the repo root — confirms the full
   chain in the actual build-context shape, including the `prisma generate` step and Turbo's
   ordering inside the container.
7. **End-to-end**: trigger a deposit webhook against a running API + worker pair, confirm the
   `inbound-deposit` job actually gets picked up and processed by the worker and the allocation
   happens.

## Consistency sweep performed (the part that IS verified by hand-trace)

- No live code references to the old `AgentAutomationJob` class name remain anywhere (comments
  mentioning it by name for context are fine and expected).
- `JobsModule` removed from the API's `AppModule` — confirmed no other module or controller in
  `backend/api/src` references `ReconciliationJob`/`DailyResetJob`/`SavingsMaturityJob`/
  `AgentGeneratorJob` directly (they were only ever consumed via their own module).
- `AdminModule` doesn't depend on any job class directly — safe to remove from the API's graph.
- Both webhook handlers (Paystack, Korapay) updated consistently: same pattern
  (`enqueueInboundDeposit`, wrapped in try/catch, same log-and-continue-on-failure behavior as
  before).
- The forwardRef sweep (documented above) confirms exactly the 3 AgentModule-related cycles
  disappeared and the 1 unrelated WalletModule↔ProvidersModule cycle is untouched.

## Test coverage added

`agent-automation.job.ts` had **zero** test coverage before this pass — genuinely surprising
for logic that moves real money (the deposit auto-allocation split, the Bills auto-fund
top-up). `agent-automation-queue.service.test.ts` and `agent-automation.processor.test.ts` now
cover: Queue creation, BigInt→string job-data serialization, job-name dispatch routing, the
equal-split vs. proportional-split allocation logic, the auto-allocate-disabled path, the
no-active-expenses path, and all three branches of the Bills auto-fund top-up logic.
