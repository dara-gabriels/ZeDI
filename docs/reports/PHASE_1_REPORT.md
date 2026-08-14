# Phase 1 Report — Identity Core

**Date:** 2026-04-16
**Status:** ✅ Shipped (pending FE login wire-up, see §Deferred)

---

## What shipped

### Database schema (`apps/api/prisma/schema.prisma`)
- `users` — email, passwordHash, pinHash, pinFailCount, pinLockedUntil, kycLevel (0–3), status
- `user_profiles` — firstName, lastName, phone, dateOfBirth, avatarUrl
- `user_pii` — AES-256-GCM encrypted NIN/BVN (iv:ciphertext:tag format), never SELECT *
- `devices` — deviceId, fingerprint, platform, userAgent, trusted, lastSeenAt
- `sessions` — refreshTokenHash (SHA-256), expiredAt, revokedAt, rotatedFrom (chain)
- `identity_verifications` — type (NIN, BVN, LIVENESS, …), status, rawResponse

### Packages (shared)
| Package | Tests | Coverage |
|---------|-------|----------|
| `@zedi/money` | 23 ✅ | 100% (naira↔kobo, arithmetic, display) |
| `@zedi/ledger` | 6 ✅ | 100% (buildAllocation, buildSpend, buildSuspenseSettlement, buildReversal) |

### API services
| File | Purpose |
|------|---------|
| `auth/password.service.ts` | Argon2id (m=65536, t=3, p=4) with pepper from `ARGON2_PASSWORD_PEPPER` |
| `auth/pin.service.ts` | Same params, separate pepper (`ARGON2_PIN_PEPPER`); validate/hash/verify/checkLockout (5 fails → 30 min lock) |
| `auth/jwt.service.ts` | RS256; 15-min access tokens, 30-day refresh tokens; access via `generateRefreshToken()` |
| `auth/device.service.ts` | upsert, isTrusted, markTrusted, revoke, findByUser |
| `auth/session.service.ts` | create, rotate (with replay detection → revoke all), revoke, revokeAll, findActive |
| `auth/auth.service.ts` | Full signup flow (phone OTP → email OTP → credentials); login with step-up OTP for untrusted devices; refresh, logout, PIN set/verify/change |
| `kyc/kyc.service.ts` | NIN lookup (Dojah), AES-256-GCM PII encryption, auto Level-1 upgrade |
| `user/user.service.ts` | getMe, updateProfile, getSessions, revokeSession |
| `otp/otp.service.ts` | Redis-backed 6-digit OTP; SHA-256 hashed at rest; TTL=10min; max 5 attempts; `markVerified`/`isVerified`/`consumeVerified` for multi-step gates |

### API controllers
| Route | Auth | Description |
|-------|------|-------------|
| `POST /v1/auth/phone/otp/send` | None | Initiates phone OTP |
| `POST /v1/auth/phone/otp/verify` | None | Verifies phone OTP |
| `POST /v1/auth/email/otp/send` | None | Initiates email OTP |
| `POST /v1/auth/email/otp/verify` | None | Verifies email OTP |
| `POST /v1/auth/signup` | None | Completes signup; sets refresh cookie |
| `POST /v1/auth/login` | None | Login; may require step-up OTP |
| `POST /v1/auth/login/otp-verify` | None | Resolves step-up OTP; sets refresh cookie |
| `POST /v1/auth/refresh` | Cookie | Rotates refresh token, returns new access token |
| `POST /v1/auth/logout` | JWT | Revokes session; clears cookie |
| `POST /v1/auth/pin/set` | JWT | Sets PIN (requires KYC ≥ 0) |
| `POST /v1/auth/pin/verify` | JWT | Verifies PIN (final step for money movements) |
| `POST /v1/auth/pin/change` | JWT | Changes PIN with current PIN verification |
| `POST /v1/auth/biometric/register` | JWT | Stub (Phase 12) |
| `POST /v1/auth/biometric/verify` | None | Stub (Phase 12) |
| `POST /v1/kyc/nin` | JWT | NIN lookup → Level 1 if phone+email+NIN verified |
| `GET /v1/kyc/status` | JWT | Returns kycLevel + verifications list |
| `POST /v1/kyc/upgrade-request` | JWT | Placeholder for Level 2/3 (Phase 5) |
| `GET /v1/me` | JWT | User profile |
| `PATCH /v1/me` | JWT | Update profile fields |
| `GET /v1/me/sessions` | JWT | List active sessions |
| `DELETE /v1/me/sessions/:id` | JWT | Revoke a specific session |

### Common infrastructure
- `JwtAuthGuard` — Bearer token extraction + `verifyAccessToken`
- `KycLevelGuard` + `@MinKycLevel(n)` — returns 403 with `KYC_LEVEL_REQUIRED` error code
- `@CurrentUser()` — param decorator extracting `AccessTokenPayload`
- `GlobalExceptionFilter` — structured JSON error responses
- `RedisModule` (`@Global`) — `REDIS_CLIENT` token, prod guard on missing URL
- `ProvidersModule` — factory selects real vs mock based on `NODE_ENV`

### Provider adapters (all behind interface + mock gate)
- `SmsAdapter` → Termii API (real) / `MockSmsProvider` (dev/test, throws in prod)
- `EmailAdapter` → Resend API (real) / `MockEmailProvider` (dev/test, throws in prod)
- `NinAdapter` → Dojah API (real) / `MockNinProvider` (dev/test, throws in prod)

### Security invariants verified
- ✅ PIN never logged, never in error messages, never returned in responses
- ✅ PII (NIN) AES-256-GCM encrypted before storage, never plain
- ✅ Refresh token stored as SHA-256 hash only, raw never touches DB
- ✅ Token replay detection: reuse of revoked token revokes ALL user sessions
- ✅ Refresh cookie: HttpOnly, Secure (prod), SameSite=Strict, path=/v1/auth/refresh
- ✅ Mock providers throw in `NODE_ENV === 'production'`

### Tests
| Suite | Tests | Status |
|-------|-------|--------|
| `@zedi/money` | 23 | ✅ Pass |
| `@zedi/ledger` | 6 | ✅ Pass |
| `PasswordService` | 4 | ✅ Pass |
| `PinService` | 8 | ✅ Pass |
| `SessionService` (token rotation) | 3 | ✅ Pass |
| **Total** | **44** | **✅ All pass** |

---

## What was deferred

| Item | Reason | Target |
|------|--------|--------|
| Wire existing FE login screen to `/v1/auth/login` | Frontend screen exists but needs API URL and cookie handling wired | Phase 1 close-out or Phase 2 start |
| Biometric enrolment (register + verify) | Requires FIDO2/WebAuthn library selection | Phase 12 |
| KYC Level 2 & 3 (BVN, liveness, face match) | Separate phase, dedicated providers | Phase 5 |
| Integration tests (Prisma + Redis in Docker) | Requires `docker-compose up` in CI | Phase 1 integration milestone |
| RS256 key generation docs in `.env.example` | Key generation commands noted in `.env.example` comments | Pre-Phase 2 |

---

## Phase 2 entry criteria

- [ ] `DATABASE_URL` pointed at real Postgres (or `docker-compose up`)
- [ ] `prisma migrate dev` applied — all Phase 1 tables created
- [ ] `ARGON2_PASSWORD_PEPPER` and `ARGON2_PIN_PEPPER` set (32-byte hex each)
- [ ] `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` RS256 pair generated
- [ ] `REDIS_URL` pointed at Redis instance
- [ ] `POST /v1/auth/signup` returns 200 with `accessToken` against real DB
- [ ] FE login screen wired to `/v1/auth/login`

---

## How to roll back

Phase 1 is all additive — new files, no modifications to the original `apps/web/` code. Roll back by removing `apps/api/` and the new `packages/` (money, ledger, shared-types). The frontend remains unmodified and continues to run against its existing mock data.
