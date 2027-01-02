# Make My Marriage
API Design Documentation

| Document control | Details |
|---|---|
| Version | 1.0 |
| Date | 23 December 2026 |
| Product owner | Rajashekar A S |
| Status | Approved API design baseline for V1; implementation pending |
| Architecture | Full-stack Next.js modular monolith; Node.js worker |
| Interface | REST; JSON over HTTPS; /api/v1 |
| Stack | TypeScript, Next.js Route Handlers, Zod, MongoDB Atlas and Mongoose |
| Scope | 16 modules, 3 portals, 4 roles, 25 approved collections |
| Baseline | Approved PRD v1.0, HLD v1.0 and Database Design v1.0 |

## Executive summary

This document translates the product requirements, high-level system architecture and database design into a coherent set of HTTP API contracts. The management, guest and photographer portals use the same domain and Next.js backend. Registered users authenticate using database-backed opaque sessions; accountless guests and photographers exchange secure links for scoped temporary sessions. All protected operations validate current authorization, tenant ownership and workspace lifecycle on the server.

The design uses REST conventions, request/response DTOs, shared validation and error handling, page-based pagination, optimistic concurrency and durable asynchronous commands. MongoDB Atlas stores data and job state; Amazon S3 stores private files and generated artifacts; Amazon SES sends emails; Google Places supplies vendor discovery; YouTube supplies external video playback. No separate Express server, microservices, Redis, real-time sockets, vendor bookings or additional database collections are required.

All examples are illustrative, with fictional names, IDs, dates and provider placeholders. The API design is approved, not implemented, deployed, security-audited or load-tested. Detailed model/service implementation, exact request schema definitions for all variants and the executable OpenAPI specification remain LLD/development work. Automated tests and database backups remain deferred for V1. Use synthetic wedding data until operational safeguards have been established.

### Contents

1. API design objectives
2. API architecture
3. REST API standards
4. Request and response contracts
5. Authentication and authorization
6. Module-wise API design (M01-M16)
7. Background job API design
8. API request processing architecture
9. API folder structure
10. API validation strategy
11. Multi-tenant API security
12. API security standards
13. Concurrency and idempotency
14. Application error codes
15. Frontend API integration
16. System and operational APIs
17. API performance strategy
18. API documentation and development tools
19. API verification strategy
20. API development sequence
21. Final architecture decisions
22. Approved API implementation defaults and clarifications
23. Project progress and references

## 1. API design objectives

- Connect the frontend to domain services and persistence; cover the 16 approved modules.
- Implement registered and link-based authentication, role permissions, resource authorization and tenant isolation.
- Provide consistent input validation, DTOs, status codes, errors and list filtering.
- Authorize upload/download operations without exposing private storage.
- Integrate managed external services and durable background processing.
- Maintain consistency for concurrent edits, invitations, attendance, media quota and lifecycle changes.
- Keep the modular monolith simple, maintainable and suitable for a learning project.

## 2. API architecture

The full-stack Next.js App Router exposes REST Route Handlers on Node.js. There is no independent Express backend. Server Components may invoke the same secured internal services directly instead of calling their own HTTP endpoints. Client Components use the same-origin API; the worker shares domain contracts, models and configuration from the repository.

**Figure 1. API system context**

```mermaid
flowchart TB
  M[Management portal] --> N[Nginx HTTPS]
  G[Guest portal] --> N
  P[Photographer portal] --> N
  N --> R[Next.js Route Handlers /api/v1]
  R --> A[Auth, authorization, validation]
  A --> S[Domain services]
  S --> D[Repositories / MongoDB Atlas]
  S --> I[Google Places and S3 signing]
  S --> J[Durable MongoDB jobs]
  J --> W[Node.js worker]
  W --> E[SES, S3 and Sharp]
  B[Browser file transfer] --> O[Private S3]
```

| Technology | Responsibility |
|---|---|
| Next.js App Router | Route Handlers and page rendering |
| Node.js | Server and worker runtime |
| TypeScript | Type-safe contracts |
| Zod | Request validation |
| MongoDB Atlas and Mongoose | Persistent data and atomic operations |
| TanStack Query | Client request/refetch and server state |
| Amazon S3 | Private media, staging and export storage |
| Amazon SES | Email delivery |
| Google Places API (New) and Maps | Vendor discovery and visualization |
| Sharp | Image processing |
| Node.js worker | Durable asynchronous tasks |
| Nginx | HTTPS reverse proxy |

## 3. REST API standards

Use versioned routes under `/api/v1`. For example, `https://makemymarriage.example/api/v1/events`. The example domain is not a deployed service. Breaking changes can later use /api/v2.

| HTTP method | Meaning | Example |
|---|---|---|
| GET | Retrieve; no destructive business mutation | /events |
| POST | Create or initiate action | /events, /website/publish |
| PATCH | Update selected fields | /events/:eventId |
| PUT | Set a specific resource | /guest/:grantId/events/:eventId/rsvp |
| DELETE | Remove or initiate removal | /events/:eventId |

Use lowercase plural resources, kebab-case for multiword paths, camelCase JSON fields, ObjectId strings for resource IDs and snake_case enums. Explicit action endpoints handle state transitions. Every route table is relative to /api/v1. A colon identifies a path parameter. A successful GET can refresh valid session activity or audit safe access metadata; it must not perform a business write such as deleting a resource.

A registered user belongs to at most one wedding. Resolve the wedding from the current authorized membership, not a client-supplied weddingId. Example: GET /api/v1/events lists the active member's wedding events. For external portals, resolve the tenant and subject from the verified session and matching grant. A guessed resource ID or public slug is not authorization.

## 4. Request and response contracts

### 4.1 Headers and content types

| Header | Use |
|---|---|
| Content-Type: application/json | JSON request body; multipart for import preview |
| Accept: application/json | JSON response where applicable |
| Cookie | Browser-managed registered or portal authentication |
| X-CSRF-Token | Session-bound protection for state-changing requests |
| Idempotency-Key | Supported retry-safe asynchronous command identity |
| X-Request-Id | Safe server-generated correlation ID, returned to client |

Validate declared content type and body size. S3 file upload form fields and file bytes are sent directly to S3, not as JSON to application routes. Direct artifacts/redirects, 204 responses and health checks are explicit exceptions to the JSON envelope.

### 4.2 Success response

```json
{
  "success": true,
  "message": "Event created successfully",
  "data": {
    "id": "6741a123456789abcdef0123",
    "name": "Haldi Ceremony",
    "status": "scheduled",
    "version": 1
  }
}
```

A success message is optional. All ordinary resource endpoints return allowlisted DTOs (data transfer objects) rather than raw Mongoose documents. A create/update returns the current DTO; a list returns an array of DTOs with pagination where applicable. DTOs use id instead of _id, ISO timestamps, decimal strings for money, safe relationship IDs and current version for versioned records. Omitted optional fields and explicit nulls are consistently handled by the relevant schema; PATCH omission means no change, explicit null clears a nullable optional reference or field.

### 4.3 Error response

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please provide valid event details",
    "details": [
      {
        "field": "name",
        "message": "Event name is required"
      }
    ]
  },
  "requestId": "req_8c1b230"
}
```

Details are optional and code-specific. Unauthenticated or unauthorized callers do not receive internal resource details.

### 4.4 Pagination, filtering and sorting

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 50,
    "totalItems": 450,
    "totalPages": 9,
    "hasNextPage": true
  }
}
```

| Parameter | Contract |
|---|---|
| page | Positive integer; default 1 |
| limit | Positive integer; default 50; maximum 100 |
| search | Optional bounded text; endpoint-specific fields |
| sortBy | Endpoint-specific allowlist |
| sortOrder | asc or desc |
| Filters | Endpoint-specific typed allowlist |

Use stable sorting with an ID tie-breaker. Compute total lines/items within authorized scope. Example: GET /api/v1/guests?page=2&limit=50&side=bride&sortBy=name&sortOrder=asc. Provider continuation tokens are separate from application list pagination. Cursor pagination is deferred until needed.

### 4.5 HTTP status codes

| Code | Meaning | Example |
|---|---|---|
| 200 | OK | Read, update or completed action |
| 201 | Created | New event, guest or expense |
| 202 | Accepted for processing | Email, import, photo validation or export |
| 204 | No content | Logout or synchronous deletion; no JSON body |
| 302 | Found | Authorized redirect to public-designated asset |
| 400 | Bad request | Malformed JSON |
| 401 | Unauthorized | Invalid or expired authentication |
| 403 | Forbidden | Manager attempting to archive |
| 404 | Not found | Missing or inaccessible resource |
| 409 | Conflict | Stale version or business conflict |
| 410 | Gone | Known authorized artifact expired |
| 413 | Payload too large | Oversized request/file |
| 415 | Unsupported media type | Invalid file or request format |
| 422 | Unprocessable content | Invalid input values |
| 429 | Too many requests | Rate limiting |
| 500 | Internal server error | Unexpected safe failure |
| 502 | Bad gateway | Provider failure |
| 503 | Service unavailable | Database/dependency temporarily unavailable |

202 means accepted, not completed. Return the applicable operationId, uploadId, exportId or domain state to enable follow-up. 204 has no body. Private responses and signing responses are non-cacheable.

## 5. Authentication and authorization

### 5.1 Access notation

| Code | Access type |
|---|---|
| P | Public; no account session required |
| U | Authenticated registered user; membership not necessarily required |
| A | Current wedding administrator |
| M | Current approved family manager |
| G | Valid guest portal session and matching active invitation |
| PH | Valid photographer portal session and matching upload grant |

Access in tables is further restricted by tenant, state, role and resource entitlement. A and M mean active authorized membership, not a client-supplied role. Account routes remain available after workspace access is lost. Pending-deletion recovery is separately authorized for either admin.

### 5.2 Session policy

| Policy | Approved value |
|---|---|
| Identity | Custom opaque database-backed sessions |
| Registered storage | HTTP-only Secure cookie; digest stored in MongoDB |
| Registered device limit | One active session; latest login wins |
| Inactivity | 7 days |
| Absolute lifetime | 30 days |
| Guest/photographer portal session | 8 hours; reopen valid link to obtain new session |
| Registration/login verification | No email verification |
| JWT | Not used in V1 |
| Guest link | Valid until revoked, regenerated or workspace retention ends; state checked |
| Photographer link | Valid until manually revoked; lifecycle/access restrictions apply |

**Figure 2. Registered login and request authorization**

```mermaid
flowchart LR
  U[Credentials] --> V[Validate password]
  V --> S[Atomic session replacement]
  S --> C[Secure HTTP-only cookie]
  C --> R[Protected request]
  R --> A[Session + membership + lifecycle + permission]
```

Latest-login-wins: a unique userId index and atomic replacement ensure the newest successful login replaces the prior token digest. The old device receives 401 on its next protected request. Refresh inactivity without extending the absolute expiry or touching a replacement session. Logout matches the current credential. TTL cleanup is asynchronous, so check expiry on every protected request. Revocation does not require pushing an event to the old browser.

### 5.3 Permissions matrix

| Capability | A | M | G | PH |
|---|---|---|---|---|
| Edit wedding details | Yes | Yes | No | No |
| Partner invite; approve/remove managers | Yes | No | No | No |
| Events and tasks | Full | Full | Assigned event reads | No |
| Guests, invitations and reminders | Full | Full | Own invitation | No |
| RSVP | All | All | Own assigned event | No |
| Expense tracker and vendor discovery | Yes | Yes | No | No |
| Website customization | Yes | Yes | No | No |
| Event video viewing | All | All | Assigned only | No |
| Gallery view/download | Yes | Yes | All wedding photos | No |
| Photo upload | Yes | Yes | Permitted albums | Authorized albums |
| Delete photos or albums | Yes | Yes | No | No |
| Wedding information export | Yes | Yes | No | No |
| Selected photo ZIP | Yes | Yes | Yes | No |
| Workspace lifecycle | Yes | No | No | No |
| Own account settings | Yes | Yes | N/A | N/A |

In all cases lifecycle and current entitlement apply. Public visitors can view only explicitly published general content.

## 6. Module-wise API design

The 16 modules below use the approved 25-collection database design. The common success/error contracts in Section 4 apply unless noted. GET details return a scoped DTO; lists support relevant filters and bounded pagination. Versioned mutations accept the expected version (including expected version on destructive operations via a validated conditional header where a body is inappropriate). The server controls tenant, role, timestamps, author, counters and internal state.

### M01 - Authentication and account management

Collections: users, sessions, recovery_tokens, media.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| POST | /auth/register | P | 201 | Create account |
| POST | /auth/login | P | 200 | Login; establish session |
| POST | /auth/logout | U | 204 | Invalidate matching session |
| GET | /auth/session | U | 200 | Retrieve authenticated context |
| POST | /auth/forgot-password | P | 202 | Request password reset |
| POST | /auth/reset-password/validate | P | 204 | Check a link without consuming it. Unavailable links return 410. |
| POST | /auth/reset-password | P | 204 | Reset password |
| POST | /auth/change-password | U | 204 | Change password |
| GET | /auth/profile | U | 200 | Retrieve own profile |
| PATCH | /auth/profile | U | 200 | Update profile |

**Registration request**

```json
{
  "name": "Ramesh Kumar",
  "email": "ramesh@example.com",
  "password": "<user-entered-password>"
}
```

Response: 201 with id, name and email. Normalize email, enforce unique index and hash password with Argon2id. No email verification, automatic login or wedding creation. Duplicate registered email produces 409.

**Login request and response**

```json
{
  "email": "ramesh@example.com",
  "password": "<user-entered-password>"
}
```

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "6741a123456789abcdef0101",
      "name": "Ramesh Kumar"
    },
    "membership": {
      "weddingId": "6741a123456789abcdef0102",
      "role": "admin"
    },
    "session": {
      "absoluteExpiresAt": "2027-01-22T06:00:00Z"
    }
  }
}
```

Set-Cookie returns the credential, not the JSON body. A user without an approved membership has membership=null. Session context includes safe own pending invitation/recovery state as applicable and a CSRF token; it grants no planning access until membership is approved. Never expose raw session tokens, hashes or digests.

| Endpoint | Request body |
|---|---|
| /auth/forgot-password | email |
| /auth/reset-password/validate | token |
| /auth/reset-password | token, newPassword |
| /auth/change-password | currentPassword, newPassword |
| PATCH /auth/profile | name, phoneNumber, profilePhotoMediaId |

Recovery uses a single-use 15-minute credential and a generic 202 response for known and unknown addresses. Development schedules delivery with Next.js `after()`. A 202 confirms acceptance only. Durable queued delivery remains planned. Reset consumes the credential, increments the credential version and invalidates the session in one transaction. Require fresh login. Authenticated password change remains planned and must also invalidate the session. Profile image upload is in M15. Changing registered email and self-service account deletion are deferred.

### M02 - Wedding workspace management

**Phase 3.3 implementation** — GET and POST are available at `/api/v1/wedding`. Both use the current session. GET resolves the wedding from the user's membership and returns 404 if unassigned. POST requires a first-party origin, `X-MMM-Request: 1`, the session's `X-CSRF-Token` and JSON up to 8 KiB. Unexpected fields or invalid details return 422. An existing membership returns 409, including concurrent duplicate submissions. The India-first form uses `Asia/Kolkata`. The remaining operations below are planned.

Normal GET access is limited to active, completed and unexpired archived weddings. Restricted or unknown states and archives without a valid future deadline return 404 for both roles. Pending-deletion recovery requires a separate admin operation. Unsupported route methods return 405 before authentication with `Allow: GET, POST` and a request ID.

Run `npm run test:wedding:atlas` with the dedicated `mmm_test` configuration in `.env.test.local`. The test calls the route handlers directly, creates temporary accounts and removes their records afterward.

Collections: weddings, memberships, member_invites, website_settings.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| POST | /wedding | U | 201 | Create workspace |
| GET | /wedding | A, M | 200 | Retrieve details. The `X-Server-Time` header supplies the UTC timestamp used by Events for status and date filters. |
| PATCH | /wedding | A, M | 200 | Edit details |
| POST | /wedding/partner-invite | A | 202 | Invite second admin |
| GET | /wedding/lifecycle | A, M | 200 | Retrieve lifecycle |

**Create wedding request**

```json
{
  "title": "Ramesh Weds Priya",
  "brideName": "Priya",
  "groomName": "Ramesh",
  "weddingDate": "2027-05-20",
  "timezone": "Asia/Kolkata",
  "traditionCode": "telugu",
  "location": {
    "city": "Bengaluru",
    "state": "Karnataka",
    "country": "India"
  }
}
```

Check no current membership, create active workspace, admin slot 1, unpublished website settings and initial counters/reminder settings in one transaction. Respond with id, title, weddingDate, role=admin and state=active. PATCH allows wedding title, couple names, date, timezone, supported location, tradition and validated couplePhotoMediaId. Internal counters, role and lifecycle are not general PATCH fields.

Partner invitation accepts inviteeName and email; queues email and returns invitation ID, state and operationId. Only one open partner invitation should be admitted into slot 2. The claim workflow in M03 fills the second admin slot, without creating a separate wedding or a manager-approval step. Third admin is rejected. Lifecycle actions are in M16.

**Phase 4.3 development implementation** — Send `POST /api/v1/wedding/partner-invite` with the same session, origin and CSRF headers as wedding creation. Send only `inviteeName` and `email` as JSON. The process-local limit is 10 valid attempts per admin per hour. Provider preflight failures return 503 without reserving the slot. A 202 response contains `id`, `intendedRole`, `status`, `tokenVersion` and `operationId` under `data`.

The requesting admin can check `GET /api/v1/operations/{operationId}` for the current attempt. It returns `operationId`, `type` (`partner_invite`) and `status` only. Status can be queued, running, succeeded (provider accepted), failed, canceled or uncertain. Replacing the same invitation supersedes its previous operation ID. A failed send cancels only the matching version. After five minutes without completion the operation reports uncertain. A fresh POST can replace the interrupted attempt. There is no automatic resend.

After provider acceptance the server tries the version-guarded success update up to three times without sending again. If confirmation still fails, the server records `uncertain` and keeps the link redeemable. A persisted uncertain attempt requires explicit cancellation before replacement. If even the uncertainty write fails, the running attempt becomes uncertain and redeemable after the five-minute timeout. Missing or unavailable database configuration returns 503 `DATABASE_UNAVAILABLE`.

Development uses Next.js `after` and stores only the current delivery metadata on the invite. A process restart can interrupt delivery. A durable worker is deferred. The email uses `APP_URL/invite#token=…`.

### M03 - Family member management

Collections: memberships, member_invites, users, jobs.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /members | A, M | 200 | List approved collaborators |
| GET | /member-invites | A | 200 | List invitation states |
| POST | /member-invites | A | 202 | Invite family manager |
| POST | /member-invites/preview | Public link holder | 200 | Review an invitation without accepting |
| GET | /member-invites/me | U | 200 | Check own request status |
| POST | /member-invites/claim | U | 200 | Redeem partner/family token |
| POST | /member-invites/:inviteId/approve | A | 200 | Approve manager |
| POST | /member-invites/:inviteId/reject | A | 200 | Reject request |
| POST | /member-invites/:inviteId/resend | A | 202 | Resend unclaimed invite |
| POST | /member-invites/:inviteId/cancel | A | 200 | Cancel pending invite |
| DELETE | /members/:membershipId | A | 204 | Remove manager |

**Phase 4.6 implementation** — GET `/api/v1/members` returns `data.members` for the caller’s wedding. Each row contains the membership `id`, name, role, isCreator, isCurrentUser, joinedAt and nullable profilePhotoMediaId. Only admins receive email addresses. Admins appear first. Pending requests are available separately through `GET /api/v1/member-invites?status=pending_approval`.

Either admin can POST `{"tokenVersion":1}` with the displayed version to approve or reject a pending family invitation. The response contains id, status and tokenVersion. Approval adds the manager in the same transaction. Rejection leaves the account unassigned. A concurrent decision on the same version that has already been handled returns 410. Refresh the list after a conflict or unavailable request.

DELETE uses the current membership ID from the roster and needs no body. Both POST and DELETE require the session cookie, allowed Origin, X-MMM-Request and X-CSRF-Token. Only active and completed weddings allow changes. Removing an admin returns 403. Missing, replaced or other-wedding membership IDs return 404. Success returns 204 with no body. The user's account remains signed in and subsequent requests recheck membership. Invitation decisions record history, while the roster determines current access. Task unassignment awaits the task module.

The roster must include the requesting account before profile lookup. If removal commits before the roster read, the request returns 403 `MEMBER_FORBIDDEN`. Email visibility uses the role in that same roster. Protected pages compare wedding ID and role during session revalidation on focus, visibility return and browser history restoration. A change reloads the page even when the session token is unchanged.

Use the [member management Postman collection](postman/MemberManagement.postman_collection.json) with private environment values. Select one decision at a time and verify the current manager before removing a membership.

**Phase 4.5** — Preview and claim accept only `{"token":"<43-character link token>"}` with the first-party JSON headers. The browser removes the fragment and keeps the token in session storage for this tab through registration and login. Preview shows the wedding title, inviter, masked recipient and role for an available invitation. Claim additionally requires a session, matching email and X-CSRF-Token. A partner receives approved admin membership. Family requests return pending_approval without workspace access. Expired or replaced links return 410. If the claim response is lost, preview again to retrieve the signed-in recipient’s outcome.

While delivery confirmation is in progress, preview and claim return 503 `INVITE_DELIVERY_PENDING` with a three-second Retry-After header. Keep the token and retry preview. A running delivery with a missing receipt remains redeemable after the five-minute confirmation window.

GET /member-invites/me reads the signed-in user's own status for active or completed weddings. It reports approved only for the current membership, otherwise the latest pending request before a rejection, or none. Pending requests redirect onboarding to /pending-approval and block wedding creation with 409 INVITE_PENDING. Claim and wedding creation each increment the same account counter in their transaction so concurrent attempts recheck eligibility on retry. [Postman examples](postman/InvitationAcceptance.postman_collection.json).

Invitation records returned to admins include `tokenVersion`. Approve, reject, resend and cancel require the positive integer `tokenVersion` from the displayed invitation. Missing or invalid versions return 422. A stale version returns 409 `INVITE_CONFLICT`. Refresh the invitation list and ask the admin to review the current record before acting again.

**Phase 4.4 development implementation** — Both wedding admins can create family invitations and list the team's invitations. POST uses the same first-party, session and CSRF headers as partner invitations. Submit only `inviteeName` and `email`. The server assigns manager access subject to approval. GET accepts one optional `status` filter (invited, pending_approval, approved, rejected, canceled or expired). Results include the effective status at read time, delivery status and version. Counts for `invited` and `pendingApproval` cover the entire wedding regardless of filter.

Resend and cancel accept only `{"tokenVersion":1}` with the current version. Resend rotates the link, starts another seven days and queues the correct template. Both admins can manage family invitations. Delivery in progress or uncertain blocks resend. Cancel an uncertain invitation before inviting again. Expired links require a fresh invite. Accepted requests go through approval or rejection instead. Only the requesting admin can check the current operation via `GET /api/v1/operations/{operationId}` (family type `family_invite`).

The shared process-local allowance is 10 send attempts per admin per hour. Resends also share a three-per-invitation hourly limit across admins. Wait 60 seconds from the latest queued delivery before resending. Rate-limited requests return 429 with `Retry-After`.

**Invite family manager**

```json
{
  "inviteeName": "Suresh Kumar",
  "email": "suresh@example.com"
}
```

Return invite id, intendedRole=manager, status=invited and queued operationId. GET supports status filters. Claim accepts token; the account email must match the intended normalized email and the requester must possess the valid link. The invite is single-use for joining, with a proposed/approved seven-day redemption lifetime. Pending approval does not grant a membership. Approve uses a transaction checking unique membership and invite state.

**Figure 3. Membership admission**

```mermaid
flowchart TB
  I[Admin invitation] --> R[Register or log in]
  R --> C[Claim valid link and match email]
  C -->|Partner| A[Admin slot 2]
  C -->|Family| P[Pending admin approval]
  P --> Y[Approved manager]
  P --> N[Rejected; no access]
```

Resend may rotate an unclaimed credential. Neither admin can remove the other. Removing a manager revokes workspace access immediately, unassigns incomplete tasks as appropriate and preserves historical attribution. Registered account itself remains. Role and lifecycle mutations remain admin-only. No email verification for registration implies account ownership and recovery risks; possession of the emailed member invitation is still required for claiming it.

### M04 - Wedding dashboard

Collections: weddings, events, guests, guest_invites, event_attendance, tasks, expenses.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /dashboard/summary | A, M | 200 | Combined dashboard metrics |

**Phase 5.7 implementation** — The authenticated endpoint returns `wedding` (ID, title, date, timezone, state and days remaining), `events` (total, draft, upcoming, ongoing, past, completed and canceled counts), `asOf`, `nextChangeAt`, `ongoingEvents` and `upcomingEvents`. Each preview list includes at most three events ordered by start time and ID, with ID, name, start, end and venue name. Only scheduled events are classified by time. The start is inclusive and the end exclusive. Completion is explicit. The optional `X-Wedding-Id` must match the current membership. Archived weddings remain readable until archive expiry.

The example below illustrates the longer-term dashboard including future modules.

```json
{
  "success": true,
  "data": {
    "wedding": {
      "title": "Ramesh Weds Priya",
      "weddingDate": "2027-05-20",
      "daysRemaining": 120
    },
    "events": {
      "total": 6,
      "upcoming": 4,
      "completed": 2
    },
    "guests": {
      "totalUniqueGuests": 500,
      "invitationsEmailAccepted": 400,
      "eventAllocations": 850,
      "acceptedResponses": 550,
      "declinedResponses": 100,
      "pendingResponses": 200
    },
    "tasks": {
      "total": 40,
      "todo": 6,
      "inProgress": 4,
      "completed": 30,
      "overdue": 3,
      "completionPercentage": 75
    },
    "expenses": {
      "currency": "INR",
      "total": "450000.00",
      "byCategory": [
        {"category": "Venue", "amount": "150000.00"},
        {"category": "Catering", "amount": "120000.00"},
        {"category": "Other", "amount": "180000.00"}
      ]
    }
  }
}
```

These fictional values illustrate the metric definitions, not a current wedding. The real DTO includes bounded upcomingEvents and recentExpenses lists. Query-time aggregation; no dashboard collection. Unique guests differ from event allocations; canceled events excluded from active attendance figures. Overdue is a subset of incomplete tasks. Zero tasks produce zero completion percentage. Countdown derives from wedding local date. Expense sums use exact decimal strings. Quick actions call existing create APIs. No recent-activity feed or separate upcoming-deadline module.

### M05 - Event management

Collections: ceremony_templates, events, event_attendance, media.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /ceremony-templates | A, M | 200 | List regional templates |
| GET | /ceremony-templates/:templateId | A, M | 200 | View ceremonies |
| POST | /events/from-template | A, M | 201 | Create draft ceremonies |
| GET | /events | A, M | 200 | List/filter events |
| POST | /events | A, M | 201 | Create custom event |
| GET | /events/calendar | A, M | 200 | Calendar date range |
| GET | /events/:eventId | A, M | 200 | Event details |
| PATCH | /events/:eventId | A, M | 200 | Edit/reschedule event |
| POST | /events/:eventId/cancel | A, M | 200 | Cancel event |
| DELETE | /events/:eventId | A, M | 204 | Delete and resolve dependencies |
| GET | /events/:eventId/guests | A, M | 200 | List allocated guests |

Regional templates: Telugu, Kannada, Tamil, North Indian, Muslim and Christian as initial choices. Template contents are culturally configurable, and custom events are allowed.

**Phase 5.4 implementation** — The [Events collection](postman/Events.postman_collection.json) covers login and the first ten endpoints above. Guest allocation is pending. Use a disposable development wedding and a private Postman environment with `email` and `password`. The import example leaves two drafts. The cancellation and deletion examples target the custom dinner.

- Writes require the session cookie, allowed Origin, `X-MMM-Request: 1` and `X-CSRF-Token`. JSON bodies are limited to 16 KiB. Membership determines the wedding. Unexpired archives allow reads only.
- Template import returns an array of drafts. A stale template version or a ceremony code already imported for this wedding returns 409. Codes are shared across traditions. Custom names may repeat.
- Changing the venue name, address, city, state or postal code clears the previous map pin unless PATCH includes replacement `venue.mapCoordinates` with numeric `latitude` and `longitude`. Set `venue.mapCoordinates` to `null` to remove just the pin. Unrelated edits preserve it.
- Use the returned integer `version` in PATCH and cancel bodies, including zero. DELETE requires a quoted version header such as `If-Match: "2"`. A stale version returns 409. Use PATCH to schedule a draft or mark a scheduled event completed. Canceled and completed events cannot be edited.
- List filters include `search`, stored `status`, `from` and `to`. Use `sortBy=startAt|name|createdAt`, `sortOrder=asc|desc`, `page` and `limit`. Calendar requires both dates and accepts at most 366 days. Both endpoints interpret inclusive dates in India Standard Time and exclude events ending exactly at the range start. Calendar returns scheduled and completed events only.
- Banner writes and guest, reminder and other dependent workflows await their modules. Deletion returns 409 `EVENT_LINKED` for detected links until cleanup and disposition workflows are available.

**Create draft events from template**

```json
{
  "templateId": "6741a123456789abcdef0200",
  "templateVersion": 1,
  "ceremonyCodes": ["haldi", "wedding", "reception"]
}
```

Copy selected ceremony definitions into distinct editable drafts. Return the created events. Template revisions do not update existing events. Refetch before retrying a template creation after an ambiguous response.

**Create scheduled event**

```json
{
  "name": "Haldi Ceremony",
  "description": "Traditional Haldi ceremony",
  "startAt": "2027-05-19T04:30:00Z",
  "endAt": "2027-05-19T06:30:00Z",
  "timezone": "Asia/Kolkata",
  "venue": {
    "name": "Wedding Convention Hall",
    "address": "Bengaluru, Karnataka"
  },
  "dressCode": "Yellow traditional attire",
  "rsvpDeadlineAt": "2027-05-15T18:29:59Z",
  "status": "scheduled"
}
```

The event starts at 10 AM IST, ends at noon IST. The response returns created DTO including id, version and timestamps. PATCH uses the editable fields above, bannerMediaId and expected version. Event details also include summary attendance and related references where appropriate. GET /events accepts status, search, date range and allowed sorts. GET /events/calendar?from=2027-05-01&to=2027-05-31 returns bounded overlapping events (local dates in wedding timezone), with start/end, status and display information. GET /events/:eventId/guests supports RSVP filters.

Status values: draft, scheduled, completed, canceled. Scheduled events require valid start/end times; end is later than start; RSVP deadline cannot be later than start. Derive upcoming/ongoing/past states from dates and status. Updates immediately change guest-facing views. Canceling a scheduled event prevents pending reminders. Completed/canceled events can remain for history. Deletion requires explicit dependency handling, preserves expense/task records by detaching event references, removes event allocations/videos/public designations and requires an explicit album disposition (convert to general or remove). If dependency choices are needed, reject with conflict and show them before executing deletion; this can be expressed through validated deletion parameters. File cleanup continues through jobs after the database operation.

### M06 - Task planner

Collections: tasks, memberships, events.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /tasks | A, M | 200 | List/filter tasks |
| POST | /tasks | A, M | 201 | Create task |
| GET | /tasks/:taskId | A, M | 200 | Task detail |
| PATCH | /tasks/:taskId | A, M | 200 | Edit/assign/change status |
| DELETE | /tasks/:taskId | A, M | 204 | Delete task |

```json
{
  "title": "Confirm photography arrangements",
  "description": "Discuss timings with the photographer",
  "assignedToMembershipId": "6741a123456789abcdef0301",
  "priority": "high",
  "status": "todo",
  "eventId": "6741a123456789abcdef0123",
  "dueAt": "2027-05-10T12:30:00Z"
}
```

Assignment, dueAt, description and event are optional. Validate approved same-wedding membership and event. Priority low/medium/high; status todo/in_progress/completed.

| Filter | Meaning |
|---|---|
| status | todo, in_progress, completed |
| priority | low, medium, high |
| assignedToMembershipId | Assigned member |
| eventId | Event association |
| dueFrom, dueTo | Deadline range |
| overdue | Incomplete tasks with elapsed deadline |
| search | Task title |

Example: GET /tasks?status=in_progress&priority=high. PATCH /tasks/:taskId accepts {"status":"completed","version":2}; completing sets completedAt, reopening clears it. Assign/reassign using the same PATCH, rather than adding redundant endpoints. No predefined wedding checklist.

### M07 - Guest management

Collections: guests, family_groups, event_attendance, guest_invites.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /guests | A, M | 200 | List/search/filter guests |
| POST | /guests | A, M | 201 | Create guest |
| GET | /guests/:guestId | A, M | 200 | Guest detail |
| PATCH | /guests/:guestId | A, M | 200 | Update guest |
| DELETE | /guests/:guestId | A, M | 204 | Remove guest and revoke access |
| POST | /guests/check-duplicates | A, M | 200 | Potential duplicate matches |

```json
{
  "name": "Suresh Kumar",
  "email": "suresh@example.com",
  "phoneNumber": "+919876543210",
  "side": "groom",
  "category": "relatives",
  "relationship": "Uncle",
  "familyGroupId": "6741a123456789abcdef0400",
  "notes": "Invited for the wedding and reception"
}
```

Email/phone optional; links can be shared manually. Guest contact information and notes are management-only. Side is bride, groom, both or unspecified. Custom categories are supported. GET /guests supports search (name, email, phone), side, category, familyGroupId, eventId, rsvpStatus, invitationStatus; require eventId for event-specific RSVP filter. Return safe invitation indicators and attendance summaries. Duplicate check accepts name and optional email/phone and an optional excluded guest ID during editing. Normalize names and contacts and compare name+email or name+phone within the wedding. Shared contact data alone is not a duplicate; present candidates and do not auto-merge or delete.

**Family group APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /family-groups | A, M | 200 | List groups |
| POST | /family-groups | A, M | 201 | Create group |
| GET | /family-groups/:groupId | A, M | 200 | Group and count |
| PATCH | /family-groups/:groupId | A, M | 200 | Edit group |
| GET | /family-groups/:groupId/guests | A, M | 200 | List individuals |
| PATCH | /family-groups/:groupId/guests | A, M | 200 | Add/remove associations |
| DELETE | /family-groups/:groupId | A, M | 204 | Ungroup; preserve guests |

Create/edit group fields: name and notes. Group membership change body: addGuestIds and removeGuestIds arrays. Groups are not guest accounts; each member remains a separate guest record with distinct invitation.

**Event allocation APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /guests/:guestId/events | A, M | 200 | List guest allocations |
| POST | /attendance/bulk-allocate | A, M | 200 | Assign guests to events |
| POST | /attendance/bulk-remove | A, M | 200 | Remove guest/event associations |

```json
{
  "guestIds": [
    "6741a123456789abcdef0401",
    "6741a123456789abcdef0402"
  ],
  "eventIds": [
    "6741a123456789abcdef0123",
    "6741a123456789abcdef0124"
  ]
}
```

The Cartesian product creates up to four associations. Validate all guest/event ownership, cap batch sizes and atomically upsert unique pairs. Return counts created/alreadyAllocated or removed/notAllocated. Repeated allocation does not reset an existing RSVP. Removing allocation revokes guest access to that event but not unrelated gallery-viewing access.

| Guest | Haldi | Wedding | Reception |
|---|---|---|---|
| Suresh | Assigned | Assigned | Assigned |
| Lakshmi | Assigned | Assigned | Assigned |
| Ravi | - | Assigned | Assigned |
| Anil | - | - | Assigned |
| Event count | 2 | 3 | 4 |

Four unique guests, nine allocations. Every allocated event has its own current RSVP.

**Bulk import APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /guests/import/template | A, M | 200 | Download CSV template |
| POST | /guests/import/preview | A, M | 200 | Parse CSV/XLSX preview |
| POST | /guests/import/commit | A, M | 202 | Import approved rows |

Preview uses multipart file upload, parses only allowed fields, validates types and detects duplicates within input and existing wedding data. Do not evaluate spreadsheet formulas/macros. Bound compressed and decompressed data. Approved defaults: CSV/XLSX up to 2 MB, 1,000 rows per import. More guests can be imported via multiple batches; no total guest cap is implied.

**Figure 4. Guest import workflow**

```mermaid
flowchart TB
  F[CSV or XLSX] --> P[Parse and validate]
  P --> V[Valid rows]
  P --> D[Potential duplicates]
  P --> E[Invalid rows]
  V --> R[User review and confirm]
  D --> R
  E --> R
  R --> J[Queue import; revalidate]
  J --> X[Created, skipped, failed counts]
```

```json
{
  "success": true,
  "data": {
    "importBatchId": "import_001",
    "totalRows": 100,
    "validRows": 85,
    "duplicateRows": 10,
    "invalidRows": 5,
    "rows": []
  }
}
```

Rows in the real preview include a stable row key, normalized data, validation errors and candidate duplicate matches. Commit accepts importBatchId, selected rows with stable row keys, and explicit keep/skip decisions for duplicate candidates. Revalidate all inputs, membership, lifecycle and duplicates at execution. Same batch and row key cannot create multiple guest records. Use operationId to poll progress; report per-row errors and created/skipped/failed counts without silently merging. M16 covers CSV export.

### M08 - Digital invitations

Collections: guest_invites, guests, event_attendance, portal_sessions, jobs.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /guests/:guestId/invitation/preview | A, M | 200 | Standard invitation preview |
| GET | /invitations | A, M | 200 | Tracking and filters |
| POST | /invitations/generate | A, M | 200 | Generate/retrieve active invite |
| POST | /invitations/send | A, M | 202 | Queue personalized emails |
| POST | /invitations/:inviteId/share-link | A, M | 200 | Copy authorized link |
| POST | /invitations/:inviteId/resend | A, M | 202 | Resend existing invite |
| POST | /invitations/:inviteId/revoke | A, M | 200 | Revoke access |
| POST | /invitations/:inviteId/regenerate | A, M | 200 | Rotate credential |

Generate request: {"guestIds":["6741a123456789abcdef0401","6741a123456789abcdef0402"]}. Return per-guest invitation id, tracking status, safe results; authorized share-link returns the shareable URL. Existing active links stay stable; revoked links require explicit regeneration. Link format: https://makemymarriage.example/invitation/<secure-random-token>. Standard fixed design includes guest name, couple details and permitted ceremonies. No custom design builder. Store digest and encrypted reusable delivery material as designed; never log raw URLs. Regeneration rotates token/version and invalidates old portal sessions. Revocation clears reusable encrypted material.

**Send invitation request**

```json
{
  "targetType": "family_group",
  "targetId": "6741a123456789abcdef0400"
}
```

| Target type | Request field |
|---|---|
| selected_guests | guestIds |
| family_group | targetId (group id) |
| event_guests | targetId (event id) |

Generate eligible invitations as needed; one recipient-specific email/link/job per individual, including family groups where contacts may be shared. Queue retains operationId. Skip no-email guests for email distribution; sharing a valid link remains possible. Enforce current workspace access and recipient/event eligibility. Resend does not silently create a new guest or rotate active link.

| Tracking indicator | Meaning |
|---|---|
| Created | Individual invite generated |
| Queued | Email job accepted |
| Email accepted | SES accepted request; not proof of inbox delivery |
| Opened | Portal successfully accessed; not proof of intended person's reading |
| Failed | Known send/delivery failure |
| RSVP received | Current relevant attendance response exists |
| Revoked | Link no longer grants entry |

Indicators are not all mutually exclusive. Do not claim actual delivery without evidence from provider. No separate notification history.

**Guest access endpoints**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| POST | /guest/access | Valid invite token | 200 | Exchange token for cookie |
| GET | /guest/:grantId/context | G | 200 | Safe portal context |
| POST | /guest/:grantId/logout | G | 204 | End current portal session |
| GET | /guest/:grantId/invitation | G | 200 | Personal invitation |

POST access accepts token in body after the first-party entry page is opened; successful exchange returns grantId, safe clean path and cookie (and context includes CSRF token). Deny invalid/revoked/disabled/retention-expired links. No third-party content before token removal. All requests validate current grant, version, access, state and exact resource. Reopen valid link after 8-hour portal session expiry; original link lifetime is independent. Token forwarding confers the intended guest's access, an accepted V1 risk.

**Figure 5. Accountless session exchange**

```mermaid
flowchart LR
  L[Open original link] --> X[POST access: validate grant]
  X --> C[Scoped HttpOnly cookie]
  C --> P[Clean portal path]
  P --> R[Recheck grant on every request]
```

### M09 - RSVP management

Collections: event_attendance, events, guest_invites, portal_sessions.

Status: pending, accepted, declined. Allocation and current RSVP are one record per guest/event. Unallocated is not pending. No separate RSVP-history collection.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /rsvp/summary | A, M | 200 | Overall/event statistics |
| GET | /rsvp/events/:eventId | A, M | 200 | Event responses |
| GET | /rsvp/guests/:guestId | A, M | 200 | Guest responses |
| GET | /rsvp/family-groups/:groupId | A, M | 200 | Family responses |
| PUT | /rsvp/events/:eventId/guests/:guestId | A, M | 200 | Set response on behalf |
| GET | /guest/:grantId/events | G | 200 | Allocated events |
| GET | /guest/:grantId/events/:eventId | G | 200 | Permitted event details |
| GET | /guest/:grantId/rsvp | G | 200 | Own responses |
| PUT | /guest/:grantId/events/:eventId/rsvp | G | 200 | Submit/revise own response |

```json
{
  "response": "accepted",
  "version": 1
}
```

```json
{
  "success": true,
  "message": "RSVP updated successfully",
  "data": {
    "eventId": "6741a123456789abcdef0123",
    "response": "accepted",
    "responseSource": "guest",
    "respondedAt": "2027-05-01T09:30:00Z",
    "version": 2
  }
}
```

Validate portal session, current invitation and workspace, allocation, event eligibility, event-level deadline and current attendance version. Guest may accept/decline and change before deadline. Admin/manager may set accepted/declined/pending, including after deadline if workspace editable; record source=member and updater identity internally. Keep latest response only. Event filters and derived aggregates must respect current allocation and canceled status.

| Event | Guest response | Deadline |
|---|---|---|
| Haldi | Accepted | Open |
| Mehendi | Declined | Open |
| Wedding | Pending | Open |
| Reception | Accepted | Locked |

### M10 - Expense tracker

Collections: expenses, events, saved_vendors, media, exports.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /expenses | A, M | 200 | List/filter expenses |
| POST | /expenses | A, M | 201 | Create expense |
| GET | /expenses/:expenseId | A, M | 200 | Expense details |
| PATCH | /expenses/:expenseId | A, M | 200 | Edit expense |
| DELETE | /expenses/:expenseId | A, M | 204 | Delete expense |
| GET | /expenses/categories | A, M | 200 | Predefined/used custom labels |
| GET | /expenses/summary | A, M | 200 | Overall and filtered statistics |

```json
{
  "title": "Decoration Advance",
  "categoryLabel": "Decoration",
  "amount": "25000.00",
  "expenseDate": "2027-04-10",
  "description": "Advance paid for stage decoration",
  "eventId": "6741a123456789abcdef0123",
  "savedVendorId": "6741a123456789abcdef0501",
  "receiptMediaId": "6741a123456789abcdef0502"
}
```

Server derives categoryKey, creator and currency INR; optional event/vendor/receipt references must belong to the current wedding. Allow optional user-entered vendorLabel. Exact decimal string amounts stored as Decimal128; no floating point for ledger arithmetic. Default categories venue, catering, decoration, photography/videography, makeup, clothing, jewellery, entertainment, invitations, gifts and miscellaneous; custom categories allowed.

GET list and summary support categoryKey, dateFrom/dateTo, eventId, createdByUserId, savedVendorId and bounded title search. Summary returns exact total, category and event breakdowns, and bounded recent expenses. Example:

| Category | Amount (INR) |
|---|---:|
| Venue | 150,000.00 |
| Catering | 120,000.00 |
| Decoration | 80,000.00 |
| Photography | 60,000.00 |
| Other | 40,000.00 |
| Total | 450,000.00 |

No budget cap, separate family budgets, settlements or payments. Receipts use shared upload/download APIs; guests/photographers cannot access them. Expense removal detaches and queues receipt cleanup; saved-vendor deletion does not delete expenses. Export CSV uses M16.

### M11 - Vendor discovery

Collections: saved_vendors. External integration: Google Places API (New) and Google Maps.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /vendors/categories | A, M | 200 | Supported categories |
| POST | /vendors/locations/autocomplete | A, M | 200 | Location suggestions |
| POST | /vendors/search | A, M | 200 | Category/location search |
| GET | /vendors/places/:placeId | A, M | 200 | Current provider details |
| GET | /vendors/places/:placeId/photos | A, M | 200 | Permitted vendor photos |
| GET | /vendors/saved | A, M | 200 | List shortlist |
| POST | /vendors/saved | A, M | 201 | Save provider place |
| GET | /vendors/saved/:savedVendorId | A, M | 200 | Saved vendor/notes |
| PATCH | /vendors/saved/:savedVendorId | A, M | 200 | Edit notes/category |
| DELETE | /vendors/saved/:savedVendorId | A, M | 204 | Remove shortlist entry |

**Search request**

```json
{
  "category": "photographer",
  "location": {
    "city": "Bengaluru",
    "latitude": 12.9716,
    "longitude": 77.5946
  },
  "radiusMeters": 10000
}
```

Use entered city/preferred location or consented browser location. Validate bounded category, text, location and radius; accept the appropriate provider continuation token if applicable. Autocomplete accepts bounded location text and a provider session token if required by the selected flow. Translate into allowlisted Text/Nearby Search, Autocomplete, Place Details and photo operations with controlled field masks. Do not accept arbitrary upstream URLs or photo paths. Avoid logging or persistently storing precise search location.

```json
{
  "success": true,
  "data": [
    {
      "googlePlaceId": "EXAMPLE_PLACE_ID",
      "name": "Example Wedding Photography",
      "address": "Bengaluru, Karnataka",
      "rating": 4.5,
      "userRatingCount": 120,
      "phoneNumber": null,
      "website": null,
      "isSaved": false
    }
  ],
  "nextPageToken": null
}
```

Fictional values. Details may include available telephone, site, hours, coordinates, provider ratings, reviews, photos and required attributions. Missing fields remain null/omitted, not invented. Handle empty results and provider failures.

**Save vendor request**

```json
{
  "googlePlaceId": "EXAMPLE_PLACE_ID",
  "category": "photographer",
  "notes": "Contact to discuss wedding photography"
}
```

One shortlist entry per wedding/place ID; PATCH only app-owned notes/category. Store Place ID and permitted user metadata, not a permanent provider listing copy. Resolve current details as needed, following [Google Places policies](https://developers.google.com/maps/documentation/places/web-service/policies). Keep server credential secret; restrict the browser Maps key separately. Use required attribution, bounded provider calls and only appropriate fields. No bookings, payments, vendor accounts or organizer finalization workflow.

### M12 - Wedding website management

Collections: website_settings, weddings, events, media.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /website/templates | A, M | 200 | List predefined templates |
| GET | /website/settings | A, M | 200 | Read configuration |
| PATCH | /website/settings | A, M | 200 | Customize website |
| GET | /website/preview | A, M | 200 | Authenticated preview |
| POST | /website/publish | A, M | 200 | Validate and publish |
| POST | /website/unpublish | A, M | 200 | Unpublish |
| GET | /public/websites/:slug | P | 200 | Published general content |
| GET | /public/websites/:slug/media/:mediaId | P | 302 | Authorized public image redirect |

Template keys: traditional, royal, modern and floral. Visual artwork and final font palettes are UI/UX decisions. Customize via allowlisted theme, content, sections and designated public event IDs.

```json
{
  "slug": "ramesh-weds-priya",
  "templateKey": "traditional",
  "theme": {
    "primaryColor": "#800020",
    "secondaryColor": "#FFD700",
    "fontKey": "classic"
  },
  "content": {
    "welcomeMessage": "We invite you to celebrate our wedding",
    "coupleIntroduction": "Join us on our special day"
  },
  "sections": {
    "showCountdown": true,
    "showEvents": true,
    "showVenue": true,
    "showGallery": true,
    "showRsvp": true,
    "showLiveStream": true
  },
  "publicEventIds": ["6741a123456789abcdef0124"],
  "version": 1
}
```

Theme can include supported website/couple images by validated same-wedding media reference. Optional publicContactName, publicContactPhone and publicContactEmail must be explicitly designated. Reject raw HTML, unsupported font keys, malformed colors and cross-tenant references. Unique normalized slug; publish only after validation. Published URL: https://makemymarriage.example/wedding/ramesh-weds-priya. Published edits reflect saved state; return safe publication metadata and current version on publish/unpublish.

| Visitor | Accessible data |
|---|---|
| Public | Only explicitly published general wedding data and designated images |
| Invited guest | General and entitled private information |
| Admin/manager | Authorized configuration and authenticated preview |
| Photographer | Ordinary public content and scoped upload portal only |

Gallery, private RSVP and video references are not made public by a section flag. Public image redirect checks published state and exact eligible image (never private gallery or receipt). Unpublish does not revoke personal invitations. Archive auto-unpublishes; explicit republish is required after restore. Private and public pages read through authorized DTOs; no shared caching initially.

### M13 - Email notifications and reminders

Collections: reminder_rules, jobs, guest_invites, event_attendance. External integration: Amazon SES.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /reminders | A, M | 200 | List scheduled rules |
| POST | /reminders | A, M | 201 | Create rule |
| GET | /reminders/:reminderId | A, M | 200 | Rule details |
| PATCH | /reminders/:reminderId | A, M | 200 | Edit/enable/disable |
| DELETE | /reminders/:reminderId | A, M | 204 | Remove rule |
| POST | /reminders/send | A, M | 202 | Manual reminder/event update |
| GET | /settings/reminders | A, M | 200 | Automatic reminder setting |
| PATCH | /settings/reminders | A, M | 200 | Global enable/disable |

**Automatic schedule**

```json
{
  "eventId": "6741a123456789abcdef0123",
  "type": "rsvp_reminder",
  "targetType": "event_guests",
  "scheduledAt": "2027-05-10T04:30:00Z",
  "timezone": "Asia/Kolkata",
  "isEnabled": true
}
```

Example reminder is at 10 AM IST on 10 May 2027. Targets: event_guests, family_group (targetId), selected_guests (targetGuestIds). Limit and revalidate the targets. Return rule id, version, type, schedule and enabled state. PATCH uses editable fields and expected version; global preference body: {"automaticRemindersEnabled":false}. Edit, delete and disable invalidate outdated scheduled jobs.

**Manual reminder**

```json
{
  "eventId": "6741a123456789abcdef0123",
  "type": "rsvp_reminder",
  "targetType": "selected_guests",
  "targetGuestIds": [
    "6741a123456789abcdef0401",
    "6741a123456789abcdef0402"
  ]
}
```

```json
{
  "success": true,
  "message": "Reminder processing queued",
  "data": {
    "operationId": "6741a123456789abcdef0601",
    "status": "queued"
  }
}
```

| Reminder type | Eligibility |
|---|---|
| rsvp_reminder | Pending RSVP for the relevant eligible event |
| event_reminder | Eligible event allocations |
| event_update | Manual update to applicable invited guests |

Automatic rules support RSVP/event reminders. Global automatic switch does not block deliberately requested manual reminders. All copy is predefined, not user-authored. SES acceptance is not proof of delivery. Known failures retry only if appropriate; ambiguous acceptance is uncertain, not blindly retried. Worker checks rule version/enablement, wedding state, current allocation and invitation, RSVP, recipient address and event eligibility immediately before sending. Canceled events invalidate reminders. Each recipient receives their individual link. No notification history screen.

**Figure 6. Durable reminder execution**

```mermaid
flowchart TB
  A[Schedule or manual command] --> J[MongoDB job]
  J --> W[Worker claims due job]
  W --> V[Recheck state and recipient]
  V -->|Eligible| S[Amazon SES]
  V -->|Ineligible| C[Skip or cancel]
  S --> O[Accepted or known failure]
  S --> U[Uncertain; reconcile]
```

### M14 - Live streaming and recorded videos

Collections: event_videos, events. Integration: YouTube.

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /events/:eventId/videos | A, M | 200 | List event videos |
| POST | /events/:eventId/videos | A, M | 201 | Add reference |
| PATCH | /events/:eventId/videos/:videoId | A, M | 200 | Edit/disable reference |
| DELETE | /events/:eventId/videos/:videoId | A, M | 204 | Remove reference |
| GET | /guest/:grantId/events/:eventId/videos | G | 200 | Permitted enabled references |

```json
{
  "title": "Wedding Ceremony Live Stream",
  "url": "https://www.youtube.com/watch?v=VIDEO_ID",
  "type": "live",
  "isEnabled": true
}
```

VIDEO_ID is a placeholder; input must be a supported real YouTube URL. Parse supported URL forms into a canonical video ID, reject arbitrary embed HTML and URLs, and store validated provider reference.

```json
{
  "success": true,
  "data": {
    "id": "6741a123456789abcdef0701",
    "eventId": "6741a123456789abcdef0123",
    "provider": "youtube",
    "type": "live",
    "videoId": "VIDEO_ID",
    "isEnabled": true
  }
}
```

One enabled live reference per event, multiple recorded references. A second enabled live reference conflicts until existing video disabled/replaced. Guests require current event allocation. Player embeds only supported references, and handles unavailable/private/embed-disabled videos. Our authorization protects the reference inside the app, not independently accessible YouTube URLs. No video hosting, transcoding or self-hosted broadcast.

### M15 - Photo gallery and media management

Collections: albums, media, upload_reservations, photographer_grants, portal_sessions, jobs, exports. Integration: Amazon S3; worker uses Sharp.

**Album APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /albums | A, M | 200 | List albums |
| POST | /albums | A, M | 201 | Create album |
| GET | /albums/:albumId | A, M | 200 | Album detail |
| PATCH | /albums/:albumId | A, M | 200 | Update name/cover/permission |
| DELETE | /albums/:albumId | A, M | 202 | Hide and queue cleanup |
| GET | /albums/:albumId/photos | A, M | 200 | Paginated photos |
| DELETE | /media/:mediaId | A, M | 202 | Hide removable media; cleanup |

```json
{
  "name": "Haldi Memories",
  "description": "Photographs from the Haldi ceremony",
  "type": "event",
  "eventId": "6741a123456789abcdef0123",
  "guestUploadsEnabled": true
}
```

Album type=general or event; require same-wedding event for event album and same-album cover media. PATCH allows name, description, coverMediaId and guestUploadsEnabled. Album/photo deletion immediately removes them from browse/signing, then asynchronously cleans private storage, appropriate references and counters. Photo DTO includes id, safe uploader display name/type, creation time, verified MIME/size/dimensions, thumbnail status and authorized short-lived thumbnail information. Guests do not receive unrelated event details, private notes, contacts, object keys or internal uploader IDs. Validate attachment dependencies before deleting non-gallery media.

| Restriction | Approved value |
|---|---|
| Gallery capacity | 2,000 photos per wedding |
| Max photograph size | 10 MB (10,000,000 bytes) |
| Photo types | JPEG, PNG, WebP |
| Max receipt size | 10 MB each |
| Receipt types | JPEG, PNG, WebP and PDF |
| Manual approval | None after successful validation |
| Thumbnails | Background generation |

10 MB also recommended for event/couple/website/profile images with the supported image formats. Validate actual content, not just extension or declared MIME type.

**Member-media APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| POST | /media/uploads | A, M | 201 | Reserve/authorize upload |
| POST | /media/uploads/:uploadId/confirm | A, M | 202 | Confirm staged object |
| GET | /media/uploads/:uploadId | A, M | 200 | Upload status |
| DELETE | /media/uploads/:uploadId | A, M | 200 | Cancel incomplete upload |
| POST | /media/:mediaId/download | A, M | 200 | Authorize original download |

Purpose allowlist: gallery_photo, event_banner, couple_photo, website_image, expense_receipt. Upload purpose, actor, target/album and owner scope cannot be altered by client after reservation. Attach only validated appropriately purposed media to an event, wedding, website or expense. Profile media is account-owned.

**Profile-photo APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| POST | /auth/profile/uploads | U | 201 | Reserve own profile image |
| POST | /auth/profile/uploads/:uploadId/confirm | U | 202 | Confirm |
| GET | /auth/profile/uploads/:uploadId | U | 200 | Upload status |
| DELETE | /auth/profile/uploads/:uploadId | U | 200 | Cancel incomplete |
| POST | /auth/profile/photo/download | U | 200 | Own photo download |

Profile route enforces profile_photo purpose and account ownership. Once valid, PATCH /auth/profile attaches photo reference. Account media survives wedding deletion. Member lists may include authorized thumbnail data for approved collaborators without exposing raw object keys.

**Figure 7. Direct S3 upload and quota workflow**

```mermaid
flowchart TB
  B[Browser requests authorization] --> A[API validates and reserves capacity]
  A --> S[Browser uploads directly to private S3 staging]
  S --> C[Confirm reservation; queue validation]
  C --> W[Worker reads and validates exact bytes]
  W -->|Valid| P[Write immutable final original; create media]
  W -->|Invalid or revoked| E[Reject; release reservation; cleanup]
  P --> T[Background thumbnail generation]
```

**Step 1: Reserve upload**

```json
{
  "purpose": "gallery_photo",
  "albumId": "6741a123456789abcdef0801",
  "fileName": "haldi-photo.jpg",
  "mimeType": "image/jpeg",
  "sizeBytes": 3500000
}
```

Check actor, file purpose/type/size, album and tenant, current state, and quota. Gallery quota transaction reserves one slot. Prefer constrained presigned POST to a unique staging key with content length policy. Request may specify targetEntityId when appropriate. The complete response includes all required S3 form fields, not just sample fields.

```json
{
  "success": true,
  "data": {
    "uploadId": "6741a123456789abcdef0802",
    "upload": {
      "method": "POST",
      "url": "<presigned-s3-upload-url>",
      "fields": {
        "key": "<generated-staging-key>",
        "policy": "<signed-upload-policy>"
      }
    },
    "expiresInSeconds": 300,
    "status": "reserved"
  }
}
```

**Steps 2-4: Upload, confirm and poll**

Browser POSTs form and actual bytes directly to S3, then POSTs /media/uploads/:uploadId/confirm. API verifies reservation ownership and staged metadata and queues a unique validation job (202, uploadId and status=uploaded). No client-provided object key accepted at confirmation. Poll GET /media/uploads/:uploadId; states reserved, uploaded, validating, completed, rejected, expired, canceled. Worker verifies actual bytes, expected type, dimensions, size and decodability, and current entitlement and lifecycle; copies exact verified content to a server-owned final key. A previously signed upload authorization cannot overwrite validated final media. [Amazon S3 presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) can be reused during their lifetime, which is why staging and final keys differ.

```json
{
  "success": true,
  "data": {
    "status": "completed",
    "mediaId": "6741a123456789abcdef0803",
    "thumbnailStatus": "pending"
  }
}
```

Validated original is visible immediately; thumbnail pending/failed uses placeholder until ready. Strip unnecessary thumbnail metadata; originals can retain metadata (disclose to uploaders/viewers). PDF receipts served as authorized attachment; no arbitrary executable content. Use bounded validation and cleanup. Failure code indicates safe reason. Cancellation/rejection/expiry releases slot exactly once; keep reservation until cleanup complete. Album/grant/access-version changes invalidate inappropriate in-flight publications. Do not expose unvalidated staging bytes.

**Quota invariant**

Accepted photo count + reserved photo count must be at most 2,000.

| Quota state | Count |
|---|---:|
| Accepted | 1,995 |
| Reserved | 3 |
| Available | 2 |
| Capacity | 2,000 |

Three more simultaneous requests: at most two reserve successfully. Commit reservation and accepted count through transactions, revalidate lifecycle/grant, and do not count thumbnails as separate photos. Return 409 GALLERY_LIMIT_REACHED if no capacity.

**Guest gallery APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /guest/:grantId/albums | G | 200 | Browse all gallery albums |
| GET | /guest/:grantId/albums/:albumId/photos | G | 200 | Browse permitted photos |
| POST | /guest/:grantId/uploads | G | 201 | Authorize photo upload |
| POST | /guest/:grantId/uploads/:uploadId/confirm | G | 202 | Confirm |
| GET | /guest/:grantId/uploads/:uploadId | G | 200 | Own upload status |
| DELETE | /guest/:grantId/uploads/:uploadId | G | 200 | Cancel own incomplete |
| POST | /guest/:grantId/media/:mediaId/download | G | 200 | Authorized photo download |

Invited guests view/download all wedding gallery photographs. Uploads only to a general album with guestUploadsEnabled or a permitted event album with guestUploadsEnabled and current event allocation. Guests cannot delete published photographs or see receipts or unrelated private event data. Purpose is gallery_photo only. ZIP uses M16.

**Photographer grant management**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /photographer-grants | A, M | 200 | List grants |
| POST | /photographer-grants | A, M | 201 | Create upload-only grant |
| PATCH | /photographer-grants/:grantId | A, M | 200 | Edit name or allowed albums |
| POST | /photographer-grants/:grantId/share-link | A, M | 200 | Obtain secure link |
| POST | /photographer-grants/:grantId/revoke | A, M | 200 | Revoke grant |
| POST | /photographer-grants/:grantId/regenerate | A, M | 200 | Rotate credential |

```json
{
  "photographerName": "Wedding Photography Team",
  "allowedAlbumIds": [
    "6741a123456789abcdef0801",
    "6741a123456789abcdef0804"
  ]
}
```

Create grant with upload-only authorized album IDs; return safe DTO. Authorized link delivery: https://makemymarriage.example/photographer/<secure-random-token>. Revoke and regenerate update version, invalidate previous portal sessions and block further affected uploads; album edits likewise invalidate stale scope. No registered account needed.

**Photographer portal APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| POST | /photographer/access | Valid upload token | 200 | Exchange for portal session |
| GET | /photographer/:grantId/context | PH | 200 | Minimal portal context |
| GET | /photographer/:grantId/albums | PH | 200 | Eligible upload albums |
| POST | /photographer/:grantId/uploads | PH | 201 | Authorize gallery upload |
| POST | /photographer/:grantId/uploads/:uploadId/confirm | PH | 202 | Confirm |
| GET | /photographer/:grantId/uploads/:uploadId | PH | 200 | Own upload status |
| DELETE | /photographer/:grantId/uploads/:uploadId | PH | 200 | Cancel own incomplete |
| POST | /photographer/:grantId/logout | PH | 204 | End portal session |

Access accepts token, grants separate scoped cookie and returns grant ID/clean path. Photographer sees safe album labels and own upload progress only. No gallery browse/download, expenses or management information. Enforce grant and current album scope for every request including worker publication.

**Single and multiple downloads**

```json
{
  "success": true,
  "data": {
    "downloadUrl": "<temporary-s3-url>",
    "expiresInSeconds": 300,
    "fileName": "haldi-photo.jpg"
  }
}
```

Check media access at each signature request, use short-lived private S3 URL. Sign originals/appropriate thumbnails according to permitted use; receipt as attachment. No permanent URLs stored. Selected gallery photos enter gallery_zip export in M16 with limit 100 photos or 500 MB, whichever first.

### M16 - Settings and data management

Collections: weddings, users, website_settings, exports, jobs, memberships.

Reuse profile /auth/profile, password /auth/change-password, wedding /wedding, website /website/settings, reminders /settings/reminders, and /members and /member-invites. Do not duplicate APIs merely because a setting appears in multiple UI surfaces.

**Data export APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| POST | /exports | A, M | 202 | Request data/ZIP export |
| GET | /exports/:exportId | A, M | 200 | Own export status |
| POST | /exports/:exportId/download | A, M | 200 | Authorize download |
| POST | /guest/:grantId/exports | G | 202 | Request selected-photo ZIP |
| GET | /guest/:grantId/exports/:exportId | G | 200 | Own ZIP status |
| POST | /guest/:grantId/exports/:exportId/download | G | 200 | Authorize ZIP download |

| Type | Format | Authorized requester |
|---|---|---|
| guest_list | CSV | A, M |
| expense_report | CSV | A, M |
| wedding_information | JSON | A, M |
| gallery_zip | ZIP | A, M, G |

Export request example:

```json
{
  "type": "expense_report",
  "filters": {
    "dateFrom": "2027-04-01",
    "dateTo": "2027-05-31"
  }
}
```

```json
{
  "type": "gallery_zip",
  "selectedMediaIds": [
    "6741a123456789abcdef0803",
    "6741a123456789abcdef0805"
  ]
}
```

```json
{
  "success": true,
  "data": {
    "exportId": "6741a123456789abcdef0901",
    "status": "queued"
  }
}
```

Status queued, running, ready, failed, expired or canceled; ready includes safe fileName, sizeBytes and expiresAt. Download returns short-lived URL. Validate list-equivalent filters, selection limit and entitlement at enqueue, generation and download. Expire artifacts 24 hours after ready. Escape spreadsheet formulas in CSV. No password hashes, raw tokens, digests, signed URLs or storage keys in exports. Restrict to requesting member/guest. Archived workspaces allow members to read and request exports without changing business data; guest exports denied. Remove files before expiring cleanup metadata.

**Workspace lifecycle APIs**

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| POST | /wedding/lifecycle/complete | A | 200 | Mark completed |
| POST | /wedding/lifecycle/archive | A | 200 | Archive |
| POST | /wedding/lifecycle/unarchive | A | 200 | Restore previous editable state |
| POST | /wedding/lifecycle/delete | A | 202 | Schedule recoverable deletion |
| GET | /wedding/recovery | A | 200 | Recovery-only details |
| POST | /wedding/lifecycle/recover | A | 200 | Recover before deadline |
| GET | /wedding/external-access | A, M | 200 | Read external-access state |
| PATCH | /wedding/external-access | A | 200 | Explicit access toggle |

Lifecycle actions accept confirm=true and lifecycleVersion as applicable; deletion additionally requires password. Mark completed remains editable. Server enforces transitions and deadlines even when worker is delayed.

**Figure 8. Lifecycle and retention**

```mermaid
flowchart TB
  A[Active] --> C[Completed; editable]
  A --> R[Archived; read only]
  C --> R
  A --> D[Pending deletion; access revoked]
  C --> D
  R --> D
  R -->|Unarchive| U[Restore prior editable state; links disabled]
  D -->|Recover before deadline| B[Restore prior state; links disabled]
  R -->|One year expires| P[Purging]
  D -->|30 days or earlier applicable archive expiry| P
  P --> X[Permanently deleted]
```

| State | Member reads | Planning edits | Guest/photographer |
|---|---|---|---|
| Active | Yes | Yes | If enabled and entitled |
| Completed | Yes | Yes | If enabled and entitled |
| Archived | Yes, including exports | No | No |
| Pending deletion | Admin recovery only | No | No |
| Purging | No | No | No |
| Permanently deleted | No | No | No |

Archive: transactionally record pre-archive state and one-calendar-year deadline, disable external access and invalidate sessions, unpublish website, cancel obsolete jobs and schedule archive warnings/automatic purge. Unarchive before deadline restores prior editable state, cancels obsolete expiry jobs and preserves disabled external access until explicitly enabled. Re-archive starts a fresh one-year period. Warning email defaults 30 and 7 days before archive expiry.

**Archive request**

```json
{
  "lifecycleVersion": 2,
  "confirm": true
}
```

**Initiate deletion**

```json
{
  "password": "<current-admin-password>",
  "confirm": true,
  "lifecycleVersion": 3
}
```

```json
{
  "success": true,
  "message": "Workspace deletion scheduled",
  "data": {
    "state": "pending_deletion",
    "deleteAfter": "2027-07-20T10:00:00Z",
    "recoveryPeriodDays": 30
  }
}
```

This example assumes a request on 20 June 2027 and no earlier archive deadline. Either admin can initiate deletion after password confirmation; notify both if present, immediately revoke normal access, preserve previous state. Either admin can recover before applicable deadline. A repeated deletion request must not extend grace period. Earlier archive deadline takes precedence; archive expiry does not create a new recovery period.

**Recover and restore external access**

```json
{
  "confirm": true,
  "lifecycleVersion": 4
}
```

```json
{
  "guestEnabled": true,
  "photographerEnabled": false,
  "version": 5
}
```

Recovery restores previous state, including archived if applicable. Original archive deadline retained when recovering archived prior state. External access stays disabled until explicit admin re-enable in an editable state. Revoked links remain revoked. Recovered website needs explicit republish.

Permanent deletion is not exposed as a public API; durable worker transitions conditionally to purging, cancels inappropriate jobs, handles previously issued staging authorizations, removes all wedding-owned S3 bytes (including originals/thumbnails/bills/website/export/staging), removes tenant-scoped MongoDB records, then membership and wedding root after cleanup. Retain job progress until completion, retry incomplete stages; no normal access while purging. Registered accounts and account-owned photos survive. Logical 30-day recovery does not protect against physical database deletion or corruption.

## 7. Background job API design

Use a dedicated Node.js worker from the same repository, executing durable MongoDB jobs. No Redis, BullMQ, RabbitMQ or SQS. Keep HTTP responses predictable and move slow/heavy work to the worker.

| Operation | Processing |
|---|---|
| Login, registration, create/update planning records, RSVP | Synchronous |
| Dashboard, vendor search, import preview | Synchronous |
| Import commit | Asynchronous |
| Guest/member invitations, recovery mail and reminders | Asynchronous |
| Media validation and thumbnail | Asynchronous |
| CSV, JSON and ZIP generation | Asynchronous |
| Permanent workspace purge | Asynchronous |

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /operations/:operationId | Authorized requester | 200 | Specific user-initiated job status |

For queued member emails and imports, return operationId. Scope query to the current requester and authorized tenant/account, use safe job result DTO. Upload and export routes retain their separate status endpoints. No generic job list or public worker mutation API. Account recovery response must not expose a token/account-existence signal.

```json
{
  "success": true,
  "data": {
    "operationId": "6741a123456789abcdef0601",
    "type": "guest_invite",
    "status": "running",
    "progress": {
      "total": 100,
      "processed": 60,
      "successful": 55,
      "failed": 2,
      "skipped": 3
    }
  }
}
```

Progress is safe operation-specific data, not a raw job payload. For distribution, successful means provider accepted, not guaranteed delivery. Use queued/scheduled/running/retry_wait/succeeded/failed/uncertain/canceled job state; a partially successful bulk operation reports counts rather than hiding failures. Claim atomically with lease token; renew and complete only under matching lease. Reclaim expired leases on worker recovery. Use bounded retries/backoff for transient failures, versioned/cancelable jobs, recheck current authorization and state, do not blindly resend uncertain external effects. Cleanup internal records after deduplication and reconciliation obligations end.

**Figure 9. Job state flow**

```mermaid
flowchart LR
  Q[Queued / Scheduled] --> R[Running]
  R --> S[Succeeded]
  R --> W[Retry wait]
  W --> R
  R --> F[Failed / Uncertain]
  Q --> C[Canceled]
  R --> C
```

## 8. API request processing architecture

**Figure 10. Shared request pipeline**

```mermaid
flowchart TB
  R[Incoming request] --> S[Origin, body limits, rate checks]
  S --> A[Authenticate session or grant]
  A --> Z[Authorize role, tenant and lifecycle]
  Z --> V[Validate Zod schema and fields]
  V --> D[Domain service and resource checks]
  D --> M[Scoped repository / transaction]
  M --> T[Safe DTO and response]
```

| Layer | Responsibility |
|---|---|
| Route Handler | HTTP input and response, request-specific errors |
| Authentication helper | Registered or external session validation |
| Authorization helper | Role, lifecycle, tenant and resource entitlement |
| Zod schema | Runtime input/parameter validation |
| Domain service | Business rules, consistency and side-effect coordination |
| Repository | Scoped database queries and transactions |
| Model | Mongoose schema and indexes |
| Integration adapter | External service contracts |
| Worker | Durable asynchronous processing |
| DTO mapper | Allowlisted safe response fields |

Keep heavy business logic out of Route Handlers. Runtime validation also applies to server-side service calls and worker inputs. Resource ownership/authorization is checked again at critical mutation/side-effect boundaries, not only at initial middleware.

## 9. API folder structure

Same repository and modular monolith established in HLD. The following tree is representative rather than every route file.

```text
make-my-marriage/
  app/api/v1/
    auth/
      register/route.ts, login/route.ts, logout/route.ts
      session/route.ts, profile/route.ts
    wedding/
      route.ts, partner-invite/route.ts
      lifecycle/archive/route.ts
      lifecycle/recover/route.ts
    members/, member-invites/, dashboard/
    ceremony-templates/
    events/route.ts, events/[eventId]/route.ts
    tasks/, guests/, family-groups/, attendance/
    invitations/, rsvp/, expenses/, vendors/
    website/, reminders/, albums/, media/
    photographer-grants/, guest/, photographer/
    public/, settings/, exports/, operations/, health/
  src/
    modules/
      authentication/, wedding/, membership/
      events/, tasks/, guests/, invitations/, rsvp/
      expenses/, vendors/, website/, reminders/
      videos/, gallery/, exports/
    auth/
      authenticate.ts, authorize.ts
      portal-access.ts, csrf.ts
    lib/
      database/, errors/, validation/
      api-response.ts, pagination.ts, logger.ts
    integrations/
      s3/, ses/, google-places/
    jobs/
      job.model.ts, job.repository.ts, handlers/
  worker/index.ts
```

[Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) use route.ts under the App Router. All MongoDB and AWS-dependent handlers use the Node runtime. Use server-only imports for auth, models, secrets and providers. No separate Express app.

**Example module directory**

```text
src/modules/events/
  event.model.ts
  event.schema.ts
  event.types.ts
  event.repository.ts
  event.service.ts
  event.dto.ts
```

**Illustrative implementation**

```typescript
import { createEventSchema } from "@/modules/events/event.schema";
import { eventService } from "@/modules/events/event.service";
import { requireWeddingMember } from "@/auth/authorize";
import { verifyCsrf } from "@/auth/csrf";
import { handleApiError } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await verifyCsrf(request);

    const context = await requireWeddingMember(request, {
      roles: ["admin", "manager"],
      requireEditableWorkspace: true
    });

    const body = await request.json();
    const input = createEventSchema.parse(body);
    const event = await eventService.create(context, input);

    return Response.json(
      { success: true, data: event },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
```

Production handlers also apply bounded request parsing, correlation, response/cache headers and service-level conditional writes. The helper imports are planned interfaces, not implemented code.

## 10. API validation strategy

Three layers: Zod for incoming shape/type and allowlists; business service for authorization, valid transitions and ownership; Mongoose/MongoDB for persistence constraints, authoritative unique indexes, transactions and conditional writes. Do not pass raw filters or MongoDB operators from callers into queries.

| Field | V1 validation/default |
|---|---|
| User name | 2-100 characters |
| Wedding/event/guest name | 1-150 characters |
| Task title | 1-200 characters |
| Description/notes/welcome | Up to 2,000 characters |
| Email | Validate and normalize; registered email unique |
| Password | 12-128 characters proposed/approved API default |
| ID | Valid ObjectId string |
| Amount | Finite positive exact INR decimal, scale at most 2 |
| Date-only values | Valid YYYY-MM-DD |
| Timestamp | Valid ISO 8601 with offset or UTC Z |
| Timezone | Valid IANA zone; default Asia/Kolkata |
| Coordinates | Latitude -90 to 90; longitude -180 to 180 |
| Slug | Normalized lowercase letters/digits/hyphens; unique |
| Enum | Explicit supported values |
| Photo | JPEG/PNG/WebP; actual content; size and quota |
| Receipt | Supported image/PDF; actual size up to 10 MB |

Reject unexpected properties, especially weddingId, role, createdByUserId and counters. Null clears only explicitly nullable fields. Check scheduled event times, RSVP/reminder deadline and target eligibility server-side. Dates: weddingDate and expenseDate remain local date strings; event start/end, RSVP deadline and reminder schedule are UTC timestamps plus timezone. Display in correct zone. Use server time to enforce deadlines, not browser time.

## 11. Multi-tenant API security

Each wedding is a tenant in shared collections. Knowing a resource ID does not confer access. An authenticated user in Wedding A must never retrieve Wedding B's private information.

```typescript
// Incorrect: no authorized tenant constraint.
const event = await Event.findById(eventId);

// Correct: context is resolved on the server.
const event = await Event.findOne({
  _id: eventId,
  weddingId: context.weddingId
});
```

Apply scope to every query/update/delete, related-document lookup, aggregation, background job, export and media signature. Use generic 404 for cross-tenant/missing resources; no disclosure of other tenant existence. User-owned account records and global templates have distinct scopes.

Registered, guest and photographer cookies and policies are distinct. Every external request checks grantId matches cookie-scoped principal, grant status and version, workspace external version and current lifecycle/retention, plus exact resource. For simplicity, each browser has one currently selected guest grant and one photographer grant (separate cookie types); opening a new grant of the same type replaces its selected portal cookie, not all other devices. Guests and photographers are not subject to the registered single-device restriction.

## 12. API security standards

### 12.1 Cookies and CSRF

| Production cookie | Purpose |
|---|---|
| __Host-mmm-session | Registered account |
| __Host-mmm-guest | Guest portal |
| __Host-mmm-photographer | Upload-only portal |

All use HttpOnly, Secure, SameSite=Lax, Path=/, no Domain attribute. Apply correct server-enforced lifetime; never store credentials in localStorage. Use HTTPS and server-side expiry/revocation, as described in [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

Cookies are sent automatically by browsers, which is convenient for authentication but does not itself prove the user intended a particular state-changing request. Verify exact configured Origin, require session-bound X-CSRF-Token on protected POST/PATCH/PUT/DELETE. Return token through safe authenticated session/portal context. Login, registration and initial link exchange use same-origin checks and required first-party custom request header (proposed X-MMM-Request); no session-bound token exists before login. Reject invalid origins, cross-origin credentials or missing required protection. A server-side HMAC bound to the current session can construct CSRF token without another collection; exact implementation is LLD work. See [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

Site APIs are same-origin CORS; do not enable arbitrary origins. S3 CORS restricts application origins, methods and necessary fields. Maintain appropriate CSP/iframe source constraints and referrer policy; do not load third-party scripts on raw token-entry pages. Exchange tokens and replace URL with clean path. Use redacted Nginx access logs to avoid credential disclosure.

### 12.2 Rate limits

Initial configurable limits; tune after observing real workloads. Combine Nginx IP-based protection and bounded application-level per-principal counters. In-memory counters reset on process restart and are not shared across hosts. No distributed rate-store in V1. Return 429 with Retry-After when meaningful.

| Category | Initial recommendation |
|---|---|
| Login | 5 failed attempts/15 min/account; additional IP controls |
| Registration | 5/hour/IP |
| Password recovery | 3/hour/account; additional IP controls |
| Guest/photographer exchange | 30/min/IP |
| General authenticated API | 120/min/principal |
| Vendor search | 20/min/member |
| Email distribution | 5 commands/min/member, plus workspace recipient quota |
| Upload authorization | 20/min/principal |
| Export creation | 5/hour/principal |

Avoid permanent account lockout via attacker-controlled failed attempts. Use uniform sensitive recovery responses and configurable recipient-based provider cost/abuse quotas.

### 12.3 Data protection

Never expose secrets, password hashes, digests, provider keys, AWS/MongoDB credentials, worker leases, guest contacts/notes to external users, unrelated tenant data, internal stack traces or unvalidated staging media. Authorized share-link APIs deliberately return guest/photographer credentials only to entitled members; no shared cache or logging. Use encrypted reusable delivery material, separate encryption keys and safe token versioning as in database design. Validate actual bytes/files, allowed media scope and relationship IDs. CSV exports guard against formula injection.

## 13. Concurrency and idempotency

### 13.1 Optimistic concurrency

Versioned resources receive last-known version on PATCH/PUT and action/conditional delete where relevant. Atomic repository update requires current version and weddingId; increment version when successful. A stale edit yields 409 VERSION_CONFLICT and the latest safe version. User refetches/reconciles rather than loses another member's changes. Versioned records include events, tasks, guests, expenses, attendance, website settings, reminder rules, lifecycle and external access; other documents rely on conditional state checks and unique indexes.

| Action | Outcome |
|---|---|
| Admin and manager both read guest version 3 | Both have same prior value |
| Admin writes with expected version 3 | Succeeds; version 4 |
| Manager writes with expected version 3 | 409; fetch latest version |

```json
{
  "success": false,
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "This record has been updated. Please refresh and try again.",
    "details": {"currentVersion": 4}
  }
}
```

Critical cross-collection writes use the shared wedding mutation sequence and transactions defined in the database design, rechecking lifecycle/authorization at the commit boundary. Do not assume basic preflight authentication prevents concurrent archive/removal or revoked grant publication.

### 13.2 Idempotency

Supported asynchronous commands accept Idempotency-Key (for example 550e8400-e29b-41d4-a716-446655440000). Bind identity to operation type, requester, tenant and normalized payload. Reuse same key with same request returns the existing operation; different payload produces 409. Use durable job keys and safe request fingerprint, not an additional collection. Keep the command record for the deduplication interval; do not promise indefinite command replay after cleanup. Distinguish intentional resend with a new command key from network retry of original. Durable logical scheduling does not guarantee exactly-once SES delivery.

| Operation | Duplicate prevention |
|---|---|
| Bulk allocation | Unique guest/event pair; preserve response |
| RSVP | Unique attendance; conditional version |
| Vendor shortlist | Unique wedding/Place ID |
| Import | Batch and stable row key; command identity |
| Invitations/reminders | Unique operation and per-recipient jobs |
| Confirm upload | Reservation state and unique validate job |
| Export | Unique command and export/job transaction |
| Workspace deletion | Conditional state/deadline transition |

Do not automatically retry create-event, create-guest, create-task or create-expense after ambiguous failure. Refetch before manual retry. GET retries bounded; respect 429 and transient provider failures. Returning an old cached success must not re-authorize a now-forbidden resource or credential.

## 14. Application error codes

| Error code | HTTP status | Meaning |
|---|---:|---|
| VALIDATION_ERROR | 422 | Invalid fields |
| INVALID_CREDENTIALS | 401 | Login failed |
| SESSION_EXPIRED | 401 | Session invalid/expired |
| EMAIL_ALREADY_REGISTERED | 409 | Registered email duplicate |
| FORBIDDEN | 403 | Permission denied |
| RESOURCE_NOT_FOUND | 404 | Missing/inaccessible |
| WORKSPACE_ALREADY_EXISTS | 409 | Existing membership |
| ADMIN_LIMIT_REACHED | 409 | No admin slot |
| MEMBER_APPROVAL_REQUIRED | 403 | Pending family request |
| INVITATION_INVALID | 401 | Invalid/revoked credential |
| EXTERNAL_ACCESS_DISABLED | 403 | Disabled external access |
| RSVP_DEADLINE_PASSED | 409 | Guest response locked |
| VERSION_CONFLICT | 409 | Stale expected version |
| GALLERY_LIMIT_REACHED | 409 | Photo capacity exhausted |
| UPLOAD_TOO_LARGE | 413 | Size limit exceeded |
| UNSUPPORTED_FILE_TYPE | 415 | Unsupported MIME/type |
| INVALID_IMAGE_CONTENT | 422 | Invalid image bytes |
| WEBSITE_SLUG_UNAVAILABLE | 409 | Slug already used |
| WORKSPACE_READ_ONLY | 403 | Archived workspace |
| WORKSPACE_ACCESS_REVOKED | 403 | Normal access revoked |
| EXPORT_NOT_READY | 409 | Export incomplete |
| EXPORT_EXPIRED | 410 | Authorized artifact expired |
| RATE_LIMIT_EXCEEDED | 429 | Too many requests |
| EXTERNAL_SERVICE_ERROR | 502 | Provider failure |
| DATABASE_UNAVAILABLE | 503 | Temporary DB failure |
| INTERNAL_SERVER_ERROR | 500 | Unexpected failure |

Map validation, duplicate index, authorization and dependency errors consistently, without leaking raw database/provider error content. Invalid public credential responses are generic. Asynchronous failure codes appear in job/upload/export state responses, not retroactively changing the original 202.

## 15. Frontend API integration

Use centralized same-origin API client and TanStack Query. Include credentials (same-origin), CSRF and operation headers, parse envelopes and special response types, handle 401/403 correctly, cancel superseded requests, retry safe reads only. Avoid globally persisting private API responses. Clear caches on logout, account or grant switch and lost access. Pending deletion retains recovery-only context rather than routing to a falsely editable dashboard.

| Data | Illustrative query key (also scope by identity) |
|---|---|
| Wedding | ["wedding"] |
| Dashboard | ["dashboard", "summary"] |
| Event lists | ["events", filters] |
| Event detail | ["events", eventId] |
| Guests | ["guests", filters] |
| Tasks | ["tasks", filters] |
| Expenses | ["expenses", filters] |
| Gallery | ["albums", albumId, "photos"] |

Include account/wedding/grant context in private keys. Use request/refetch rather than manually synchronizing duplicated global server data. For example, POST /expenses succeeds, invalidate expense list/summary and dashboard.

| Mutation | Invalidate affected queries |
|---|---|
| Expense add/edit/remove | Expenses, expense summary, dashboard |
| Event add/edit/remove | Events, calendar, dashboard and affected allocations |
| RSVP update | Guest/event response, RSVP summary, dashboard |
| Guest add/edit/remove | Guest list, family, allocation and dashboard |
| Task completion | Tasks, dashboard |
| Valid upload completed | Album photos, quota |
| Website publish/unpublish | Settings and preview |
| Member removal | Members, assigned tasks, affected summaries |

Poll active operation/upload/export status initially every 3 seconds, back off as needed, stop terminal states. No WebSockets or SSE. For Server Components use direct secured server services where suitable instead of calling internal HTTP routes redundantly. See [Next.js backend-for-frontend guidance](https://nextjs.org/docs/app/guides/backend-for-frontend). Apply identical service-level authorization and non-shared caching to these reads.

## 16. System and operational APIs

| Method | Endpoint | Access | Success | Purpose |
|---|---|---|---|---|
| GET | /health/live | Infra/basic | 200 | Web process running |
| GET | /health/ready | Restricted infra | 200/503 | Essential dependency readiness |

Return minimal {"status":"ok"} or a generic unavailable state. Restrict detailed readiness checks; do not expose environment/database internals. Worker health and processing status use basic internal logs/health checks, not a management feature.

Example application log:

```json
{
  "level": "info",
  "requestId": "req_8c1b230",
  "method": "POST",
  "route": "/api/v1/events",
  "statusCode": 201,
  "durationMs": 145
}
```

Use sanitized request IDs and normalized route patterns, not raw token-bearing URLs. Exclude passwords, cookies, contact details, full bodies, provider secrets and signed URLs. Nginx logs must redact token-bearing paths. Basic app/worker logs with rotation; no Datadog, Sentry, Grafana or other external observability product in V1.

## 17. API performance strategy

| Area | Approach |
|---|---|
| Database | Indexed tenant-scoped filters and stable pagination |
| DTOs | Return only permitted necessary fields |
| Dashboard | Aggregation from source records |
| Upload | Direct private S3 staging |
| Gallery | Lazy thumbnails and bounded responses |
| Email/import/export | Background jobs |
| Provider | Controlled fields/rate limits |
| Auth | Indexed digest lookup |
| Frontend | Query refetch/cache invalidation |
| HTTP caching | Private no-store; no shared public cache initially |

Set Cache-Control: private, no-store for private responses and signed URLs; avoid shared caching of public website content initially to honor unpublish. Previously signed S3 download URLs can remain valid until expiration, and previously downloaded files cannot be recalled. Deny future signing immediately when access revoked. No Redis/distributed cache, horizontal load balancing or measured capacity promise. HLD learning workload targets and future measurement remain unchanged.

## 18. API documentation and development tools

| Tool | Purpose |
|---|---|
| OpenAPI 3.1 | Machine-readable contract |
| Swagger UI | Local/authorized interactive API documentation |
| Postman | Manual verification |
| Zod | Runtime validation |
| TypeScript | Request/response types |

Illustrative OpenAPI fragment (not a complete executable specification):

```yaml
openapi: 3.1.0
info:
  title: Make My Marriage API
  version: 1.0.0
servers:
  - url: /api/v1
paths:
  /events:
    get:
      summary: Retrieve wedding events
      tags:
        - Events
      security:
        - sessionCookie: []
      responses:
        "200":
          description: Events retrieved successfully
        "401":
          description: Authentication required
components:
  securitySchemes:
    sessionCookie:
      type: apiKey
      in: cookie
      name: __Host-mmm-session
```

Eventual OpenAPI should include all endpoint path/query/body/response schemas, auth per route, CSRF/idempotency headers, errors and filtering/pagination. Protect development tooling in production. This document defines the API design baseline and representative bodies; formal OpenAPI schemas and implementation are future work.

## 19. API verification strategy

Automated testing is deferred per approved architecture decision. Manual verification with Postman/Swagger UI and real staging application is recommended, using synthetic weddings. These are not tests already executed.

| Scenario | Expected outcome |
|---|---|
| Login on second device | Previous session invalidated |
| Manager archives workspace | 403 |
| Member guesses another wedding event ID | 404 |
| Unapproved invitee accesses dashboard | Denied |
| Guest submits RSVP for unassigned event | Denied |
| Guest RSVP after deadline | 409 |
| Photographer browses/downloads gallery | Denied |
| Invalid image or oversized file | Rejected/cleaned |
| Concurrent excess gallery reservations | Extra rejected |
| Archived guest opens link | Denied |
| Admin unarchives workspace | External access remains disabled |
| Admin recovers pending deletion | Restore appropriate previous state |
| Retry same command | No duplicate logical scheduling |
| Provider ambiguous email result | Uncertain; no blind duplicate send |

Also verify CSRF negatives, removed memberships, expired sessions, cross-tenant related IDs, signed URL expiry, import duplicate/invalid rows, archive recovery deadlines, cleanup retries and public/private website distinctions. Build/type/lint and manual approval before release. No performance, disaster recovery or security audit results claimed.

## 20. API development sequence

| Increment | Deliverable |
|---|---|
| 1. Foundation | Account registration/login, authorization, workspace, membership and lifecycle guards |
| 2. Planning | Events, templates, calendar, tasks, expenses, dashboard |
| 3. Guest flow | Guest/family management, import, allocation, invitations, sessions and RSVP |
| 4. Integrations | Worker email/reminders, Places, website and YouTube |
| 5. Media/export | Profile photos, receipts, albums, photographer portal, uploads and ZIP/data reports |
| 6. Completion | Archive/delete/recover/retention cleanup and manual release checks |

Implement authentication, tenant isolation and lifecycle controls from the foundation. The lifecycle workflow, cleanup and UI can finish later. This is implementation sequencing, not a change in approved scope.

## 21. Final architecture decisions

| Component | Approved direction |
|---|---|
| API | REST under /api/v1 |
| Framework | Next.js Route Handlers |
| Runtime and architecture | Node.js modular monolith |
| Authentication | DB-backed opaque sessions; latest login wins |
| Authorization | Role, tenant, lifecycle and resource-based |
| Validation | Zod, Mongoose, service rules and DB constraints |
| Tenancy | Server-resolved current membership/grant |
| Pagination | Page-based |
| Concurrency | Optimistic versions and transactions |
| Duplicate prevention | Unique indexes and supported command keys |
| Background | MongoDB durable jobs and Node.js worker |
| Upload/download | Private S3, staging and short-lived signed grants |
| Email | Amazon SES |
| Vendor discovery | Google Places API (New) |
| Client state | TanStack Query; refetch/polling |
| Logging | Basic app and Nginx logs |
| Contract docs | OpenAPI/Swagger UI during development |
| Automated tests | Deferred |
| Database backups | None initially |

## 22. Approved API implementation defaults and clarifications

The user approved the text proposal, including the following API choices. Limits are configurable starting points, not measured capacity. They do not change the approved 25-collection scope.

| No. | Decision |
|---:|---|
| 1 | REST /api/v1 versioning |
| 2 | Derive weddingId from authorized context |
| 3 | Default 50/max 100 items per page |
| 4 | Common success/error envelopes |
| 5 | Resource versions for concurrent editing |
| 6 | Idempotency keys for supported async commands |
| 7 | Async import, email, media validation, exports |
| 8 | Import 1,000 rows and 2 MB per file |
| 9 | Five-minute media authorization |
| 10 | Exports expire after 24 hours ready |
| 11 | ZIP selection: 100 photos or 500 MB |
| 12 | Same-origin cookie and CSRF protection |
| 13 | Configurable rate limits; no Redis |
| 14 | OpenAPI and Swagger UI |
| 15 | Defer email change until secure flow |
| 16 | Manual verification in V1; no automated tests |

Additional consistent contract details: explicit expected-version checks for destructive writes, safe operation progress DTOs and bounded command deduplication, current grant and external access version on media/exports, account-only profile media, and no third-party content on token routes. Exact schemas, conditional deletion parameters, operation receipt format and CSRF implementation remain for LLD. The document uses textual diagrams and tables in place of decorative chat widgets and illustrative template artwork. No additional business modules, collections or provider dependencies introduced.

Known design trade-offs: single host and cluster, no backups or automated tests, no registered email verification, link forwarding risk, limited presigned URL revocation, external provider uncertainty and no proof of measured performance. Professional organizer finalization and vendor bookings are excluded in the approved vendor-discovery-only V1. Use synthetic sample data for initial learning and demonstration.

## 23. Project progress and references

| Phase | Status |
|---|---|
| Product ideation | Completed |
| Product Requirements Document | Approved |
| High-Level Design | Approved |
| Database Design | Approved |
| API Design | Approved |
| Low-Level Design | Next |
| UI/UX Design | Pending |
| Development Planning | Pending |
| Implementation | Pending |
| AWS Deployment | Pending |

Next: Low-Level Design, defining service interfaces, dependencies, internal algorithms, transaction boundaries, media and lifecycle workflows. Then formal API schema generation and implementation. No API has been built or tested as a result of this document.

**Project references**

- Make My Marriage PRD v1.0.
- Make My Marriage HLD v1.0.
- Make My Marriage Database Design v1.0.
- Approved API design discussion and implementation defaults.

Official technical documentation is linked in the relevant sections. Confirm current provider/platform behavior during implementation; API examples are illustrative, not working service endpoints or credentials.
