# Phase 7 Report — Tree

**Status:** Shipped  
**Date:** 2026-04-17

## What shipped

### Backend

| File | Description |
|------|-------------|
| `apps/api/prisma/schema.prisma` | Added `TreeMember` model (id, userId, treeExpenseId, name, relationship, allocatedKobo, spentKobo, status `TreeMemberStatus`, timestamps) and `TreeAllocator` model (id, recipientUserId, allocatorName, allocatorRelationship, totalAllocatedKobo, lastAllocatedAt). Back-references on `User` and `Expense`. |
| `apps/api/src/tree/tree.service.ts` | `getSummary`, `addMember`, `updateMember`, `toggleMember`, `allocateToMember(AndReturnDto)`, `recordIncomingAllocation`. Tree expense looked up via deterministic ID `system-tree-${userId}`. |
| `apps/api/src/tree/tree.controller.ts` | `GET /v1/tree`, `POST /v1/tree/members`, `PATCH /v1/tree/members/:id`, `POST /v1/tree/members/:id/toggle`, `POST /v1/tree/members/:id/allocate`, `POST /v1/tree/allocators`. All JWT-guarded. |
| `apps/api/src/tree/tree.module.ts` | Module wiring (PrismaModule + AuthModule imports). |
| `apps/api/src/app.module.ts` | Added `TreeModule`. |
| `apps/api/src/tree/tree.service.test.ts` | 19 unit tests covering all service methods (all pass). |

### Frontend

| File | Description |
|------|-------------|
| `apps/web/src/lib/api.ts` | Added `TreeMemberData`, `TreeAllocatorData`, `TreeSummaryData` interfaces and `apiGetTreeSummary`, `apiAddTreeMember`, `apiUpdateTreeMember`, `apiToggleTreeMember`, `apiAllocateToTreeMember`, `apiRecordIncomingTreeAllocation`. |
| `apps/web/src/app/components/TreeSheet.tsx` | Full rewrite — fetches real `apiGetTreeSummary`, live toggle pause/resume, add member form with optional initial allocation, inline allocate modal. Removed all `mockTreeMembers` / `mockTreeAllocators` / `mockWallet.treeBalance` references. |

## Invariants enforced

- **§2.3** Tree is a system expense (`system-tree-${userId}`), not a separate module. Allocation debits the Tree expense balance.
- **§2.14** All amounts stored/transferred as BIGINT kobo. Frontend converts kobo ↔ Naira only for display.
- **TreeMemberStatus enum pattern** — `import type` + `const MEMBER_STATUS = { ACTIVE: 'ACTIVE' as TreeMemberStatus, ... }` so tests pass without `prisma generate`.

## What was deferred

- **Tree member spending** — the `spentKobo` field is incremented by the Spend service when a member's virtual card/spend is debited. The spend path targeting tree members is part of Phase 3 hardening / Phase 4 bills.
- **Tree member virtual cards** — not in scope for Phase 7.
- **Reverse tree UI** — `POST /v1/tree/allocators` endpoint is live; a dedicated "Record incoming allocation" form is deferred to Phase 10 (Activity/notifications).

## Tests

```
src/tree/tree.service.test.ts  19 passed (19)
```

## How to roll back

Remove `TreeModule` from `AppModule`, drop the `TreeMember` and `TreeAllocator` tables via `prisma migrate reset` on a feature branch, revert `TreeSheet.tsx` to the mock version.
