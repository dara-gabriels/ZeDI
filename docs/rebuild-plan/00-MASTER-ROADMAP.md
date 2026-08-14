# ZeDI Rebuild Roadmap

**See also:** [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md) — the full software + DevOps
architecture (system context, data model, the money-safety pattern used throughout, current
vs. target infrastructure, and a consolidated list of known architectural debt). This roadmap
covers *how the rebuild is sequenced*; the architecture doc covers *what the system actually
is*, including gaps found along the way.

**Approach:** rebuild on top of the existing codebase, not from scratch. The money model,
ledger, KYC gating, and provider-adapter architecture are sound — keep them. What's missing
is correctness hardening on the money-movement paths, real test coverage, and the entire
deployment layer (containers, CI/CD, infrastructure). This roadmap sequences that work so
each phase is independently shippable and testable before the next one starts.

Each phase below has its own document in this folder with concrete tasks, code locations,
and exit criteria. Work through them in order — later phases assume earlier ones are done,
because they build and deploy the code Phase 0 makes safe to move real money through.

| Phase | Focus | Status | Doc |
|---|---|---|---|
| 0 | Money-safety correctness (race conditions, reservation ordering, tests) | **Done in this pass** | [01-PHASE-0-MONEY-SAFETY.md](./01-PHASE-0-MONEY-SAFETY.md) |
| 1 | Containerize + CI | Not started | [02-PHASE-1-CONTAINERS-CI.md](./02-PHASE-1-CONTAINERS-CI.md) |
| 2 | Nigeria-fit resilience (provider failover, OTP redundancy, network UX) | **Provider failover done (transfer, bills, NIN, SMS); frontend UX + CBN reverification remain** | [03-PHASE-2-NIGERIA-RESILIENCE.md](./03-PHASE-2-NIGERIA-RESILIENCE.md), [11-PHASE-2-TRANSFER-FAILOVER.md](./11-PHASE-2-TRANSFER-FAILOVER.md), [12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md](./12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md) |
| 3 | Infrastructure — Terraform on AWS, CD, observability | **In progress — Worker/API split done (unverified), Terraform not started** | [04-PHASE-3-INFRASTRUCTURE.md](./04-PHASE-3-INFRASTRUCTURE.md), [13-PHASE-3-WORKER-API-SPLIT.md](./13-PHASE-3-WORKER-API-SPLIT.md) |
| 4 | Compliance & launch gate | Not started | [05-PHASE-4-LAUNCH-GATE.md](./05-PHASE-4-LAUNCH-GATE.md) |
| — | Tree & Savings feature gaps (wallet payout, agent linking suggestion) | **Done in this pass** | [06-TREE-SAVINGS-GAPS-CLOSED.md](./06-TREE-SAVINGS-GAPS-CLOSED.md) |
| — | Full feature verification (Tree, Spend, Allocation, Savings, Expenses, Agent, Promotions) | **Done in this pass** | [07-FEATURE-VERIFICATION.md](./07-FEATURE-VERIFICATION.md) |
| 0.5 | Tree spend attribution + rewards earning triggers | **Done in this pass** | [08-PHASE-0-5-TREE-REWARDS-WIRING.md](./08-PHASE-0-5-TREE-REWARDS-WIRING.md) |
| 1 (frontend) | Savings payout selector, agent suggestion type, Tree member picker | **Done in this pass** | [09-PHASE-1-FRONTEND-WIRING.md](./09-PHASE-1-FRONTEND-WIRING.md) |
| — | Hand-traced smoke test (Tree spend, savings creation, agent approval) + admin console check | **Done in this pass** | [10-HAND-TRACED-SMOKE-TEST.md](./10-HAND-TRACED-SMOKE-TEST.md) |

## How to use these documents

Each phase doc follows the same structure:
- **Why this phase, why now** — the reasoning, so it's not just a checklist.
- **Tasks** — concrete, in dependency order, with file paths where relevant.
- **Exit criteria** — a specific, testable condition that means the phase is actually done,
  not just "looks done." (This project's existing `docs/reports/PHASE_*.md` files declared
  things done based on intent rather than verification — see the note in Phase 0's doc. These
  new phase docs are written to be independently checkable instead.)
- **Nigeria-specific notes** — called out inline wherever a decision is shaped by the local
  market (payment rails, connectivity, regulation) rather than being generic fintech advice.

## A note on the existing `docs/reports/` phase reports

Don't delete them — they're a useful record of product-feature history (Tree, Savings,
Rewards, Agent, etc. were all built and are real). But treat their "production ready" and
"test coverage >80%" claims as aspirational rather than verified; the actual repo state
didn't back those numbers up as of this rebuild. This roadmap's phases are the path to
making those claims true rather than just stated.
