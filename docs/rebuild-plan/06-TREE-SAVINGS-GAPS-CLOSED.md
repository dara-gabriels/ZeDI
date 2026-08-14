# Tree & Savings Flow — Gaps Closed

This documents two feature gaps surfaced by walking through the actual Tree/Savings product
flow against the code (see chat history for the original discussion). Both are now built.
Unlike Phase 0, these are **new capability**, not bug fixes — flagging that distinction
clearly since it changes how they should be reviewed (product/UX sign-off matters here, not
just correctness review).

## 1. Savings maturity can now pay out directly to the wallet

**The gap:** maturity always routed to an expense — either the one explicitly linked
(`linkedExpenseId`), or an auto-created "destination" expense if none was linked. There was no
way to have maturity simply top up `wallet.unallocatedKobo` for the user to allocate manually.

**What was built:**
- `SavingsPlan.payoutToWallet` (new boolean column, default `false` — existing plans are
  unaffected). Migration:
  `backend/api/prisma/migrations/20260722120000_savings_wallet_payout_and_link_suggestion/`.
- `SavingsService.create()` accepts `payoutToWallet` in `CreatePlanInput`; exposed in
  `SavingsPlanDto`.
- `SavingsService.maturePlan()` now branches three ways, in this priority order:
  1. `linkedExpenseId` set → credits that expense (unchanged, existing behavior).
  2. No link, `payoutToWallet: true` → credits `wallet.unallocatedKobo` directly.
  3. No link, `payoutToWallet: false` (default) → auto-creates/reuses a destination expense
     (unchanged, existing behavior).

**What's NOT done yet — this is a backend-only change:**
- The `POST /savings` request DTO / validation layer (wherever the controller validates the
  incoming body) needs `payoutToWallet` added as an accepted optional field — check
  `backend/api/src/savings/savings.controller.ts` and the corresponding frontend form.
- **Frontend UI** for both `frontend/web` (the actual create-plan form) and any admin view
  that displays plan settings needs a toggle/radio for this preference. Right now a user has
  no way to actually set `payoutToWallet: true` unless the client sends it directly.
- Consider whether this preference should be changeable *after* creation (an "edit plan"
  path), not just at creation time — plans can run for months, and preferences change.

## 2. Agent suggestion: "link this savings plan to an expense before it matures"

**The gap:** the agent only generated two suggestion types (reallocate between expenses,
allocate unallocated wallet balance). There was no suggestion that looked at savings plans
approaching maturity without a destination and proactively recommended one — despite this
being explicitly part of the intended "agentic" product behavior.

**What was built:**
- `AgentSuggestionType.LINK_SAVINGS_EXPENSE` (new enum value, same migration as above).
- **Generation rule** (`AgentService.generateSuggestions`, "Rule 4"): for each `ACTIVE` savings
  plan maturing within 14 days with no `linkedExpenseId` and `payoutToWallet: false`, suggest
  linking it to an expense. Target expense is chosen by: (a) name-overlap heuristic between
  the plan name and expense name (e.g. "Rent Reserve" ↔ "Rent"), falling back to (b) the
  non-system expense with the lowest current balance (most likely to benefit from a top-up).
- **Execution** (`AgentService.executeLinkSavingsExpense`): sets `linkedExpenseId` on approval.
  Guards against a race where the plan was linked by something else between suggestion
  generation and approval (throws `BadRequestException` rather than silently overwriting).
  No money moves in this action, so there's no balance race to guard against the way the
  other suggestion types need — it's a metadata change.
- **Reversal** (`AgentService.reverseAction`): unsets `linkedExpenseId` back to its prior value
  within the existing 24-hour reversal window, consistent with the other suggestion types.

**What's NOT done yet:**
- **The 14-day and "lowest balance" heuristic constants are guesses**, not validated against
  real user behavior. Once there's usage data, revisit both — a shorter window might reduce
  suggestion fatigue, and the name-matching heuristic in particular deserves scrutiny (it will
  false-negative for plans whose names don't textually resemble any expense name, e.g. "House
  Downpayment" won't match an expense called "Housing").
- **`generateSuggestions` is presumably called on some schedule** (cron/queue) — confirm
  `LINK_SAVINGS_EXPENSE` suggestions actually reach the user through whatever notification
  path the other suggestion types use (push notification, in-app badge, etc.) rather than
  silently sitting in `PENDING` status until the user happens to open the suggestions screen.
- **Frontend rendering**: the admin/web suggestion card components need to handle rendering
  `LinkSavingsExpenseMeta` — check whatever component currently renders
  `ReallocateMeta`/`AllocateUnallocatedMeta` cards and add a case for this type.

## Test coverage added

`savings.service.test.ts` gained a `SavingsService.maturePlan` describe block (there was
**no maturePlan test coverage at all before this pass** — worth noting alongside the Phase 0
finding that test coverage claims in `docs/reports/` don't match reality). `agent.service.test.ts`
gained coverage for the new generation rule, execution, the already-linked guard, and reversal.
