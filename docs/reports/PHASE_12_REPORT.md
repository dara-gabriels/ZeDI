# Phase 12 — Settings & Support

## Summary

Implemented the Settings & Support module for ZeDI Pay, enabling users to manage their sessions, devices, change PIN, and create support tickets. Biometric enrolment endpoints are scaffolded as stubs (full implementation requires native mobile integration).

## Backend Implementation

### Session Management (`/v1/auth/sessions`)

New endpoints added to `AuthController`:

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/v1/auth/sessions` | List all active sessions for current user |
| POST | `/v1/auth/sessions/:id/revoke` | Revoke a specific session |
| POST | `/v1/auth/sessions/revoke-all` | Revoke all sessions (logout everywhere) |

Session response includes:
- `id`, `deviceId`, `issuedAt`, `expiredAt`
- `isCurrent` flag to identify current session

### Device Management (`/v1/auth/devices`)

New endpoints added to `AuthController`:

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/v1/auth/devices` | List all devices for current user |
| POST | `/v1/auth/devices/:id/revoke` | Revoke/untrust a device |
| POST | `/v1/auth/devices/:id/trust` | Mark device as trusted |

Device response includes:
- `id`, `deviceId`, `platform`, `userAgent`
- `lastSeen`, `trustedAt`, `isCurrent`

### PIN Change (Already Existed)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/auth/pin/change` | Change PIN with current PIN verification |

### Biometric (Stubs)

| Method | Endpoint | Status |
|--------|----------|--------|
| POST | `/v1/auth/biometric/register` | Stub - Phase 12+ |
| POST | `/v1/auth/biometric/verify` | Stub - Phase 12+ |

**Note:** Full biometric implementation requires native mobile app integration with platform APIs (Face ID/Touch ID on iOS, Fingerprint/Face Unlock on Android).

### Support Tickets

#### Schema Changes

Added to Prisma schema:
- `TicketStatus` enum: OPEN, IN_PROGRESS, RESOLVED, CLOSED
- `TicketPriority` enum: LOW, MEDIUM, HIGH, URGENT
- `TicketCategory` enum: ACCOUNT, TRANSACTION, BILL_PAYMENT, KYC, SECURITY, BUG, FEATURE_REQUEST, OTHER
- `SupportTicket` model with relations to User
- `TicketReply` model for ticket thread

#### API Endpoints (`/v1/support`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/support/tickets` | Create new support ticket |
| GET | `/v1/support/tickets` | List user's tickets |
| GET | `/v1/support/tickets/:id` | Get ticket with replies |
| POST | `/v1/support/tickets/:id/replies` | Add reply to ticket |
| POST | `/v1/support/tickets/:id/close` | Close a ticket |

Ticket features:
- Categories for routing to appropriate support teams
- Priority levels (LOW/MEDIUM/HIGH/URGENT)
- Status tracking (OPEN → IN_PROGRESS → RESOLVED → CLOSED)
- Reply threading with staff/user identification
- Auto-reopen on user reply to resolved/closed tickets

## Frontend Implementation

### New Screens

1. **SessionsScreen** (`/settings/sessions`)
   - List all active sessions
   - Identify current session
   - Revoke individual sessions
   - Revoke all sessions (with confirmation)
   - Security warning for unfamiliar sessions

2. **SupportTicketsScreen** (`/support/tickets`)
   - List view: All tickets with status badges
   - Create view: Form with subject, category, priority, description
   - Detail view: Ticket info + reply thread
   - Reply input (for open tickets)
   - Close ticket button

### Updated Screens

1. **SettingsScreen**
   - Added "Active Sessions" link to navigate to session management
   - Existing links: Change PIN, Device Binding, Help & Support

2. **HelpSupportScreen**
   - Added "My Support Tickets" button (primary CTA)
   - Kept "Contact Support" button (secondary)
   - FAQ search and categories unchanged

### API Functions Added

```typescript
// Session & Device Management
apiGetSessions()
apiRevokeSession(sessionId)
apiRevokeAllSessions()
apiGetDevices()
apiRevokeDevice(deviceId)
apiTrustDevice(deviceId)

// Support Tickets
apiCreateTicket(subject, description, category, priority)
apiGetTickets()
apiGetTicket(ticketId)
apiAddReply(ticketId, message)
apiCloseTicket(ticketId)
```

## Files Created/Modified

### New Files
- `apps/api/src/support/support.service.ts`
- `apps/api/src/support/support.controller.ts`
- `apps/api/src/support/support.module.ts`
- `apps/web/src/app/components/settings/SessionsScreen.tsx`
- `apps/web/src/app/components/support/SupportTicketsScreen.tsx`

### Modified Files
- `apps/api/prisma/schema.prisma` — Added SupportTicket, TicketReply models, enums
- `apps/api/src/auth/auth.controller.ts` — Added session/device endpoints
- `apps/api/src/app.module.ts` — Added SupportModule import
- `apps/web/src/lib/api.ts` — Added session/device/ticket APIs
- `apps/web/src/app/components/Settings.tsx` — Added Sessions link
- `apps/web/src/app/components/support/HelpSupportScreen.tsx` — Added My Tickets button

## Build Verification

```bash
pnpm --filter web build     # ✅ Passes
```

## Pending/Deferred

1. **Biometric Full Implementation** — Requires native mobile app with platform-specific APIs
2. **Admin Support Dashboard** — Staff interface for managing tickets (Phase 14+ / internal tooling)
3. **Email Notifications** — Ticket status updates to users (can use existing NotificationsService)
4. **File Attachments** — Support ticket attachments (S3 integration)

## Next Steps

Phase 13 per roadmap: **Agent Intelligence**
- Weekly statement LLM summary (investment grade)
- Voice-to-action MVP
- Goal-based spend recommendations
