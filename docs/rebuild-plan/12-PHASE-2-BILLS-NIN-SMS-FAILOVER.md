# Phase 2 (continued) — Bills, NIN, SMS Failover

**Status: all three built.** Combined with `11-PHASE-2-TRANSFER-FAILOVER.md`, all four
resilience capabilities listed in `03-PHASE-2-NIGERIA-RESILIENCE.md` now have a second real
provider and a failover wrapper, each config-gated off by default.

## Approach: research before writing integration code

Unlike the transfer failover (where Korapay's transfer logic already existed in the codebase,
just unused), bills/NIN/SMS needed genuinely new second-provider integrations. Rather than
write plausible-looking request/response shapes from memory — a real risk here, since these
touch real money, real identity documents, and real OTP delivery — each provider's actual
published API documentation was checked via web search before writing any code. Specifics
below; the short version is: airtime/data/cable/NIN are verified against real documented
examples, and anywhere confidence was lower (electricity biller codes, SMS response envelope),
that's stated plainly rather than papered over, with the failover scoped to exclude what isn't
verified.

## 1. Bills — VTpass as the second provider

**Important discovery made while building this**: VTpass wasn't actually a from-scratch
integration. `FlutterwaveBillsProvider` already calls VTpass internally, but *only* for the
`betting` category (`bet9ja`, `sportybet`, `1xbet`) — `VTPASS_API_KEY`/`VTPASS_PUBLIC_KEY` were
already configured and working. This rebuild extends that into a standalone, reusable
`VTpassBillsProvider`, and a category-scoped failover on top.

**What was built:**
- `VTpassBillsProvider` (`providers/bills/vtpass-bills.provider.ts`) — a full standalone
  `BillsAdapter` implementation, deliberately **not** refactored out of
  `FlutterwaveBillsProvider`'s existing betting-routing code (to avoid any risk of regressing
  the already-working betting path) — some duplication of the betting logic exists between the
  two files as a result, traded off against not touching working code.
- Covers **airtime, data, and cable** with VTpass serviceIDs confirmed against VTpass's live
  documentation examples (`mtn`/`glo`/`airtel`/`etisalat` for airtime;
  `mtn-data`/`glo-data`/etc. for data; `gotv` confirmed directly, `dstv`/`startimes` by
  documented naming convention). Electricity and streaming are **deliberately excluded** —
  VTpass's exact per-DISCO serviceID slugs weren't confirmed against a live example, and
  guessing wrong on the highest-volume bill category is a real-money risk, not a style
  decision. `BillCategoryUnsupportedError` is thrown if `pay()`/`validateCustomer()` is called
  for an unmapped category, so this fails loudly rather than silently misrouting.
- `FailoverBillsProvider` — wraps Flutterwave (primary) and VTpass (secondary), with the same
  throw-vs-clean-failed-result policy as the transfer failover, **further scoped** to
  `SAFE_BILLS_FAILOVER_CATEGORIES` (airtime, data, cable only). For electricity/streaming, it
  re-throws the primary's error with no fallback attempt — today's behavior, unchanged.
- Betting is *also* excluded from the failover set, but for a different reason: since
  Flutterwave already routes betting entirely through VTpass internally, "primary" and
  "secondary" would both hit the same provider — retrying a failed VTpass call against VTpass
  again isn't failover.
- Config flag: `BILLS_FAILOVER_ENABLED`, default off.

**Follow-up to unlock electricity failover** (cheap, not a rewrite): call
`GET https://vtpass.com/api/services?identifier=electricity-bill` against a real VTpass
account, confirm the exact serviceID per DISCO, add them to `VTPASS_ELECTRICITY_SERVICE_IDS`
in `biller-codes.ts`, and add `'electricity'` to `SAFE_BILLS_FAILOVER_CATEGORIES`. Same pattern
for streaming via `identifier=tv-subscription` or whatever VTpass's category identifier is for
Showmax/Netflix.

## 2. NIN verification — VerifyMe as the second provider

`VerifyMeNinProvider` (`providers/nin/verifyme.provider.ts`) — implements `NinAdapter` against
VerifyMe's documented endpoint (`POST /v1/verifications/identities/nin/:nin`), confirmed with a
complete real request/response example from VerifyMe's own docs. `FailoverNinProvider` wraps
Dojah (primary) → VerifyMe (secondary), same throw-vs-clean-result policy: a NIN that doesn't
match any record (`valid: false`) is a legitimate outcome, not a provider failure, and doesn't
trigger failover. Config flag: `NIN_FAILOVER_ENABLED`, default off.

Not carried over: VerifyMe's endpoint supports optional `firstname`/`lastname`/`dob` in the
request body for stricter field-matching (returned as `fieldMatches` in the response) — not
used here because the shared `NinAdapter.verify(nin)` interface doesn't carry that data (Dojah's
existing integration doesn't do this cross-check either). If stricter matching becomes a
requirement, that's an `NinAdapter` interface change, not just a provider change.

## 3. SMS/OTP — Sendchamp as the second provider

`SendchampProvider` (`providers/sms/sendchamp.provider.ts`) — implements `SmsAdapter` against
Sendchamp's documented `POST /api/v1/sms/send` endpoint. Request shape (`to`, `message`,
`sender_name`, `route`) is confirmed against a real documented example. **Response envelope is
not independently confirmed** — Sendchamp's reference page renders response schemas
dynamically and a live example wasn't available via search; the implementation assumes their
general documented convention (`{status, code, data}`). This needs a real sandbox call before
`SMS_FAILOVER_ENABLED` goes live — flagged in code comments, not just here.

One concrete correctness detail worth highlighting: Sendchamp and Termii expect **different
phone number formats** (Sendchamp wants international format without a leading `+`, per their
own example `"2348170881742"`). `SendchampProvider.sendOtp` normalizes explicitly rather than
assuming the caller's format matches what Termii happened to accept — exactly the kind of thing
that silently breaks OTP delivery on one provider while working fine on the other if missed.

`FailoverSmsProvider` is the simplest of the four failover wrappers: `SmsAdapter.sendOtp` has no
clean-failure result shape to distinguish (it's success-or-throw), so any primary failure
triggers fallback — which is also the correct behavior for the actual failure mode this exists
for (telco-specific delivery lag), not a business rejection that would recur identically.
Config flag: `SMS_FAILOVER_ENABLED`, default off.

## What's still open from the original Phase 2 task list

- Electricity/streaming bills failover — see the follow-up note above.
- Frontend network-resilience UX (retry/backoff, optimistic UI, data-cost budget).
- CBN transaction limit reverification against current regulation.
- The licensing-strategy decision (BaaS-partner vs. own CBN license).
- **All four new failover paths need a real sandbox verification pass** before any of the
  `*_FAILOVER_ENABLED` flags flip to `true` in a real environment — that's the whole reason
  they default off. This doc and the code comments are explicit about exactly what's confirmed
  vs. assumed, so that verification pass has a clear checklist rather than starting from zero.

## Exit criteria (from `03-PHASE-2-NIGERIA-RESILIENCE.md`)

- [x] Transfer failover (Paystack → Korapay).
- [x] Bills failover, scoped to airtime/data/cable (Flutterwave → VTpass).
- [x] NIN failover (Dojah → VerifyMe).
- [x] SMS/OTP failover (Termii → Sendchamp).
- [ ] Electricity/streaming bills failover (needs live serviceID verification).
- [ ] Frontend resilience under simulated slow/flaky connection.
- [ ] CBN limits reverified.
