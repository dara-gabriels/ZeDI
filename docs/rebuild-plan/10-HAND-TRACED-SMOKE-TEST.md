# Hand-Traced Smoke Test — Tree Spend, Savings Creation, Agent Suggestion

No dev server, browser, or `tsc` is available in this environment, so this is the next best
thing: every field name, type, and control-flow branch across three critical flows was traced
by hand from the React component through the API client, through the NestJS controller, into
the service layer, and back — the same checks a browser click-through plus `tsc --noEmit`
would catch, done manually instead. One real bug was found and fixed in the process.

## Admin console — checked for Tree/Savings/Agent parity gaps

**Finding: none exist, by design.** `frontend/admin/src/app/` contains exactly five surfaces:
`dashboard`, `kyc`, `login`, `tickets`, `users`. Grepped all of them for any reference to
expense/wallet/balance/savings/tree data — zero matches. The admin console is a KYC-review and
support-ticket tool for ops staff, not a mirror of the end-user app. There is nothing to update
there for the Tree/Savings/Agent changes because it never surfaced that data in the first
place. Worth confirming this is the intended scope going forward (e.g., "can support see a
user's Tree/savings state while resolving a ticket" is a legitimate product question) but it's
a scope decision, not a bug this pass introduced or needs to fix.

## Flow 1: Tree spend — traced end-to-end

1. `SpendSheet` mounts → `apiGetTreeSummary()` → `GET /v1/tree` → `TreeController.getSummary`
   → `TreeService.getSummary`. Verified the response shape field-for-field against
   `TreeSummaryData`/`TreeMemberData` in `lib/api.ts` — `treeExpenseId`, `treeBalanceKobo`,
   `totalAllocatedKobo`, `totalSpentKobo`, `members[]`, `allocators[]` all match exactly what
   `memberToDto`/`allocatorToDto` actually return. No mismatches.
2. User opens "Regular Spend" → picks an expense from `activeExpenses`. Confirmed Tree
   **does** appear in this list — nothing filters `isSystem` expenses out of the generic
   picker, and `Expense.status` defaults to `ACTIVE` in the schema, so Tree is reachable this
   way even though `TreeSheet.tsx` itself has no dedicated "spend from Tree" button. **Noted as
   a UX rough edge, not a bug** — a user managing Tree wouldn't necessarily think to find it
   via the generic Spend flow. Worth a follow-up: either add a direct entry point from
   `TreeSheet.tsx`, or confirm the generic-picker path is intentional.
3. `isTreeSpend` computed as `expense.id === treeExpenseId` — correct comparison, confirmed
   `TreeService.getTreeExpense` always seeds `system-tree-${userId}` at signup
   (`ExpenseService.seedSystemExpenses`, called from `AuthService.completeSignup`), so
   `treeExpenseId` is never null for an onboarded user.
4. Member picker renders `treeMembers` (pre-filtered to `status === 'ACTIVE'`), showing
   `remainingKobo` per member — **this is the field that was permanently stuck at
   `allocatedKobo` before Phase 0.5's fix**, since nothing updated `spentKobo`. Confirmed the
   whole chain now closes correctly: `SpendService` → atomic `tree_members` UPDATE →
   `memberToDto` computes `remainingKobo = allocatedKobo - spentKobo` → shows up correctly here.
5. Continue button correctly disabled until a member is selected
   (`isTreeSpend && !selectedTreeMemberId`).
6. Submit → `apiInitiateSpend({..., treeMemberId})` → `POST /v1/spend` → `SpendController`'s
   DTO includes `treeMemberId?: string`, passed through unchanged to
   `SpendService.initiateSpend`. Field name matches exactly on both sides
   (`treeMemberId`, not `memberId` or any other variant — checked deliberately, since a
   mismatch here would silently send `undefined` and trip the backend's "required" guard).
7. Confirmed the security check: `treeMember.findFirst({ where: { id, userId } })` scopes to
   the *spending* user's own members — you can't attribute a spend to someone else's Tree
   member by guessing an ID.

**Verdict: correct end-to-end.** One UX-only observation (no direct Tree→Spend entry point),
not a functional bug.

## Flow 2: Savings creation — traced end-to-end, one bug found and fixed

1. `CreateSavingsPlanSheet`'s `maturityDestination` selector → `apiCreateSavingsPlan` →
   `POST /v1/savings` → `SavingsController.create` → `SavingsService.create`. Traced the
   three-way branch (`''` → both undefined, `'__wallet__'` → `payoutToWallet: true` only,
   expense id → `linkedExpenseId` only) against the backend's actual priority order
   (`linkedExpenseId` wins, then `payoutToWallet`, then auto-create) — matches exactly.
2. Confirmed `SavingsService.create` persists `payoutToWallet: input.payoutToWallet ?? false`
   and the response DTO includes it — matches `SavingsPlanData.payoutToWallet` in `lib/api.ts`.
3. **Bug found**: `Plans.tsx` (the screen that actually lists created plans) had two display
   spots that assumed maturity *always* goes to an expense:
   - The "Linked to X" badge only ever checked `linkedExpenseName` — a `payoutToWallet: true`
     plan showed no indication at all of where its money would go.
   - The matured-plans list showed **`"Transferred to " + (linkedExpenseName ?? "destination
     expense")`** — for a wallet-routed plan, this is not just incomplete, it's **actively
     wrong**: it would tell the user their matured savings went to "destination expense" when
     it actually went straight to their wallet. Fixed both spots to branch correctly across
     all three destinations (linked expense / wallet / auto-created expense).
4. Noted but not fixed: the auto-created-destination case still can't show *which* auto-created
   expense the funds landed in (`autoDestExpenseId` is tracked in the DB but never joined into
   the DTO) — pre-existing gap, unrelated to this session's changes, now falls back to the
   generic "an auto-created expense" wording rather than silently claiming a specific wrong name.
5. `onCreated` callback in `Plans.tsx` just prepends the returned `SavingsPlanData` to state —
   no field-shape assumptions beyond the type, which now includes `payoutToWallet`. Clean.

**Verdict: one real, user-facing bug found and fixed** (the matured-plan destination text).
This is exactly the kind of thing a browser click-through would have caught immediately —
worth flagging that hand-tracing missed it on the *first* pass (Phase 1 frontend wiring) and
only surfaced now on a dedicated verification pass. That's a useful data point on the limits of
hand-tracing versus an actual browser: it works, but it's easier to miss a display-only
consumer of a field than a compile error would be.

## Flow 3: Agent suggestion approval — traced end-to-end

1. `Agent.tsx` renders suggestions generically (confirmed again, no change needed).
2. `apiApproveAgentSuggestion(id)` → `POST /v1/agent/suggestions/:id/approve` →
   `AgentController.approveSuggestion` → `AgentService.approveSuggestion` → branches on
   `meta.type === 'LINK_SAVINGS_EXPENSE'` → `executeLinkSavingsExpense`.
3. Confirmed the "already linked" guard (`BadRequestException`) propagates correctly: NestJS's
   exception filter serializes it as `{statusCode, message, error}`, `lib/api.ts`'s `request()`
   extracts `body.message` into `ApiError`, and `Agent.tsx`'s `handleApprove` catch block
   toasts `err.message` — the specific "This plan already has a linked expense." text reaches
   the user, not a generic failure message.
4. Confirmed `approveSuggestion`'s final `findUniqueOrThrow` + `suggestionToDto` re-fetch
   correctly reflects `status: 'EXECUTED'` after the branch runs, regardless of which
   suggestion type executed — no special-casing needed on the read side.
5. Confirmed `LinkSavingsExpenseMeta`'s fields are all strings (no raw `bigint` in the
   metadata object) — this matters because `bigint` doesn't survive `JSON.stringify` and would
   have thrown at serialization time, not been caught by any type check.

**Verdict: correct end-to-end**, no issues found.

## Summary

| Flow | Result |
|---|---|
| Tree spend | ✅ Correct end-to-end. One UX observation (no dedicated entry point in TreeSheet), not a bug. |
| Savings creation | 🔧 One real bug found and fixed — matured-plan display text was actively wrong for wallet-routed plans. |
| Agent suggestion approval | ✅ Correct end-to-end, including error-message propagation. |
| Admin console | ✅ No parity gap — it has no Tree/Savings/Agent surfaces at all, by design. |

This is as close to a real smoke test as is possible without a running environment. The one bug
this pass caught (and the earlier passes didn't) is a good argument for actually running this
in a browser once Phase 1's Docker/CI is exercised for real — hand-tracing is thorough for
logic and contracts, but a display-only consumer of a field is exactly the kind of thing that's
easy to miss without seeing the rendered screen.
