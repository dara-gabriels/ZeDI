# Phase 5 Report — KYC Levels 2 & 3

## What shipped

### Backend

**Schema additions** (`apps/api/prisma/schema.prisma`)
- `UserProfile`: added `address`, `city`, `state`, `postalCode`, `nextOfKinName`, `nextOfKinPhone`, `nextOfKinRelationship`, `occupation`, `employerName`, `incomeRange`, `dob`
- `UserPii`: `bvnEnc` field (AES-256-GCM encrypted, same pattern as NIN)
- `RecurringBill` model was added in Phase 4 (included here for completeness)

**Identity adapter** (`apps/api/src/providers/identity/`)
- `identity.adapter.ts` — `IdentityAdapter` interface with `verifyBvn`, `initiateLiveness`, `runPepCheck`
- `real-identity.provider.ts` — Dojah BVN (`/api/v1/kyc/bvn`), Smile Identity liveness (`/v1/smile_links` with HMAC-SHA256), Prembly PEP (`/identitypass/verification/ng/aml`)
- `mock-identity.provider.ts` — dev/test mock (throws in production)
- Wired into `ProvidersModule` with real/mock factory

**KycService** (`apps/api/src/kyc/kyc.service.ts`) — full rewrite
- `verifyNin` — Level 1 (unchanged logic, now also exported for tests)
- `submitLevel2` — validates age ≥ 18, saves address/DOB/NOK/employment, sets `kycLevel = 2`
- `verifyBvn` — validates 11-digit format, calls Dojah via `identityAdapter`, encrypts BVN
- `initiateLiveness` — initiates Smile Identity hosted session, stores PENDING record
- `completeLiveness` — called by webhook; marks VERIFIED/FAILED; triggers L3 upgrade check
- `runPepCheck` — Prembly AML check; PEP match stores FAILED and flags for manual review
- `upgradeLevelIfEligible` — L1 on NIN; L3 when BVN + LIVENESS + PEP all VERIFIED
- `KYC_LIMITS` constant exported: L0=₦0, L1=₦50k, L2=₦500k, L3=₦5M

**KycController** (`apps/api/src/kyc/kyc.controller.ts`) — new endpoints
- `POST /v1/kyc/level-2` — JWT-guarded; submits L2 data
- `POST /v1/kyc/bvn` — JWT-guarded; verifies BVN
- `POST /v1/kyc/liveness/initiate` — JWT-guarded; starts Smile Identity session
- `POST /v1/kyc/liveness/callback` — **no JWT**; Smile Identity webhook receiver
- `POST /v1/kyc/pep` — JWT-guarded; runs PEP/AML screening

**Unit tests** (`apps/api/src/kyc/kyc.service.test.ts`) — 21 tests
- `verifyNin`: conflict on duplicate, FAILED record on bad NIN, success path
- `submitLevel2`: under-18 block, user not found, kycLevel < 1, already ≥ 2, success
- `verifyBvn`: format validation, conflict, kycLevel < 2, FAILED record on bad BVN, success
- `runPepCheck`: user not found, kycLevel < 2, clean user, PEP match, already-done early return
- `upgradeLevelIfEligible`: L1 upgrade on NIN, L3 upgrade when BVN+LIVENESS+PEP verified

### Frontend

**KYCContext** (`apps/web/src/app/context/KYCContext.tsx`) — fully rewritten
- Fetches real KYC status from `GET /v1/kyc/status` on mount
- `refreshKycStatus()` exposed for screens to call after mutations
- `dailyLimitKobo` exposed (replaces derived `getTransactionLimit()` for API amounts)
- Backward-compatible `kycData` stub populated from checks array (profile screens use it for display)

**API client** (`apps/web/src/lib/api.ts`) — new functions
- `apiGetKycStatus`, `apiVerifyNin`, `apiSubmitLevel2`, `apiVerifyBvn`, `apiInitiateLiveness`, `apiRunPepCheck`

**NINScreen** — calls `apiVerifyNin`; displays real `fullName` from Dojah response
**AddressScreen** — collects address/DOB, stores in `sessionStorage`, navigates to NOK screen
**NextOfKinScreen** — collects NOK data, calls `apiSubmitLevel2` with combined payload, redirects to level-up screen
**UpgradeLevel3Screen** — 4-step flow: info → BVN (`apiVerifyBvn`) → liveness (opens Smile Identity URL in new tab) → PEP (`apiRunPepCheck`) → success
**KYCLevelUpScreen** — removed stale local-state upgrade call; navigate → `/` on continue
**Routes** — added `/kyc/level-up` route accessible after Level 2 completion

## What was deferred

- Employment screen (`/onboarding/employment`) still mocked — employment fields passed in `apiSubmitLevel2` as optional; screen wiring deferred to a settings/profile clean-up phase
- Liveness webhook signature verification — Smile Identity sends an HMAC payload; add `x-smile-signature` header verification before Phase 15 pentest
- Face match / ID document upload — `UpgradeLevel3Screen` originally showed an upload step; removed in favour of Smile Identity's hosted liveness (simpler and more compliant). Govtment ID upload is not required for L3 per the product brief
- Admin KYC review queue for PEP/manual review cases — Phase 13

## How to roll back

1. Revert schema: drop `address`, `city`, `state`, `postalCode`, `nextOfKin*`, `occupation`, `employerName`, `incomeRange`, `dob` from `UserProfile`; drop `bvnEnc` from `UserPii`
2. Restore previous `KycController` (single `POST /upgrade-request` placeholder)
3. Restore previous `KycContext` from git
4. Remove `IDENTITY_ADAPTER` from `ProvidersModule`

## Test coverage

80 / 80 unit tests pass. New KYC tests: 21.

## Phase 6 entry criteria

- [ ] Prisma migration run in staging (`pnpm --filter @zedi/api migrate deploy`)
- [ ] `PII_ENCRYPTION_KEY`, `DOJAH_API_KEY`, `DOJAH_APP_ID`, `SMILE_PARTNER_ID`, `SMILE_API_KEY`, `PREMBLY_API_KEY` set in staging env
- [ ] Smoke test: register → NIN → L2 → BVN → liveness link opens → webhook fires → PEP → kycLevel=3
- [ ] Liveness webhook URL registered in Smile Identity partner dashboard
