# Phase 2 (in progress) — Transfer Provider Failover

**Status: first capability done.** Of the multi-provider redundancy tasks in
`03-PHASE-2-NIGERIA-RESILIENCE.md`, transfer failover is built. Bills, NIN, name-enquiry, and
SMS/OTP failover are not — this establishes the pattern, they'd each follow it.

## What was built

- `KorapayTransferProvider` — a thin adapter implementing the shared `TransferAdapter`
  interface, wrapping the transfer method that already existed in `KorapayProvider` (built for
  virtual accounts, never previously wired up for transfers). No new external integration
  work — the Korapay transfer API call already existed in the codebase, just unused.
- `FailoverTransferProvider` — tries Paystack first, falls back to Korapay **only when the
  primary call throws** (network error, timeout). Deliberately does NOT fall back when the
  primary returns a clean `{ status: 'failed' }` — that's the provider successfully processing
  the request and rejecting it for a business reason (bad account number), and retrying that
  against a second provider would fail identically while silently double-attempting a transfer
  both providers correctly declined.
- Wired into `ProvidersModule` behind a config flag: `TRANSFER_FAILOVER_ENABLED=true`. Defaults
  to **off** — production keeps today's Paystack-only behavior unless explicitly opted in. This
  is deliberate: Korapay's transfer path has real API credentials and real money behind it now
  that it's wired into the primary spend/bills failure path, and that's worth a dedicated
  verification pass against sandbox/staging before it's live, not shipped hot by default.

## Known caveat (documented in code, repeating here for visibility)

`PaystackTransferProvider.initiate` throws on **any** recipient-creation rejection — including
cases that are actually business rejections (invalid account/bank combination), not provider
outages. That means the failover's "throw = retry elsewhere" heuristic will occasionally retry
a doomed request against Korapay in that specific case. Not a correctness bug (worst case: one
wasted API call, a few hundred ms), but worth fixing properly by having
`PaystackTransferProvider` distinguish "the HTTP call itself failed" from "the API validated
the request and rejected it" — the former should throw, the latter should return
`{ status: 'failed' }`, matching how the transfer step (not recipient creation) in the same
file already behaves correctly. Left as a follow-up rather than bundled into this change, since
it's a separable fix to existing code rather than new resilience work.

## What's still open from Phase 2

- Bills (Flutterwave) — no second provider yet.
- NIN verification (Dojah) — no second provider yet.
- Name-enquiry (Paystack) — no second provider yet.
- SMS/OTP (Termii) — no second provider yet.
- Frontend network-resilience UX (retry/backoff, optimistic UI, data-cost budget) — not started.
- CBN transaction limit reverification against current regulation — not started, and is a
  compliance task as much as an engineering one.
- The licensing-strategy decision (BaaS-partner technical layer vs. own CBN license) — still
  needs an explicit decision from whoever owns that relationship, referenced but not resolved.

## Exit criteria progress

- [x] At least one capability (transfer) has two real providers with automatic failover,
      covered by unit tests for both the happy path and the "don't retry business rejections"
      case.
- [ ] Bills, NIN, or name-enquiry failover.
- [ ] SMS/OTP fallback provider.
- [ ] Frontend resilience under simulated slow/flaky connection.
- [ ] CBN limits reverified.
