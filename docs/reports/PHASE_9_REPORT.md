# Phase 9 — Rewards & Referrals

## Summary

Completed the Rewards & Referrals module for ZeDI Pay, implementing a referral system, bill cashback (5% capped at ₦500/month), and referral commission tracking (0.5% of referred user transactions for 365 days).

## Schema Changes

### Prisma Models Added

1. **ReferralCode** — Unique code per user for sharing
   - `userId` (unique relation to User)
   - `code` (8-character alphanumeric)
   - `usageCount` (tracking successful referrals)

2. **ReferralUse** — Records when a referral code is applied
   - `referrerId` (who shared the code)
   - `referredUserId` (who used it, unique)
   - `commissionWindowEndsAt` (365 days from first referral)
   - `totalCommissionEarnedKobo`

3. **CashbackEvent** — Tracks all earnings
   - `type` enum: BILL_CASHBACK | REFERRAL_COMMISSION
   - `amountKobo` (BigInt)
   - `transactionId` (optional, unique for bill cashback)
   - `redeemedAt` (null until redeemed)

### User Model Relations Added
- `referralCode?: ReferralCode`
- `referralsAsReferrer: ReferralUse[]`
- `referralsAsReferred?: ReferralUse`
- `cashbackEvents: CashbackEvent[]`

## Backend Implementation

### RewardsService (`apps/api/src/rewards/rewards.service.ts`)

Key methods:
- `getOrCreateCode(userId)` — Idempotent referral code generation (8-char alphanumeric)
- `applyReferralCode(userId, code)` — Validates code isn't own, creates ReferralUse
- `recordBillCashback(userId, txId, billAmountKobo)` — 5% cashback, monthly cap enforced
- `recordReferralCommission(referrerId, referredUserId, txAmountKobo)` — 0.5% of tx within 365-day window
- `getUnredeemedBalance(userId)` — Sum of unredeemed events
- `redeem(userId)` — Credits wallet.unallocatedKobo, marks events redeemed, writes ledger pair
- `getStats(userId)` — Returns code, usageCount, totalEarnedKobo, unredeemedKobo, cashbackEvents[]

### RewardsController (`apps/api/src/rewards/rewards.controller.ts`)

JWT-guarded endpoints:
- `GET /v1/rewards` — Get stats (code, earnings, events)
- `GET /v1/rewards/code` — Get or create referral code
- `POST /v1/rewards/redeem` — Redeem all pending cashback
- `POST /v1/rewards/apply-code` — Apply referral code (body: `{ code }`)

### Invariants Followed
1. All amounts as BigInt kobo (₦1 = 100 kobo)
2. Redemption writes balanced ledger pair (external → wallet_unallocated)
3. Monthly cashback cap enforced at service layer
4. 365-day commission window enforced with `commissionWindowEndsAt`

## Frontend Implementation

### API Functions Added (`apps/web/src/lib/api.ts`)

```typescript
apiGetRewardsStats(): Promise<RewardsStats>
apiGetReferralCode(): Promise<ReferralCodeData>
apiRedeemCashback(): Promise<{ redeemedKobo: string }>
apiApplyReferralCode(code: string): Promise<{ message: string }>
```

### RewardsSheet Component (`apps/web/src/app/components/RewardsSheet.tsx`)

Completely rewired from mock data to real API:
- Shows unredeemed cashback balance prominently
- Displays referral code with copy-to-clipboard button
- Shows referral usage count ("X friends joined")
- Apply referral code input for new users
- Cashback history list with redeemed/unredeemed status
- "Redeem All" CTA button with loading state
- Updated "How to earn" section with correct commission rates

## Tests

Unit tests (`apps/api/src/rewards/rewards.service.test.ts`) cover:
- Creating/fetching referral codes
- Applying referral code (own code rejection, duplicate prevention)
- Bill cashback calculation and monthly cap
- Referral commission within 365-day window
- Redeeming cashback with ledger write
- Stats aggregation

All 19 tests pass:
```bash
cd apps/api && npx vitest run src/rewards/rewards.service.test.ts
```

## Build Verification

Frontend build passes cleanly:
```bash
pnpm --filter web build
```

## Files Created/Modified

### New Files
- `apps/api/src/rewards/rewards.service.ts`
- `apps/api/src/rewards/rewards.controller.ts`
- `apps/api/src/rewards/rewards.module.ts`
- `apps/api/src/rewards/rewards.service.test.ts`

### Modified Files
- `apps/api/prisma/schema.prisma` — Added 3 models, 1 enum, User relations
- `apps/api/src/app.module.ts` — Added RewardsModule import
- `apps/web/src/lib/api.ts` — Added Rewards API functions and types
- `apps/web/src/app/components/RewardsSheet.tsx` — Rewired to use real API

## Next Steps (Phase 10)

- Analytics & Notifications
- Spending breakdown by category
- Weekly bar charts
- In-app notification system
