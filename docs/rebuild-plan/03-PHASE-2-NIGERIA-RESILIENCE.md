# Phase 2 — Nigeria-Fit Resilience Layer

**Status: not started.** This phase is about surviving the specific conditions of the market
this app runs in, not generic reliability work — the architecture already has the right shape
for it (adapter interfaces for every external dependency), it just needs a second real
implementation per capability and the failover policy to use it.

## Why this phase, why now

Phase 0 made money movement correct. Phase 1 made it deployable and verifiable. Neither of
those protects against the failure modes that actually happen most often in this market: a
single payment processor's API degrading, a single telco's SMS delivery lagging, a user on a
3G connection in a low-signal area. This phase is where "fits the Nigerian ecosystem" stops
being a data-model decision (already done — kobo integers, NUBAN name-enquiry, DisCo billers)
and becomes an operational one.

## Tasks

1. **Second real transfer provider.** `TRANSFER_ADAPTER` already defines the interface
   (`backend/api/src/providers/transfer/transfer.adapter.ts`); there's a real Paystack/Korapay
   implementation and a mock. Add a second real implementation (Flutterwave is the obvious
   candidate given its Nigerian coverage), and a small router that tries the primary and falls
   back to the secondary on a defined set of failure conditions (timeout, 5xx, explicit
   provider outage signal) — not on business-logic failures like insufficient recipient
   account details, which retrying elsewhere won't fix.
2. **Same pattern for bills, NIN verification, and name-enquiry** — check
   `backend/api/src/providers/` for the existing adapter interfaces (Dojah for
   identity/NIN, whatever handles bills) and repeat the two-provider-plus-router pattern.
3. **Second SMS/OTP provider.** Single-provider OTP delivery across Nigeria's four major
   telcos (MTN, Airtel, Glo, 9mobile) has known delivery-lag issues on specific
   telco/provider combinations. Add a fallback provider (e.g. Africa's Talking, Sendchamp) and
   a short delay-based retry (if the primary hasn't confirmed delivery within N seconds, fire
   the fallback rather than waiting indefinitely).
4. **Network-resilience UX in `frontend/web`:**
   - Retry/backoff on the API client (`frontend/web/src/lib/api.ts`) for idempotent GET
     requests; this is unsafe to add blindly to POST/spend requests without idempotency-key
     awareness, which the backend already supports — the frontend should reuse the same
     idempotency key on retry rather than generating a new one.
   - Optimistic UI for allocate/spend actions with reconciliation against the real response,
     so a slow connection doesn't read as an unresponsive app.
   - Data-cost budget: audit bundle size and image weight. `frontend/web/Dockerfile`'s Nginx
     config already gzips text assets; extend this discipline to image formats (WebP/AVIF over
     PNG/JPEG) and lazy-load anything below the fold.
5. **CBN transaction limits, verified against current tiers.** `docs/` likely already documents
   the KYC-tier transaction limits this app enforces — reverify those numbers against the
   current CBN framework before launch, since regulatory categories and thresholds do get
   revised. This is a compliance-adjacent task, not purely engineering — loop in whoever owns
   that relationship.

## Nigeria-specific notes

- This is also where the **licensing strategy decision** from the earlier conversation belongs:
  confirm whether ZeDI operates as a technical layer on top of licensed BaaS partners (current
  architecture — Paystack/Korapay hold the actual funds) or pursues its own CBN license. That
  decision shapes several of the tasks above (e.g., how much provider redundancy is even your
  responsibility to build vs. your BaaS partner's).
- Feature-phone/USSD support is a real design decision, not a given — a large share of the
  target market uses feature phones or has intermittent smartphone data access. Decide the
  scope explicitly (build it, or explicitly scope it out for v1) rather than let it default by
  omission.

## Exit criteria

- [ ] At least one capability (transfer, bills, NIN, or name-enquiry) has two real providers with automatic failover, tested by simulating the primary's failure.
- [ ] SMS/OTP has a fallback provider.
- [ ] Frontend survives a simulated slow/flaky connection (throttle to "Slow 3G" in devtools) without the UI reading as broken.
- [ ] CBN transaction limits in the code are reverified against current regulation, with a sign-off from whoever owns compliance.
