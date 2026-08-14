# Phase 10 — Analytics & Notifications

## Summary

Completed the Analytics & Notifications module for ZeDI Pay, implementing spending analytics (breakdown, weekly bars, period summary), a notification system with 5 notification types, and agent automation features (autoAllocate on deposit, autoFundBills, autoPayServices notifications).

## Schema Changes

### Prisma Model Added

**Notification** — Stores user notifications with read/unread status
- `userId` — relation to User
- `title`, `body` — notification content
- `type` — enum: DEPOSIT | RED_ZONE | SAVINGS_MATURITY | AGENT_SUGGESTION | BILL_DUE
- `refId` — optional reference to related entity (transactionId, suggestionId, etc.)
- `read` — boolean default false
- `createdAt` — timestamp

### User Model Relation Added
- `notifications` — one-to-many relation to Notification model

## Backend Implementation

### AnalyticsService (`apps/api/src/analytics/analytics.service.ts`)

Key methods:
- `getSpendingBreakdown(userId, periodDays)` — groups SPEND/BILL_PAYMENT transactions by expense category, calculates percentages
- `getWeeklyBars(userId, weeks=8)` — returns last N weeks of spending totals
- `getPeriodSummary(userId, periodDays)` — returns total in, total out, and top spending category

### AnalyticsController (`apps/api/src/analytics/analytics.controller.ts`)

JWT-guarded endpoints:
- `GET /v1/analytics/breakdown?period=30` — spending by category
- `GET /v1/analytics/weekly?weeks=8` — weekly spending bars
- `GET /v1/analytics/summary?period=30` — period summary with top category

### NotificationsService (`apps/api/src/notifications/notifications.service.ts`)

Key methods:
- `create()` — create notification
- `list(userId, limit=50)` — get notifications sorted by date desc
- `getUnreadCount(userId)` — count unread notifications
- `markAsRead(userId, id)` — mark single notification read
- `markAllAsRead(userId)` — mark all notifications read

Convenience trigger methods:
- `notifyDeposit()` — wallet funded notification
- `notifyRedZone()` — budget alert when expense hits red zone
- `notifySavingsMaturity()` — savings plan matured notification
- `notifyAgentSuggestion()` — new AI suggestion notification
- `notifyBillDue()` — upcoming bill payment reminder

### NotificationsController (`apps/api/src/notifications/notifications.controller.ts`)

JWT-guarded endpoints:
- `GET /v1/notifications` — list with unread count
- `POST /v1/notifications/:id/read` — mark single as read
- `POST /v1/notifications/read-all` — mark all as read

### AgentAutomationJob (`apps/api/src/agent/agent-automation.job.ts`)

Daily scheduled job (06:00 UTC) that:
1. **autoFundBills** — checks Bills & Utilities expense balance against upcoming bills (due in 3 days), allocates from unallocated if needed
2. **autoPayServices** — notifies user of bills due within 24 hours (actual payment requires PIN, so we notify instead)

**Deposit webhook handler** (`handleInboundDeposit`):
- If `agentSettings.autoAllocate=true`, distributes deposit proportionally to active expenses based on `spentThisCycle` ratio
- Always sends deposit notification

## Frontend Implementation

### API Functions Added (`apps/web/src/lib/api.ts`)

Analytics:
```typescript
apiGetSpendingBreakdown(periodDays): SpendingBreakdownItem[]
apiGetWeeklyBars(weeks): WeeklyBar[]
apiGetPeriodSummary(periodDays): PeriodSummary
```

Notifications:
```typescript
apiGetNotifications(): { items, unreadCount }
apiMarkNotificationRead(id): NotificationData
apiMarkAllNotificationsRead(): { count }
```

### Activity Analytics Screen (`apps/web/src/app/components/Activity.tsx`)

Completely rewired from mock data to real API:
- Tab toggle: History / Analytics
- Period selector: Last Month / 3 Months / 6 Months / 1 Year
- Weekly spending bar chart (recharts)
- Pie chart for spending by category
- Category breakdown list with progress bars
- Total In / Total Out summary cards

### NotificationsScreen (`apps/web/src/app/components/notifications/NotificationsScreen.tsx`)

Completely rewired from mock data to real API:
- Fetches notifications on mount
- Filter: All / Unread
- Unread badge in header
- Mark as read (single or all)
- Color-coded notification types with icons:
  - DEPOSIT: green wallet icon
  - RED_ZONE: red trend-up icon
  - SAVINGS_MATURITY: blue piggy bank icon
  - AGENT_SUGGESTION: purple users icon
  - BILL_DUE: orange receipt icon
- Relative time formatting ("5 mins ago", "2 hours ago")

## Tests

Unit tests created:
- `apps/api/src/analytics/analytics.service.test.ts` — 6 test cases for breakdown, weekly bars, summary
- `apps/api/src/notifications/notifications.service.test.ts` — 13 test cases for CRUD and trigger methods

All tests pass:
```bash
cd apps/api && npx vitest run src/analytics/analytics.service.test.ts src/notifications/notifications.service.test.ts
```

## Build Verification

Frontend build passes cleanly:
```bash
pnpm --filter web build
```

## Files Created/Modified

### New Files
- `apps/api/src/analytics/analytics.service.ts`
- `apps/api/src/analytics/analytics.controller.ts`
- `apps/api/src/analytics/analytics.module.ts`
- `apps/api/src/notifications/notifications.service.ts`
- `apps/api/src/notifications/notifications.controller.ts`
- `apps/api/src/notifications/notifications.module.ts`
- `apps/api/src/agent/agent-automation.job.ts` (moved from jobs)
- `apps/api/src/analytics/analytics.service.test.ts`
- `apps/api/src/notifications/notifications.service.test.ts`

### Modified Files
- `apps/api/prisma/schema.prisma` — Added Notification model, enum, User relation
- `apps/api/src/app.module.ts` — Added AnalyticsModule, NotificationsModule imports
- `apps/api/src/agent/agent.module.ts` — Added AgentAutomationJob, WalletModule, NotificationsModule imports
- `apps/api/src/jobs/jobs.module.ts` — Removed AgentAutomationJob (moved to AgentModule)
- `apps/api/src/wallet/wallet.module.ts` — Added AgentModule import (with forwardRef for circular dependency)
- `apps/api/src/wallet/webhook.controller.ts` — Added AgentAutomationJob injection and deposit automation trigger
- `apps/web/src/lib/api.ts` — Added Analytics and Notifications API functions
- `apps/web/src/app/components/Activity.tsx` — Rewired to use real analytics API
- `apps/web/src/app/components/notifications/NotificationsScreen.tsx` — Rewired to use real notifications API

## Next Steps (Phase 11)

Potential future enhancements:
- Push notifications via Firebase/OneSignal
- Export analytics to CSV/PDF
- Advanced filtering in notification center
- Notification preferences settings
