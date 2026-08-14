# Phase 1 (continued) — Frontend Wiring for New Backend Capability

**Status: done in this pass.** Three frontend gaps closed, matching backend capability added
in Phase 0.5 and the earlier Tree/Savings work.

## 1. Savings maturity destination — three-way selector

`CreateSavingsPlanSheet.tsx`'s single expense-only dropdown became a `maturityDestination`
selector with three options, matching the backend's actual priority order: link to a specific
expense, add to wallet (`payoutToWallet: true`), or auto-create a destination (default,
unchanged). `SavingsPlanData`, `apiCreateSavingsPlan`, and `apiUpdateSavingsPlan` in
`lib/api.ts` all carry `payoutToWallet` now.

Also closed while touching this: **the backend `SavingsController`/`SavingsService.update()`
didn't accept `payoutToWallet` or `linkedExpenseId` at all** — Phase 0.5 built the field but
never wired it into the API layer, and the update endpoint couldn't change either preference
after plan creation. Both fixed — a plan's maturity destination is now editable any time
before it actually matures, which matters given plans can run for months.

## 2. Agent suggestion card — no changes needed

Checked `Agent.tsx` before touching it: it renders suggestions generically from
`title`/`reason`/`impact`/`priority` with no per-type branching, so the new
`LINK_SAVINGS_EXPENSE` suggestion type already renders correctly with zero component changes.
The only fix needed was `AgentSuggestionData.type` in `lib/api.ts`, which had a TypeScript
union that didn't include the new type — cosmetically harmless at runtime (JS doesn't enforce
it) but would have been a type error the moment anyone touched that field in strict mode.

## 3. Tree member picker in the spend flow — the important one

This was the actual blocker: `SpendService.initiateSpend` (Phase 0.5) now *requires*
`treeMemberId` when spending from the Tree expense, and the web app had no way to provide one.
Without this fix, spending from Tree would have been completely broken end-to-end — the
backend would reject every request.

`SpendSheet.tsx` now:
- Fetches `apiGetTreeSummary()` once on mount to learn `treeExpenseId` and the active member
  list (with each member's `remainingKobo`, so the picker shows what's actually available).
- Detects `isTreeSpend` by comparing the selected expense's id against `treeExpenseId`.
- Shows a member picker (name, relationship, remaining balance) when spending from Tree,
  required before the flow can proceed — the Continue button is disabled without a selection,
  matching the pattern already used for other required fields in this component.
- Passes `treeMemberId` through `apiInitiateSpend`, and displays the selected member on the
  confirmation screen for clarity before PIN entry.

## What's still not covered

- `TreeSheet.tsx` itself wasn't touched — it handles allocating *to* members, which didn't
  change. Only the *spending* flow needed the new picker.
- The admin console (`frontend/admin`) wasn't checked for any Tree/Savings/Agent surfaces that
  might need equivalent updates — out of scope for this pass, worth a follow-up check.
- No visual/manual testing happened (no dev server available in this environment) — these
  changes are traced by hand against the component logic and the API contracts, not verified
  by actually running the app. Worth an explicit smoke test pass once Phase 1's Docker/CI
  scaffolding is exercised for real.
