# Phase 4 — Compliance & Launch Gate

**Status: not started.** This is the phase that turns "we built it" into "we verified it," with
sign-off from people other than the engineers who built it.

## Why this phase, why now

Everything before this is necessary but not sufficient. A launch decision for a money app
shouldn't rest on the same people who wrote the code also being the ones who certify it's
ready — that's the exact failure mode already found once in this repo (`docs/reports/`
declaring "production ready" without the tests or infra to back it up).

## Tasks

1. **Re-verify every compliance checklist item against shipped code, not intent.** Whatever
   CBN/NDPR checklists already exist in `docs/` — go through them line by line against the
   actual running system, the same way Phase 0's audit checked test-coverage claims against
   actual test files. Anything that can't be independently verified doesn't count as done.
2. **External security pentest.** Internal review (including this rebuild's passes) is not a
   substitute for an independent test, especially given real money and PII (NIN/BVN) are
   involved.
3. **Load test the concurrency paths Phase 0 fixed.** The conditional-`UPDATE` pattern used
   throughout (`allocation.service.ts`, `spend.service.ts`, `tree.service.ts`,
   `agent.service.ts`) needs to be proven not to become a lock-contention bottleneck under
   realistic concurrent load on a single popular resource — e.g. many users hitting "Bills &
   Utilities" around the same billing-cycle date, or a Tree with many active members being
   allocated to simultaneously.
4. **Legal sign-off** per whatever `release-gate.md` or equivalent document already exists in
   this repo — confirm it still reflects the current architecture (e.g., the BaaS-partner
   licensing model decision from Phase 2) before treating its checklist as current.
5. **Confirm the reconciliation job** (flagged as a follow-up in Phase 0's doc) actually
   covers stuck `PENDING` transactions from the reserve-then-transfer flow, and that it's
   running on a schedule in the deployed environment (Phase 3), not just defined in code.

## Exit criteria

- [ ] Every compliance checklist item has a verification note (file/line, test run, or
      screenshot) attached, not just a checkmark.
- [ ] An external pentest report exists, and its findings are either resolved or explicitly
      accepted as known risk by someone with the authority to accept that risk.
- [ ] A load test report exists for the reservation/allocation code paths under realistic
      concurrent volume.
- [ ] Legal/compliance sign-off is dated *after* the Phase 2 licensing-strategy decision, not
      inherited from an earlier draft of the plan.
