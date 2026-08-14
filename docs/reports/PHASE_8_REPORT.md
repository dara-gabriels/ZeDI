# Phase 8 Report — Agent

**Status:** Shipped  
**Date:** 2026-04-17

## What shipped

### Backend

| File | Description |
|------|-------------|
| `apps/api/prisma/schema.prisma` | Added `AgentSettings`, `AgentSuggestion`, `AgentAction` models; `AgentSuggestionType`, `AgentSuggestionPriority`, `AgentSuggestionStatus` enums. Back-references on `User`. |
| `apps/api/src/agent/agent.service.ts` | `getSettings`, `updateSettings`, `generateSuggestions` (rules engine), `listSuggestions`, `approveSuggestion` (executes action + writes `AgentAction`), `rejectSuggestion`, `listActions`, `reverseAction`. |
| `apps/api/src/agent/agent.controller.ts` | 8 JWT-guarded endpoints: GET/PATCH settings, GET suggestions, POST generate, POST approve/:id, POST reject/:id, GET actions, POST actions/:id/reverse. |
| `apps/api/src/agent/agent.module.ts` | Module wiring. |
| `apps/api/src/jobs/agent-generator.job.ts` | BullMQ job scheduled daily at 08:00 UTC — iterates all users with `agentSettings.enabled = true` and calls `generateSuggestions`. |
| `apps/api/src/jobs/jobs.module.ts` | Added `AgentGeneratorJob`. |
| `apps/api/src/app.module.ts` | Added `AgentModule`. |
| `apps/api/src/agent/agent.service.test.ts` | 18 unit tests (all pass). |

### Frontend

| File | Description |
|------|-------------|
| `apps/web/src/lib/api.ts` | Added `AgentSettingsData`, `AgentSuggestionData`, `AgentActionData` interfaces and 8 API functions. |
| `apps/web/src/app/components/Agent.tsx` | Full rewrite — fetches live suggestions, approve/reject flows, action history view with undo button, generate suggestions on demand. Removed all `mockAgentSuggestions` references. |
| `apps/web/src/app/components/AgentSettings.tsx` | Full rewrite — loads/saves real `AgentSettings` from API, optimistic toggle updates, suggest-only default mode explained. |

## Invariants enforced

- **§2.5** Default mode is `suggest-only` (agent settings default `enabled=true`, no automations on). Every automation is independently opt-in.
- **§2.5** Every executed action records reason, before/after state, reversibility flag, and reversal deadline (24h window).
- **§2.5** `reversible = false` actions (BILL_REMINDER) cannot be reversed — controller returns `BadRequestException`.
- Enum pattern: `import type { AgentSuggestionType, ... }` + `const STATUS = { ... as AgentSuggestionStatus }`.

## Suggestion rules (v1 — rules-based)

| Rule | Trigger | Priority |
|------|---------|----------|
| `REALLOCATE_EXPENSE` | Expense pct_spent ≥ 70% with a healthy donor expense available | HIGH |
| `ALLOCATE_UNALLOCATED` | Wallet.unallocatedKobo > 10,000 kobo (₦100) | MEDIUM |
| `BILL_REMINDER` | RecurringBill.nextDueDate ≤ 3 days away | HIGH |

Deduplication: existing PENDING suggestions for the same target are not recreated.

## What was deferred

- **ML/pattern-based suggestions** — v1 is rules-only; Phase 8.1 can add spending-trend analysis.
- **Auto-execution** (autoAllocate, autoFundBills, autoPayServices) — settings are persisted but the automation trigger loop (runs on deposit webhook / daily) is wired in Phase 10 (Notifications).
- **Push notifications for new suggestions** — Phase 10.

## Tests

```
src/agent/agent.service.test.ts  18 passed (18)
```

## How to roll back

Remove `AgentModule` from `AppModule`, drop the `agent_settings`, `agent_suggestions`, `agent_actions` tables, revert `Agent.tsx` and `AgentSettings.tsx` to mock versions.
