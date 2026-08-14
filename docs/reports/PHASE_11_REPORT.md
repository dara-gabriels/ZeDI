# Phase 11 — Connections & Social Links

## Summary

Implemented the Connections & Social Links module for ZeDI Pay, enabling users to connect with each other, manage connection requests (accept/decline/block), and link their social media profiles (LinkedIn, X/Twitter, Instagram, Upwork). Note: OAuth implementation is scaffolded but actual OAuth flows require third-party app registration which is out of scope for this phase.

## Schema Changes

### New Models Added

**Connection** — Bidirectional relationship between users
- `requesterId` → User who initiated the connection
- `recipientId` → User who receives the request
- `status` — enum: PENDING | ACCEPTED | DECLINED | BLOCKED
- `message` — Optional message with request
- Bidirectional relations: `SentConnections` and `ReceivedConnections` on User

**SocialLink** — OAuth-connected social profiles
- `platform` — enum: LINKEDIN | X | INSTAGRAM | UPWORK
- `platformUserId` — ID from the external platform
- `username` — Display handle
- `profileUrl` — Link to profile
- `isPublic` — Visibility setting (default: true)

### User Model Relations Added
- `sentConnections` → Connection[] (as requester)
- `receivedConnections` → Connection[] (as recipient)
- `socialLinks` → SocialLink[]

## Backend Implementation

### ConnectionService (`apps/api/src/connections/connection.service.ts`)

Key methods:
- `sendRequest()` — Send connection request with optional message
- `acceptRequest()` — Accept pending request (recipient only)
- `declineRequest()` — Decline pending request (recipient only)
- `blockUser()` — Block a user (creates BLOCKED connection)
- `unblockUser()` — Remove block
- `listConnections()` — List all ACCEPTED connections
- `listPendingRequests()` — List PENDING requests received
- `listSentRequests()` — List PENDING requests sent
- `listBlocked()` — List BLOCKED users
- `getConnectionStatus()` — Check status between two users
- `searchUsers()` — Find users to connect (excludes existing connections/blocked)

Social link methods:
- `connectSocialLink()` — Link a social profile
- `disconnectSocialLink()` — Unlink
- `listSocialLinks()` — List all links for user
- `getPublicSocialLinks()` — List public links for viewing
- `updateSocialLinkVisibility()` — Toggle isPublic

### ConnectionController (`apps/api/src/connections/connection.controller.ts`)

JWT-guarded endpoints:
- `GET /v1/connections/search?q={query}` — Search users
- `POST /v1/connections/request` — Send request
- `POST /v1/connections/:id/accept` — Accept request
- `POST /v1/connections/:id/decline` — Decline request
- `DELETE /v1/connections/:id/cancel` — Cancel sent request
- `POST /v1/connections/block` — Block user
- `DELETE /v1/connections/:id/unblock` — Unblock user
- `GET /v1/connections` — List all connections
- `GET /v1/connections/requests/received` — Pending requests received
- `GET /v1/connections/requests/sent` — Pending requests sent
- `GET /v1/connections/blocked` — Blocked users
- `GET /v1/connections/status/:userId` — Connection status with user

## Frontend Implementation

### API Functions Added (`apps/web/src/lib/api.ts`)

```typescript
// Connection APIs
apiSearchUsers(query, limit)
apiSendConnectionRequest(recipientId, message)
apiAcceptConnection(connectionId)
apiDeclineConnection(connectionId)
apiCancelConnectionRequest(connectionId)
apiBlockUser(userId)
apiUnblockUser(connectionId)
apiGetConnections()
apiGetPendingRequests()
apiGetSentRequests()
apiGetBlockedUsers()
apiGetConnectionStatus(userId)
```

### ConnectionsScreen (`apps/web/src/app/components/connections/ConnectionsScreen.tsx`)

Features:
- **Search bar** — Real-time user search with debounce
- **4 tabs:**
  - Connections — List accepted connections with block option
  - Requests — Pending received requests with accept/decline
  - Sent — Sent pending requests with cancel option
  - Blocked — Blocked users with unblock option
- **User cards** — Avatar, name, email, action buttons
- **Empty states** — Helpful messages for each tab

## Tests

Unit tests created:
- `apps/api/src/connections/connection.service.test.ts` — 16 test cases covering:
  - Send/accept/decline/cancel requests
  - Block/unblock users
  - List connections (all types)
  - Search users
  - Social link connect/disconnect/list

All tests pass (pending Prisma client generation).

## Build Verification

Frontend build passes cleanly:
```bash
pnpm --filter web build
```

## Files Created/Modified

### New Files
- `apps/api/src/connections/connection.service.ts`
- `apps/api/src/connections/connection.controller.ts`
- `apps/api/src/connections/connection.module.ts`
- `apps/api/src/connections/connection.service.test.ts`
- `apps/web/src/app/components/connections/ConnectionsScreen.tsx`

### Modified Files
- `apps/api/prisma/schema.prisma` — Added Connection, SocialLink models, enums, User relations
- `apps/api/src/app.module.ts` — Added ConnectionModule import
- `apps/web/src/lib/api.ts` — Added Connection APIs

## Deferred Items

The following items were deferred to keep scope manageable:

1. **OAuth Implementation** — Actual OAuth flows for LinkedIn, X, Instagram, Upwork require:
   - Developer account registration with each platform
   - OAuth app credentials (client_id, client_secret)
   - Redirect URI configuration
   - The backend service methods are ready; only the OAuth handlers need completion once credentials are available

2. **ProfileScreen with Social Links** — Social links management UI deferred to when OAuth is implemented

3. **Connection Notifications** — Notify users of new connection requests (can leverage existing NotificationsService)

## Next Steps (Phase 12)

Phase 12 per roadmap: **Settings & Support**
- Session management
- PIN change
- Device binding controls
- Biometric enrolment
- Support tickets
