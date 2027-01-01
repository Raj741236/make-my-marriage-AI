# Make My Marriage
Database Design Documentation

| Document control | Details |
|---|---|
| Version | 1.0 |
| Date | 22 December 2026 |
| Product owner | Rajashekar A S |
| Status | Approved design baseline for V1; implementation details flagged for LLD |
| Product | Responsive Indian wedding planning portfolio application |
| Database | MongoDB Atlas with Mongoose and TypeScript |
| Architecture | Full-stack Next.js modular monolith with Node.js worker |
| Baseline | Approved PRD v1.0, HLD v1.0 and database design review |

## Executive summary

This design translates all 16 functional modules into 25 logical MongoDB collections. It uses shared tenant-scoped collections, separate databases for local development, on-demand staging and production, and references for independently growing records. MongoDB holds structured records and media metadata; Amazon S3 holds original files, thumbnails, receipts and generated exports.

The central invariants are one active wedding membership and one registered session per user, at most two administrators per wedding, exactly one current attendance record per guest/event, private accountless guest and photographer access, and a transactionally enforced 2,000-photo quota. Durable jobs coordinate email, media processing, exports and lifecycle cleanup. The additional portal_sessions collection allows temporary access without repeatedly exposing original invitation links.

User confirmation approves the proposed database approach. Exact Mongoose models, API payloads, query plans, migration scripts, infrastructure sizes and load behavior are not implemented or verified by this document. Proposed defaults and unresolved implementation choices are identified explicitly. V1 excludes automated test suites, database backups, multiple simultaneous registered sessions, advanced monitoring, payments, vendor booking and AI.

### Contents

1. Objectives and approved constraints
2. Database environment architecture
3. Multi-tenant database architecture
4. Modeling standards
5. Collection inventory
6. Entity relationships
7. Detailed collection design (25 schemas)
8. Collection-to-module mapping
9. Indexing and TTL strategy
10. Transactions and concurrency
11. Principal data workflows
12. Dashboard aggregation
13. Deletion and retention
14. Data security
15. Validation standards
16. Schema maintenance
17. Final decisions, assumptions and remaining work
18. Project progress and source references

## 1. Objectives and approved constraints

- Support all 16 PRD modules using one coherent application database design.
- Maintain logical isolation across independent wedding workspaces and environment isolation.
- Enforce membership, role, session, guest-link and gallery constraints without relying on frontend checks.
- Keep guest family groups separate from individual identities and maintain event-specific allocations and RSVP.
- Support asynchronous processing and safe deletion of MongoDB records and S3 files.
- Favor clear ownership, reference integrity, maintainable indexes and atomic updates over premature optimization.
- Use a modular design suitable for the learning workload. No production capacity, recovery or availability guarantees are established.

| Approved business rule | Value |
|---|---|
| Wedding membership | At most one active wedding per registered user |
| Admins per wedding | One creator; at most two, neither removes the other |
| Managers | Approved family accounts; operational access, no membership or lifecycle authority |
| User sessions | Latest login wins; 7-day inactivity; 30-day absolute lifetime |
| Registration | No email verification for registration/login |
| Guest access | Unique link per individual, accountless; valid until revoked or retention ends |
| Photographer access | Dedicated upload-only link until revoked; no account |
| RSVP | Per-event deadline; guest locks after deadline; members may update |
| Photo gallery | All invited guests can view all wedding photos; authorized upload; immediate visibility after safety validation |
| Media limits | 2,000 gallery photos per wedding; JPEG/PNG/WebP up to 10 MB; image/PDF receipts up to 10 MB |
| Lifecycle | Completed editable; archived read-only, all external links disabled |
| Archival retention | One year; warning emails and automatic permanent deletion |
| Deletion | Either admin password-confirmed; immediate access revocation; notify both; recover within 30 days |
| Unarchive | Restore previous state; explicitly re-enable eligible links |
| Expenses | Shared INR ledger; no budget cap |

## 2. Database environment architecture

Use one Atlas cluster initially, with a separate database and restricted credentials for each environment. Each database has the same collection schemas and relevant indexes. Application and worker use separate configuration per environment; keep S3 storage, Google credentials and email destinations isolated as well.

| Environment | Database | Use |
|---|---|---|
| Development | mmm_dev | Local development and fictional data |
| Staging | mmm_stage | On-demand feature and release verification |
| Production | mmm_prod | Continuously running application |

**Figure 1. Logical database topology**

```mermaid
flowchart TB
  A["MongoDB Atlas cluster"] --> D["mmm_dev: development"]
  A --> S["mmm_stage: staging"]
  A --> P["mmm_prod: production"]
  D --> T["Shared collections, tenant-scoped records"]
  S --> T2["Shared collections, tenant-scoped records"]
  P --> T3["Shared collections, tenant-scoped records"]
```

Each environment has separate restricted DB credentials, encrypted transport and scoped network access. A shared cluster reduces setup overhead but is a shared infrastructure failure domain. Use synthetic personal data while backups and automated tests are excluded.

## 3. Multi-tenant database architecture

Each wedding is a tenant. Wedding-owned entities carry weddingId. The backend resolves the wedding from a verified membership or scoped external grant, not a client-provided weddingId. Every read, update, deletion, aggregation, association and job must use that authorized context. Account-level records and global ceremony templates use their own scope.

Example: two records in the same events collection belong to different weddings.

```javascript
[
  { _id: ObjectId("..."), weddingId: weddingA, name: "Haldi" },
  { _id: ObjectId("..."), weddingId: weddingB, name: "Reception" }
]
```

A repository must check both resource and wedding identity:

```typescript
const event = await Event.findOne({
  _id: eventId,
  weddingId: authorizedWeddingId
});
```

MongoDB references are not foreign-key enforcement; check target existence and ownership server-side. A website slug or guessed ObjectId is not authority. User accounts are independent of weddings so workspace purge will not delete the account or its profile media.

## 4. Modeling standards

| Type | Usage |
|---|---|
| ObjectId | Document identifiers and references |
| String | Names, normalized text, enums, date-only values |
| Number | Safe integer counts, versions, sizes and priorities |
| Boolean | Feature enablement |
| Date | UTC instants and deadlines |
| Decimal128 | Exact INR money |
| Embedded object or bounded array | Venue, settings, small template definitions |
| Null / omitted | Optional fields, subject to conditional validation |

Collections use plural snake_case; fields use camelCase; model names use PascalCase; enum values use lower snake_case. Each schema declares _id, timestamps where used, and applicable weddingId. Use createdByUserId and updatedByUserId where useful. A version field supports conditional writes; explicit version increments are required for query-based updates.

Store instants as UTC dates. Default timezone is Asia/Kolkata. WeddingDate and expenseDate are validated YYYY-MM-DD local date strings, avoiding date shifting. Store event times and RSVP/reminder deadlines as Date plus timezone. Normalize email consistently and phone numbers where practical; do not infer unique guest identity from a shared contact address.

Embed bounded closely related settings such as event venue, wedding location, lifecycle configuration, theme and template ceremonies; reference independent guests, events, tasks, expenses, photos and jobs. See [MongoDB embedded data modeling](https://www.mongodb.com/docs/manual/data-modeling/embedding/). Do not embed unbounded child lists in the wedding document. Store only media metadata and S3 keys in MongoDB, not binary files or reusable signed URLs.

## 5. Collection inventory

| No. | Collection | Responsibility |
|---|---|---|
| 1 | users | Registered accounts |
| 2 | sessions | Registered login sessions |
| 3 | recovery_tokens | Password recovery |
| 4 | weddings | Central tenant and lifecycle |
| 5 | memberships | Active admin/manager membership |
| 6 | member_invites | Partner/family invitation and approval |
| 7 | ceremony_templates | Global regional ceremony templates |
| 8 | events | Wedding ceremonies |
| 9 | tasks | Task planner |
| 10 | guests | Individual guests |
| 11 | family_groups | Family groupings |
| 12 | event_attendance | Event allocation and current RSVP |
| 13 | guest_invites | Unique personal invitation and tracking |
| 14 | photographer_grants | Upload-only access |
| 15 | portal_sessions | Short-lived guest/photographer sessions |
| 16 | expenses | Common INR expense ledger |
| 17 | saved_vendors | Google Place ID shortlist |
| 18 | website_settings | Template and publishing controls |
| 19 | event_videos | YouTube video references |
| 20 | reminder_rules | Automatic reminder settings |
| 21 | jobs | Durable asynchronous work |
| 22 | albums | Photo albums |
| 23 | media | Validated media metadata |
| 24 | upload_reservations | Staging, validation and quota |
| 25 | exports | Generated data exports and ZIPs |

## 6. Entity relationships

**Figure 2. Core logical relationships (not SQL foreign keys)**

```mermaid
flowchart TB
  U["Users"] -->|0 or 1| S["Sessions"]
  U -->|0 or 1| M["Memberships"]
  M --> W["Wedding"]
  W --> E["Events"]
  W --> G["Guests"]
  W --> F["Family groups"]
  F --> G
  E --> A["Event attendance"]
  G --> A
  G --> I["Guest invites"]
  I --> P["Portal sessions"]
  W --> AL["Albums"]
  AL --> PH["Media"]
  W --> X["Other wedding-owned entities"]
```

| Relationship | Cardinality or constraint |
|---|---|
| User to registered session | Zero or one |
| User to active membership | Zero or one |
| Wedding to admins | One or two |
| Wedding to managers, events, tasks, guests, expenses | One to many |
| Family group to guests | One to many; guest group membership optional |
| Event to guest | Many to many through event_attendance |
| Guest to current invitation | Zero or one |
| Wedding to website settings | One to one |
| Event to videos | One to many; one enabled live reference proposed |
| Event to albums | One to many; general albums not event-bound |
| Album to photographs | One to many |
| Grant to temporary portal sessions | One to many |
| Reminder rule to jobs | One to many |

All wedding-owned entities must be scoped by weddingId; profile photos can have account ownership. Not all references imply automatic cascading deletion; see Section 13.

## 7. Detailed collection design

Tables identify field type, requirement (Yes, Optional or Conditional), and intended use. _id is an ObjectId in every collection. Default createdAt and updatedAt timestamps are supplied by Mongoose where indicated. Indexes are proposed executable constraints/query patterns rather than already created indexes. All examples are fictional and illustrative; secrets are never represented by real tokens.

### 7.1 users

Collection: `users`. Store registered user accounts; the account itself is not a wedding tenant.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `name` | String | Yes | Full name |
| `email` | String | Yes | Registered email address |
| `normalizedEmail` | String | Yes | Normalized lookup and uniqueness value |
| `passwordHash` | String | Yes | Argon2id password hash (recommended) |
| `phoneNumber` | String | Optional | Contact number |
| `profilePhotoMediaId` | ObjectId | Optional | Account-owned profile photo |
| `passwordChangedAt` | Date | Optional | Last password change |
| `credentialVersion` | Number | Yes | Starts at zero and increments on password reset. Treat missing legacy values as zero. |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| normalizedEmail | Unique; prevent duplicate registered email |

**Business rules and implementation notes**

No registration/login email verification. Hash passwords; never expose hashes. Store roles in memberships, not users. Verify profilePhotoMediaId is user-owned. Accounts and account-owned profile media survive workspace deletion. Email change security is a future LLD decision; it must not bypass safe account recovery.

### 7.2 sessions

Collection: `sessions`. Maintain exactly one current registered-user session record.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `userId` | ObjectId | Yes | Registered account |
| `tokenDigest` | String | Yes | Digest of random opaque session token |
| `credentialVersion` | Number | Yes | Version verified at login. Session access requires a match with the user record. |
| `lastActivityAt` | Date | Yes | Most recent authenticated activity |
| `absoluteExpiresAt` | Date | Yes | Login time plus 30 days |
| `expiresAt` | Date | Yes | Earlier inactivity or absolute deadline |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| userId | Unique; latest login wins |
| tokenDigest | Unique; credential lookup |
| expiresAt | TTL, expireAfterSeconds 0 |

**Business rules and implementation notes**

On login atomically replace the complete previous session, including createdAt and token digest (do not preserve old login timestamp). Set secure HTTP-only cookie; digest only in DB. expiresAt = min(lastActivityAt + 7 days, absoluteExpiresAt). Recheck both deadlines on each protected request; activity refresh must match the current token digest and must not extend the absolute deadline. A stale browser cannot update or delete a replacement session. Logout removes the matching record. TTL removes expired documents asynchronously, not at an exact instant: [MongoDB TTL indexes](https://www.mongodb.com/docs/manual/core/index-ttl/).

**Figure 3. Latest-login-wins session policy**

```mermaid
flowchart LR
 A["Laptop login: A"] --> S["Unique userId session"]
 B["Mobile login: B"] --> S
 S --> V["Digest B valid"]
 S --> I["Digest A rejected"]
```

### 7.3 recovery_tokens

Collection: `recovery_tokens`. Single-use password recovery credential.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `userId` | ObjectId | Yes | Account requesting recovery |
| `tokenDigest` | String | Yes | Secure token lookup digest |
| `encryptedToken` | String | Conditional | Short-lived protected delivery material, only until needed |
| `expiresAt` | Date | Yes | Recovery deadline |
| `consumedAt` | Date | Optional | Successful consumption timestamp |
| `revokedAt` | Date | Optional | Revocation timestamp |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| tokenDigest | Unique |
| userId | Unique in the current implementation. Resending replaces the previous record. |
| expiresAt | TTL, expireAfterSeconds 0 |

**Business rules and implementation notes**

The development implementation stores only the digest, replaces it on resend and rejects reused, revoked or expired links after checking a 15-minute deadline. Password update, credential version increment, token consumption and session invalidation share one transaction. The public request response is generic. The optional encrypted token field is reserved for future queued delivery. If required, reference the token ID in the job and restrict access to the authorized worker until delivery.

### 7.4 weddings

Collection: `weddings`. Central tenant root; retain small settings and lifecycle controls, not unbounded child arrays.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `title` | String | Yes | Wedding title |
| `brideName` | String | Yes | Bride name |
| `groomName` | String | Yes | Groom name |
| `weddingDate` | String | Yes | Validated local YYYY-MM-DD |
| `timezone` | String | Yes | Default Asia/Kolkata |
| `traditionCode` | String | Optional | Selected cultural tradition |
| `location` | Object | Optional | Location and optional map coordinates |
| `couplePhotoMediaId` | ObjectId | Optional | Wedding-owned couple photo |
| `createdByUserId` | ObjectId | Yes | Original administrator |
| `lifecycle` | Object | Yes | State, deadlines and versions |
| `externalAccess` | Object | Yes | Guest/photographer enablement and version |
| `galleryQuota` | Object | Yes | Accepted and reserved photo counts |
| `automaticRemindersEnabled` | Boolean | Yes | Default true; global automatic reminder switch |
| `mutationSeq` | Number | Yes | Wedding write coordination counter |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| lifecycle.state + lifecycle.archiveExpiresAt | Find archived expiry |
| lifecycle.state + lifecycle.deleteAfter | Find deletion eligibility |

**Business rules and implementation notes**

New workspace starts active. lifecycle.state enum: active, completed, archived, pending_deletion, purging. Completed remains editable; archived is read-only. Lifecycle changes admin-only; archive expiry enforced by worker and request-time deadline checks. The shared mutationSeq field coordinates critical concurrent writes (Section 10). No embedded guest/event/photo arrays.

**Embedded structures**

| Structure | Fields and meanings |
|---|---|
| location | venueName, address, city, state, postalCode, country (default India); coordinates.latitude / longitude optional |
| lifecycle | state; previousState (pre-manual-deletion); preArchiveState (active/completed); completedAt; archivedAt; archiveExpiresAt; deletionRequestedAt; deletionRequestedByUserId; deleteAfter; version |
| externalAccess | guestEnabled, photographerEnabled (booleans); version (increment on access changes to invalidate portal sessions) |
| galleryQuota | acceptedCount and reservedCount, non-negative integers; initial 0; sum at most 2,000 |

When applicable, state-specific timestamps and deadlines are required. Archive deadline is one calendar year after archival. Pending-deletion deadline is 30 days after request. Store prior state explicitly to support correct restoration. Other lifecycle details in Section 13.

### 7.5 memberships

Collection: `memberships`. Active relationship of registered user to wedding; pending invites stay in member_invites.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `userId` | ObjectId | Yes | Registered account |
| `role` | Enum | Yes | admin or manager |
| `adminSlot` | Number | Conditional | 1 or 2 for admins; absent for managers |
| `joinedAt` | Date | Yes | Membership creation |
| `approvedByUserId` | ObjectId | Optional | Approving administrator |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| userId | Unique; at most one active wedding membership |
| weddingId + role | List collaborators |
| weddingId + adminSlot | Partial unique for role=admin |

**Business rules and implementation notes**

Only the creator uses slot 1, invited partner slot 2; enforce adminSlot enum 1 or 2 in schema and service. Neither admin may remove the other. Managers cannot manage membership or lifecycle. No fixed manager count. Approve membership transactionally, rechecking invite and uniqueness. Removing a manager deletes the membership and unassigns applicable active tasks, preserving necessary history and creator attribution. [MongoDB partial indexes](https://www.mongodb.com/docs/manual/core/index-partial/) apply uniqueness only to matching documents.

### 7.6 member_invites

Collection: `member_invites`. Partner invitation and family-manager approval workflow.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Target wedding |
| `inviteeName` | String | Yes | Invitee name |
| `email` | String | Yes | Recipient email |
| `normalizedEmail` | String | Yes | Normalized recipient |
| `intendedRole` | Enum | Yes | admin or manager |
| `invitedByUserId` | ObjectId | Yes | Inviting admin |
| `claimedByUserId` | ObjectId | Optional | Account claiming the link |
| `tokenDigest` | String | Yes | Credential lookup digest |
| `encryptedToken` | String | Conditional | Protected token while delivery/reissue needs it |
| `tokenVersion` | Number | Yes | Credential generation |
| `delivery` | Object | Optional | Current partner or family send attempt with operationId, requestedByUserId, queuedAt and status. The requester may differ from the original inviter on resend. No raw token. |
| `status` | Enum | Yes | invited, pending_approval, approved, rejected, canceled, expired |
| `expiresAt` | Date | Yes | Token redemption deadline |
| `claimedAt` | Date | Optional | Successful redemption |
| `approvedAt` | Date | Optional | Approval timestamp |
| `approvedByUserId` | ObjectId | Optional | Approving admin |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| tokenDigest | Unique |
| weddingId + normalizedEmail | Unique current invitation record |
| weddingId + status | Management list |

**Business rules and implementation notes**

Admin-only invitation; claimed account must demonstrate possession of secure link and match intended normalized email. Claim must be single-use before the deadline (proposed 7 days); manager requires explicit approval. Partner admission fills slot 2 and rejects a third admin. Approval rechecks active membership, even if invitee registered earlier. Pending approval grants no access. Resend may rotate token and update same invitation record; canceled/expired/consumed credentials cannot authorize access. Clear recoverable token when no longer needed. Expired/canceled records may remain visible to management; do not TTL-delete business state. Token expiry governs redemption; pending approval timeout is an LLD detail.

### 7.7 ceremony_templates

Collection: `ceremony_templates`. Global, editable-through-seeding regional/cultural template definitions.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `traditionCode` | String | Yes | Unique tradition code |
| `name` | String | Yes | Template name |
| `description` | String | Optional | Template description |
| `ceremonies` | Array of objects | Yes | Bounded default ceremony definitions |
| `isActive` | Boolean | Yes | Available for selection |
| `version` | Number | Yes | Template version |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| traditionCode | Unique |
| isActive | Optional query index if justified |

**Business rules and implementation notes**

Initial traditions: Telugu, Kannada, Tamil, North Indian, Muslim and Christian; custom events are allowed. Ceremony entry includes code, name, defaultDurationMinutes (optional), displayOrder. Selecting a template copies editable events into the wedding; subsequent template edits do not mutate existing wedding data. Final cultural content is not defined by sample templates.

```javascript
{ traditionCode: "telugu", name: "Telugu Wedding",
  ceremonies: [
    { code: "haldi", name: "Haldi", displayOrder: 1 },
    { code: "wedding", name: "Wedding Ceremony", displayOrder: 2 },
    { code: "reception", name: "Reception", displayOrder: 3 }
  ], isActive: true, version: 1 }
```

### 7.8 events

Collection: `events`. Manage regional-template and custom ceremonies, dates, location and RSVP deadline.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `templateId` | ObjectId | Optional | Source template |
| `templateCeremonyCode` | String | Optional | Source template ceremony |
| `name` | String | Yes | Event name |
| `description` | String | Optional | Event description |
| `startAt` | Date | Conditional | Required for scheduled event |
| `endAt` | Date | Conditional | Required for scheduled event |
| `timezone` | String | Yes | Timezone |
| `venue` | Object | Optional | Name, address, city, state, postalCode, mapCoordinates (latitude/longitude) |
| `dressCode` | String | Optional | Dress code |
| `bannerMediaId` | ObjectId | Optional | Same-wedding event banner |
| `rsvpDeadlineAt` | Date | Optional | Separate RSVP deadline |
| `status` | Enum | Yes | draft, scheduled, completed, canceled |
| `canceledAt` | Date | Optional | Cancellation timestamp |
| `version` | Number | Yes | Concurrent edit protection |
| `createdByUserId` | ObjectId | Yes | Creator |
| `updatedByUserId` | ObjectId | Optional | Last editor |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + startAt | Calendar and chronological list |
| weddingId + status + startAt | Scheduled and filtered events |

**Business rules and implementation notes**

Draft supports template loading before dates are known. Scheduled events require valid time range, end later than start, RSVP deadline not after event start. Derive upcoming/ongoing/past indicators from dates and status. A canceled event stops reminders and is excluded from active attendance counts. Event access derives from event_attendance except explicitly public designated fields. Deletion resolves links, expenses, tasks, albums, website references and media; see Section 13.

### 7.9 tasks

Collection: `tasks`. Track activities, priorities, assignment and completion.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `eventId` | ObjectId | Optional | Associated event |
| `title` | String | Yes | Task name |
| `description` | String | Optional | Details |
| `assignedToMembershipId` | ObjectId | Optional | Approved same-wedding member |
| `priority` | Enum | Yes | low, medium, high (default medium) |
| `status` | Enum | Yes | todo, in_progress, completed (default todo) |
| `dueAt` | Date | Optional | Deadline |
| `completedAt` | Date | Optional | Completion timestamp |
| `createdByUserId` | ObjectId | Yes | Creator |
| `version` | Number | Yes | Edit version |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + status + dueAt | Pending and overdue tasks |
| weddingId + assignedToMembershipId + status | Assignee filters |
| weddingId + eventId | Event-specific tasks |

**Business rules and implementation notes**

Overdue is derived: incomplete and dueAt exists/passed. It is not a stored status. On removal of a manager, unassign applicable active tasks without deleting them. Completion sets completedAt; reopening clears it. No predefined checklist.

### 7.10 guests

Collection: `guests`. Individual invited person; family group is not an account.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `familyGroupId` | ObjectId | Optional | Same-wedding family group |
| `name` | String | Yes | Guest name |
| `normalizedName` | String | Yes | Search and duplicate matching |
| `email` | String | Optional | Guest email |
| `normalizedEmail` | String | Optional | Normalized contact email |
| `phoneNumber` | String | Optional | Guest phone |
| `normalizedPhoneNumber` | String | Optional | Normalized search value |
| `relationship` | String | Optional | Relation to couple |
| `side` | Enum | Yes | bride, groom, both, unspecified |
| `category` | String | Optional | Family, relatives, friends, colleagues or custom |
| `notes` | String | Optional | Management-only notes |
| `createdByUserId` | ObjectId | Yes | Record creator |
| `importBatchId` | String | Optional | Import operation reference |
| `importRowKey` | String | Conditional | Stable row key for retry-safe imported records |
| `version` | Number | Yes | Edit version |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + normalizedName | Search |
| weddingId + normalizedEmail | Duplicate candidates |
| weddingId + normalizedPhoneNumber | Duplicate candidates |
| weddingId + familyGroupId | Family listing |
| weddingId + side + category | Categorization filter |
| weddingId + importBatchId + importRowKey | Partial unique for imported rows; implementation detail supporting idempotency |

**Business rules and implementation notes**

Guest email/phone optional and not unique: several family members may share contact data. Duplicate detection proposes name/email or name/phone matching within one wedding; preview conflicts rather than silently merge. Imported row keys prevent identical import commit retries from duplicating rows (exact import request contract in LLD). Every person has an individual invitation, and private notes are not exposed to guests.

### 7.11 family_groups

Collection: `family_groups`. Group guests without creating shared guest accounts.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `name` | String | Yes | Family group name |
| `notes` | String | Optional | Management-only family notes |
| `createdByUserId` | ObjectId | Yes | Creator |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + name | Family list |

**Business rules and implementation notes**

Guests reference familyGroupId; group size derived by querying guests, no duplicated guest ID array. A four-member family has four independent guest documents/invitations. Deletion of a group ungroups guests by default rather than deleting them.

### 7.12 event_attendance

Collection: `event_attendance`. One allocation and authoritative current RSVP record for a guest/event pair.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `guestId` | ObjectId | Yes | Allocated guest |
| `eventId` | ObjectId | Yes | Allocated event |
| `response` | Enum | Yes | pending, accepted, declined (default pending) |
| `responseSource` | Enum | Optional | guest or member |
| `respondedAt` | Date | Optional | Latest response time |
| `respondedByUserId` | ObjectId | Optional | Registered member when manual |
| `allocatedByUserId` | ObjectId | Yes | Allocating member |
| `allocatedAt` | Date | Yes | Allocation time |
| `version` | Number | Yes | Edit version |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + guestId + eventId | Unique compound; one current allocation |
| weddingId + eventId + response | Event-wise attendance counts |
| weddingId + guestId + response | Guest response summaries |

**Business rules and implementation notes**

Guest and event must belong to the same wedding. Only one allocation per pair; bulk allocation must never reset existing responses. Guest modifications permitted only before that event deadline and when eligible. Admins/managers may update after deadline if editable. Removing allocation removes access to that event. Unallocated is not pending. No separate RSVP history collection in V1.

| Guest | Event | Response |
|---|---|---|
| Ramesh | Haldi | Accepted |
| Ramesh | Mehendi | Declined |
| Ramesh | Wedding | Accepted |
| Ramesh | Reception | Pending |

One unique guest; four attendance allocations. This is a many-to-many relationship between events and guests.

### 7.13 guest_invites

Collection: `guest_invites`. One current personalized invitation credential and distribution state per individual guest.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `guestId` | ObjectId | Yes | Individual guest |
| `tokenDigest` | String | Yes | Secure credential lookup digest |
| `encryptedToken` | String | Conditional | Protected reusable secret while active |
| `tokenVersion` | Number | Yes | Credential generation |
| `status` | Enum | Yes | active or revoked |
| `lastEmailAcceptedAt` | Date | Optional | Last SES API acceptance |
| `lastEmailFailedAt` | Date | Optional | Last known failure |
| `lastDeliveryStatus` | Enum | Optional | Latest observed provider/distribution outcome |
| `firstOpenedAt` | Date | Optional | First observed portal access |
| `lastOpenedAt` | Date | Optional | Last observed portal access |
| `revokedAt` | Date | Optional | Revocation timestamp |
| `revokedByUserId` | ObjectId | Optional | Revoking member |
| `createdByUserId` | ObjectId | Yes | Invitation creator |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + guestId | Unique current invitation |
| tokenDigest | Unique |
| weddingId + status | Management list |

**Business rules and implementation notes**

Individual links are stable until revoked, regenerated or retention ends, subject to current wedding access. Guest removal revokes access and removes dependent credentials. Digest validates token; encrypted reusable secret supports authorized copy/resend (key stored outside DB). Clear recoverable secret when revoked; do not log token URLs. Rotate token and increment version when regenerating. No guest account or OTP; forwarded valid link confers its holder the corresponding access. Invite tracking does not duplicate RSVP. SES acceptance/open observation is not proof of inbox delivery or human reading.

### 7.14 photographer_grants

Collection: `photographer_grants`. Accountless dedicated upload-only credentials.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `photographerName` | String | Yes | Safe display name |
| `allowedAlbumIds` | ObjectId array | Yes | Bounded explicitly authorized albums |
| `tokenDigest` | String | Yes | Credential lookup digest |
| `encryptedToken` | String | Conditional | Protected reusable secret while active |
| `tokenVersion` | Number | Yes | Credential generation |
| `status` | Enum | Yes | active or revoked |
| `createdByUserId` | ObjectId | Yes | Grant creator |
| `revokedAt` | Date | Optional | Revocation time |
| `revokedByUserId` | ObjectId | Optional | Revoking member |
| `lastUsedAt` | Date | Optional | Most recent observed use |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| tokenDigest | Unique |
| weddingId + status | Manage grants and revoke |

**Business rules and implementation notes**

Valid until manually revoked, except archive/deletion or external access disabled. Verify every allowed album belongs to wedding. No unrestricted gallery, management data or guest details available. Multiple photographers can have separate grants. Revocation/regeneration invalidates temporary sessions by state/version; clear encrypted token when revoked.

### 7.15 portal_sessions

Collection: `portal_sessions`. Additional approved collection for temporary, scoped guest/photographer access after original token exchange.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Authorized wedding |
| `principalType` | Enum | Yes | guest or photographer |
| `grantId` | ObjectId | Yes | Guest invite ID or photographer grant ID |
| `tokenDigest` | String | Yes | Temporary opaque token digest |
| `grantVersion` | Number | Yes | Issuing grant version |
| `workspaceAccessVersion` | Number | Yes | Current external access version |
| `expiresAt` | Date | Yes | Short-lived session deadline |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| tokenDigest | Unique |
| weddingId + principalType + grantId | Grant-scoped revocation/cleanup |
| expiresAt | TTL, expireAfterSeconds 0 |

**Business rules and implementation notes**

Proposed and accepted default: eight-hour portal session; reopen valid original link for a new session. This does not expire the original invitation. Initial entry validates the link, issues separate scoped HTTP-only cookie and redirects to clean URL. Each protected request rechecks current grant, version, workspace access, retention and exact resource entitlement. Guests and photographers may use more than one device. Distinguish registered and external cookies and policies.

**Figure 4. Accountless access exchange**

```mermaid
flowchart LR
 U["Open original link; validate grant and state"] --> P["Create scoped session; HTTP-only cookie"]
 P --> R["Clean URL redirect; revalidate every request"]
```

### 7.16 expenses

Collection: `expenses`. Common expense ledger, exact INR totals, optional associations and receipt.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `title` | String | Yes | Expense title |
| `description` | String | Optional | Details |
| `categoryKey` | String | Yes | Normalized category identifier |
| `categoryLabel` | String | Yes | Display category |
| `amount` | Decimal128 | Yes | Exact finite positive INR amount, scale 2 |
| `currency` | String | Yes | INR |
| `expenseDate` | String | Yes | Validated local YYYY-MM-DD |
| `eventId` | ObjectId | Optional | Associated event |
| `savedVendorId` | ObjectId | Optional | Associated shortlist entry |
| `vendorLabel` | String | Optional | User-entered vendor reference |
| `receiptMediaId` | ObjectId | Optional | Management-only receipt |
| `createdByUserId` | ObjectId | Yes | Recorded by |
| `version` | Number | Yes | Edit version |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + expenseDate | Date filtering and reports |
| weddingId + categoryKey + expenseDate | Category breakdown |
| weddingId + eventId | Event costs |
| weddingId + createdByUserId | Contributor filter |

**Business rules and implementation notes**

Default categories: venue, catering, decoration, photography/videography, makeup, clothing, jewellery, entertainment, invitations, gifts, miscellaneous and custom. Predefined category configuration and normalized custom labels avoid another collection. Parse exact amount strings into Decimal128; API returns exact decimal string, not floating-point. Valid amounts are positive and finite; no budget cap or payment/settlement subsystem. Optional same-wedding event/vendor/receipt refs. Removing expense updates totals and schedules receipt cleanup.

```javascript
{ weddingId: ObjectId("..."), title: "Decoration advance",
  categoryKey: "decoration", categoryLabel: "Decoration",
  amount: Decimal128("25000.00"), currency: "INR",
  expenseDate: "2026-12-22" }
```

### 7.17 saved_vendors

Collection: `saved_vendors`. Wedding-owned Google Places shortlist.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `googlePlaceId` | String | Yes | External Place ID |
| `category` | String | Optional | User-selected category |
| `notes` | String | Optional | User-owned notes |
| `createdByUserId` | ObjectId | Yes | Saved by |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + googlePlaceId | Unique compound |
| weddingId + createdAt | Shortlist listing |

**Business rules and implementation notes**

Different weddings can save the same Place ID; no duplicate within one wedding. Store only permissible Place IDs and own metadata/notes, not a copied provider listing database. Resolve external details live according to [Google Places policies](https://developers.google.com/maps/documentation/places/web-service/policies). Removal must not delete expense history; detach optional reference, preserve user-entered label if present. No vendor account, transaction, booking or finalization status.

### 7.18 website_settings

Collection: `website_settings`. Wedding website configuration, explicit public content and publication controls.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `slug` | String | Yes | Unique public website path |
| `templateKey` | String | Yes | Predefined template |
| `theme` | Object | Yes | Appearance configuration |
| `content` | Object | Yes | Custom website content |
| `sections` | Object | Yes | Section flags |
| `publicEventIds` | ObjectId array | Yes | Explicit public event designations |
| `publishStatus` | Enum | Yes | unpublished or published |
| `publishedAt` | Date | Optional | Publication time |
| `unpublishedAt` | Date | Optional | Unpublication time |
| `version` | Number | Yes | Edit version |
| `updatedByUserId` | ObjectId | Optional | Last editor |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId | Unique one settings record |
| slug | Unique normalized public route |

**Business rules and implementation notes**

Initial visual template options traditional, royal, modern, floral; actual artwork chosen during UI/UX. Saved edits reflected when published. Public content requires explicit designation and lifecycle/publication checks; enabling a section does not expose the private gallery, RSVP or event videos. Personal invitation access independent from public website publication; unpublish public site does not globally revoke links. On archive propose auto-unpublish; republish explicitly after restoration.

| Embedded field | Fields |
|---|---|
| theme | primaryColor; secondaryColor optional; fontKey; backgroundMediaId; coupleMediaId |
| content | welcomeMessage; coupleIntroduction; explicitly designated publicContactName, publicContactPhone, publicContactEmail |
| sections | showCoupleIntroduction, showCountdown, showEvents, showVenue, showContact, showRsvp, showLiveStream, showGallery |

All media/event references must belong to the wedding; private sections still need grant authorization.

### 7.19 event_videos

Collection: `event_videos`. Reference YouTube live streams or recordings without storing video bytes.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `eventId` | ObjectId | Yes | Associated event |
| `title` | String | Optional | Display title |
| `provider` | String | Yes | YouTube |
| `videoId` | String | Yes | Validated YouTube video ID |
| `type` | Enum | Yes | live or recorded |
| `isEnabled` | Boolean | Yes | Visibility for eligible users |
| `createdByUserId` | ObjectId | Yes | Adding member |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + eventId + type | Event video listing |
| weddingId + eventId + type + videoId | Unique video association |
| weddingId + eventId | Partial unique where type=live and isEnabled=true |

**Business rules and implementation notes**

One enabled live stream and multiple recorded videos per event as approved design. Parse validated supported URL patterns and store canonical video ID; do not accept arbitrary embed HTML or fetch arbitrary URLs. Guest video access requires current event allocation; YouTube privacy/embedding rules independently apply. No broadcast, transcode or video storage.

### 7.20 reminder_rules

Collection: `reminder_rules`. Automatic fixed-message reminder configuration.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `eventId` | ObjectId | Yes | Associated event |
| `type` | Enum | Yes | rsvp_reminder or event_reminder |
| `targetType` | Enum | Yes | event_guests, family_group, selected_guests |
| `targetId` | ObjectId | Conditional | Family group when selected |
| `targetGuestIds` | ObjectId array | Conditional | Bounded explicit selection |
| `scheduledAt` | Date | Yes | Scheduled UTC execution |
| `timezone` | String | Yes | Scheduling timezone |
| `isEnabled` | Boolean | Yes | Enable/disable status |
| `version` | Number | Yes | Schedule generation |
| `createdByUserId` | ObjectId | Yes | Configuring member |
| `updatedByUserId` | ObjectId | Optional | Last editor |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + eventId | Event rules |
| isEnabled + scheduledAt | Due schedule lookup |

**Business rules and implementation notes**

Automatic reminder requires enabled wedding setting, rule/version, current eligible event and allocation; pending RSVP only for RSVP reminders. Editing reschedules and invalidates obsolete jobs. Manual reminder creates recipient jobs directly without creating rule. One email per eligible recipient. Fixed predefined template, no customizable text/history UI. Revalidate recipient at send time.

### 7.21 jobs

Collection: `jobs`. Durable asynchronous execution queue for shared Node.js worker.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `scope` | Enum | Yes | wedding, account or system |
| `weddingId` | ObjectId | Conditional | Owner wedding for wedding-scoped job |
| `userId` | ObjectId | Conditional | Account for account-scoped job |
| `type` | Enum | Yes | Job operation |
| `status` | Enum | Yes | queued, scheduled, running, retry_wait, succeeded, failed, uncertain, canceled |
| `payload` | Object | Yes | Validated operation-specific IDs/version |
| `priority` | Number | Yes | Processing priority |
| `nextRunAt` | Date | Yes | Next eligible execution |
| `attemptCount` | Number | Yes | Initial 0 |
| `maxAttempts` | Number | Yes | Configured maximum tries |
| `idempotencyKey` | String | Yes | Unique logical operation identity |
| `lease` | Object | Optional | workerId, leaseToken, expiresAt |
| `result` | Object | Optional | Safe operational result |
| `lastErrorCode` | String | Optional | Safe error code |
| `finishedAt` | Date | Optional | Terminal timestamp |
| `purgeAt` | Date | Optional | Cleanup-complete safe removal time |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| idempotencyKey | Unique operation |
| status + nextRunAt + priority | Claim due jobs; tune order from actual query plan |
| status + lease.expiresAt | Recover abandoned running leases |
| weddingId + status | Tenant cancellation and cleanup |
| purgeAt | Optional TTL only for safe terminal records |

**Business rules and implementation notes**

Claim atomically, set unique lease token, renew when still held and finish only under matching lease. Reclaim expired leases after crashes; bound per-worker concurrency. Exponential backoff and jitter for transient failures; permanent validation/authorization failures do not retry. Ensure versioned jobs and idempotency prevent repeated logical scheduling. SES delivery is not exactly once; ambiguous provider acceptance can leave uncertain outcomes. Do not blindly resend uncertain messages. Store safe statuses and minimal payload references; no raw token/logging. Terminal removal must wait until dedup/reconciliation obligations end.

| Category | Types |
|---|---|
| Account and invitations | member_invite, password_reset, guest_invite |
| Reminders | rsvp_reminder, event_reminder, event_update |
| Media | photo_validate, photo_thumbnail, media_cleanup |
| Exports / imports | gallery_zip, wedding_export, guest/expense CSV export; large guest import if required |
| Retention | expire_upload, expire_export, archive_warning, purge_workspace |

```javascript
{ scope: "wedding", weddingId: ObjectId("..."),
  type: "rsvp_reminder", status: "scheduled",
  payload: { reminderRuleId: ObjectId("..."),
    reminderVersion: 2, guestId: ObjectId("..."),
    eventId: ObjectId("...") },
  priority: 5, attemptCount: 0, maxAttempts: 5,
  idempotencyKey: "rule:version:guest:occurrence",
  nextRunAt: ISODate("2026-12-30T04:30:00Z") }
```

Priority and attempt values are illustrative; exact defaults and lease/retry timings remain LLD settings.

### 7.22 albums

Collection: `albums`. Wedding or event-specific photo grouping.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `eventId` | ObjectId | Conditional | Required for event album |
| `name` | String | Yes | Title |
| `description` | String | Optional | Details |
| `type` | Enum | Yes | general or event |
| `coverMediaId` | ObjectId | Optional | Same-album cover photo |
| `guestUploadsEnabled` | Boolean | Yes | Whether guest uploads permitted |
| `status` | Enum | Yes | active or deleting |
| `createdByUserId` | ObjectId | Yes | Album creator |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + createdAt | Album list |
| weddingId + eventId | Event albums |

**Business rules and implementation notes**

Album contains no unbounded list of image IDs; gallery photos reference albumId. All invited guests can view wedding-wide photographs, but uploads require enabled general/event album scope (private event allocation for event uploads). Avoid exposing unassigned private ceremony details through photo metadata. Photographer can upload only permitted albums. Delete hides album first and schedules photo/staging cleanup; do not count thumbnails as photos.

### 7.23 media

Collection: `media`. Validated originals and derivative metadata for gallery, receipts and other images.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `ownerScope` | Enum | Yes | wedding or user |
| `weddingId` | ObjectId | Conditional | Required for wedding media |
| `ownerUserId` | ObjectId | Conditional | Required for account-owned profile media |
| `albumId` | ObjectId | Conditional | Required for gallery photo |
| `purpose` | Enum | Yes | gallery_photo, expense_receipt, event_banner, couple_photo, website_image, profile_photo |
| `originalObjectKey` | String | Yes | Server-controlled final S3 key |
| `originalFileName` | String | Yes | Safe display filename |
| `mimeType` | String | Yes | Verified content type |
| `sizeBytes` | Number | Yes | Verified actual size |
| `width` | Number | Optional | Image width |
| `height` | Number | Optional | Image height |
| `thumbnail` | Object | Optional | Derived media metadata |
| `uploader` | Object | Yes | Safe attribution |
| `status` | Enum | Yes | ready or deleting |
| `validatedAt` | Date | Optional | Successful validation timestamp |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| originalObjectKey | Unique |
| weddingId + albumId + status + createdAt | Gallery pagination |
| weddingId + purpose | Media management and purge |
| ownerUserId + purpose | Account profile media |

**Business rules and implementation notes**

Exclusive owner scope: wedding media requires weddingId, user profile media ownerUserId, never both. Photos require album. JPEG/PNG/WebP max 10 MB; receipts image/PDF max 10 MB. Unvalidated staging bytes are never exposed. Visible original after successful validation; thumbnail generated asynchronously, can be retried. Receipts management-only; website public-designated assets separately controlled. Originals may retain EXIF; thumbnails should strip unnecessary metadata. Profile assets excluded from wedding purge. Deleting status hides a file and retains cleanup state before physical deletion.

| Embedded object | Fields |
|---|---|
| uploader | type (admin, manager, guest, photographer, account); subjectId; safe displayName snapshot |
| thumbnail | objectKey optional; status (pending, ready, failed); width, height, sizeBytes optional |

Reference safe uploader attribution even after membership/guest removal, never expose contact details. No original file bytes or permanent signed URL in MongoDB.

### 7.24 upload_reservations

Collection: `upload_reservations`. Staging upload grants, validation progress and reserved gallery capacity.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `ownerScope` | Enum | Yes | wedding or user |
| `weddingId` | ObjectId | Conditional | Wedding owner |
| `ownerUserId` | ObjectId | Conditional | Account profile owner |
| `uploaderType` | Enum | Yes | Actor type |
| `uploaderId` | ObjectId | Yes | Actor identifier |
| `grantId` | ObjectId | Conditional | External guest/photographer grant |
| `grantVersion` | Number | Conditional | Grant version at authorization |
| `workspaceAccessVersion` | Number | Conditional | External access version at authorization |
| `purpose` | Enum | Yes | Intended media purpose |
| `albumId` | ObjectId | Conditional | Target gallery album |
| `targetEntityId` | ObjectId | Optional | Expense, event, settings or other attachment target |
| `stagingObjectKey` | String | Yes | Generated writable temporary key |
| `finalObjectKey` | String | Yes | Generated immutable final key |
| `declaredFileName` | String | Yes | Declared name |
| `declaredMimeType` | String | Yes | Declared type |
| `declaredSizeBytes` | Number | Yes | Declared size |
| `reservedGallerySlot` | Boolean | Yes | Whether quota is currently reserved |
| `status` | Enum | Yes | reserved, uploaded, validating, completed, rejected, expired, canceled |
| `expiresAt` | Date | Yes | Reservation deadline |
| `signedUploadExpiresAt` | Date | Yes | Signed upload expiry |
| `mediaId` | ObjectId | Optional | Resulting validated media |
| `failureCode` | String | Optional | Safe rejection code |
| `purgeAt` | Date | Optional | Safe metadata cleanup deadline |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| stagingObjectKey | Unique |
| finalObjectKey | Unique |
| weddingId + status | Reconcile wedding reservations |
| status + expiresAt | Find abandoned uploads |
| purgeAt | Optional TTL only once cleanup complete |

**Business rules and implementation notes**

Authorize uploader/album, check media limit, atomically reserve slot and create reservation. Issue single-object short-lived presigned upload for unique staging key; client confirms by reservation ID, not arbitrary key. Worker checks actual bytes/type/decode/dimensions and rechecks actor and lifecycle; write validated original to final key immune to old staging upload. Atomically insert media, increment acceptedCount, decrement reservedCount and complete reservation. Failure/expiry releases reserved slot exactly once. Never TTL-delete active reservations before object and quota cleanup. Account profile ownership and scope consistent with media. Verify external grant and access versions at publication.

**Figure 5. Gallery quota and upload workflow**

```mermaid
flowchart TB
 U["Authorize uploader"] --> Q["Reserve slot atomically"]
 Q --> S["S3 staging upload"]
 S --> W["Confirm and validate"]
 W -->|Valid| F["Publish original; transfer reserved to accepted"]
 W -->|Invalid or revoked| R["Cleanup and release reservation"]
 F --> T["Generate thumbnail asynchronously"]
```

With 1,999 accepted photos, two concurrent reservation requests must grant at most one additional slot. Accepted + reserved must never exceed 2,000.

### 7.25 exports

Collection: `exports`. Generated management reports and authorized guest/member ZIP downloads.

| Field | Type | Required | Description |
|---|---|---|---|
| `_id` | ObjectId | Yes | Document identifier |
| `weddingId` | ObjectId | Yes | Owner wedding |
| `requestedByType` | Enum | Yes | member or guest |
| `requestedById` | ObjectId | Yes | Requesting membership/guest |
| `guestInviteVersion` | Number | Conditional | Guest grant generation, for guest exports |
| `workspaceAccessVersion` | Number | Conditional | External access version for guest exports |
| `type` | Enum | Yes | guest_list, expense_report, wedding_information, gallery_zip |
| `filters` | Object | Optional | Validated permitted filter scope |
| `selectedMediaIds` | ObjectId array | Conditional | Bounded ZIP selection |
| `status` | Enum | Yes | queued, running, ready, failed, expired, canceled |
| `jobId` | ObjectId | Optional | Background job |
| `objectKey` | String | Optional | Private output object |
| `fileName` | String | Optional | Download display name |
| `sizeBytes` | Number | Optional | Output size |
| `expiresAt` | Date | Optional | Download deadline |
| `purgeAt` | Date | Optional | Cleanup-complete removal time |
| `createdAt` | Date | Yes | Creation timestamp |
| `updatedAt` | Date | Yes | Last modification timestamp |

**Indexes and constraints**

| Index | Purpose |
|---|---|
| weddingId + requestedByType + requestedById + createdAt | Requester-specific listing |
| status + expiresAt | Find expired exports |
| purgeAt | Optional TTL after S3 cleanup |

**Business rules and implementation notes**

Guest CSV and expense CSV, wedding information JSON (approved design proposal), selected-photo ZIP. Guests can only request gallery ZIP; management data member-only. Small CSV can be generated synchronously; larger exports via worker. Revalidate access at generation and download. ZIP proposed defaults 100 photos or 500 MB (whichever first), temporary export retention 24h. Private output, short-lived read grant, cleanup object before metadata. No secret hashes, raw tokens, key material or signed URLs in exports; protect CSV against formula injection. Archive permits member read-only exports (operational jobs may create temporary artifacts without modifying business content).

## 8. Collection-to-module mapping

| Module | Primary collections |
|---|---|
| M01 Authentication | users, sessions, recovery_tokens, media |
| M02 Wedding workspace | weddings, memberships, member_invites |
| M03 Family management | memberships, member_invites |
| M04 Dashboard | weddings, events, guests, guest_invites, event_attendance, tasks, expenses |
| M05 Events | ceremony_templates, events, event_attendance |
| M06 Task planner | tasks, memberships, events |
| M07 Guests | guests, family_groups, event_attendance |
| M08 Invitations | guest_invites, portal_sessions, jobs |
| M09 RSVP | event_attendance, events, guest_invites |
| M10 Expenses | expenses, media, saved_vendors, exports |
| M11 Vendor discovery | saved_vendors |
| M12 Website | website_settings, weddings, events, media |
| M13 Email/reminders | reminder_rules, jobs, guest_invites, event_attendance |
| M14 Video | event_videos, events |
| M15 Gallery | albums, media, upload_reservations, photographer_grants, portal_sessions, exports |
| M16 Settings/data | users, weddings, website_settings, exports, jobs |

No separate collections for dashboard metrics, RSVP history, notification history, active roles, provider listings, payments, budgets, predefined task checklists or binary file contents. The 25-collection inventory is the design baseline.

## 9. Indexing and TTL strategy

Use critical unique constraints to enforce invariants under concurrent writes. All frequently queried tenant-owned lists should begin with weddingId where appropriate; order the remaining keys to match actual filters and sorts. Use stable sorting and bounded pagination (proposed default 50, maximum 100). Avoid an index on every field: each index adds storage and write costs. Use query execution statistics to evaluate actual performance later. Exact compound key ordering and index names are implementation details, to be validated against actual queries.

| Constraint | Index |
|---|---|
| One registered email | users.normalizedEmail |
| One active registered session per user | sessions.userId; tokenDigest also unique |
| One active wedding per user | memberships.userId |
| Two admin slots per wedding | memberships.weddingId + adminSlot, partial unique for role=admin |
| One attendance per guest/event | event_attendance.weddingId + guestId + eventId |
| One current personal invitation | guest_invites.weddingId + guestId; tokenDigest unique |
| Unique invitation credentials | member_invites, guest_invites, photographer_grants, portal_sessions tokenDigest |
| One saved vendor per wedding | saved_vendors.weddingId + googlePlaceId |
| One website per wedding / unique slug | website_settings.weddingId; slug |
| One enabled live stream per event | event_videos.weddingId + eventId, partial unique for type=live and isEnabled=true |
| Unique job identity | jobs.idempotencyKey |
| Unique final/staging objects | media.originalObjectKey; upload_reservations.stagingObjectKey and finalObjectKey |
| Retry-safe imported rows | guests.weddingId + importBatchId + importRowKey, partial for imports |

Example: the attendance index rejects conflicting allocations, not a separate RSVP row.

```typescript
eventAttendanceSchema.index(
  { weddingId: 1, guestId: 1, eventId: 1 },
  { unique: true }
);
membershipSchema.index(
  { weddingId: 1, adminSlot: 1 },
  { unique: true, partialFilterExpression: { role: "admin" } }
);
```

Mongoose's unique option is an index helper, not a validation rule ([Mongoose validation documentation](https://mongoosejs.com/docs/validation.html)). Handle duplicate-key errors with a safe validation/conflict response. Enforce slot validity and conditional field requirements in schema and domain policy; ensure required unique indexes actually exist before release.

### 9.1 TTL cleanup

| Collection | TTL field and rule |
|---|---|
| sessions | expiresAt, expireAfterSeconds: 0 |
| recovery_tokens | expiresAt, expireAfterSeconds: 0 |
| portal_sessions | expiresAt, expireAfterSeconds: 0 |
| jobs | Optional purgeAt, only safely disposable terminal records |
| upload_reservations | Optional purgeAt, only after S3 and quota cleanup |
| exports | Optional purgeAt, only after generated object cleanup |

MongoDB TTL is single-field and asynchronous. Security expiry must be checked immediately in application logic. Do not use TTL on weddings, active media, active uploads, active exports, guest invites, member invites or photographer grants to implement business deletion. Those records require explicit coordinated lifecycle handling.

### 9.2 Index and migration management

- Define indexes in Mongoose schemas and reviewed migrations; apply critical unique indexes before feature release.
- Handle duplicate data before adding a unique constraint; disable uncontrolled index synchronization in production.
- Verify actual query plans and use tenant prefix, stable sort and bounded filters.
- Keep model-specific indexes in Section 7 as baseline; refine with real query patterns and measured workload.

## 10. Transactions and concurrency

Use atomic conditional single-document updates and bounded multi-document transactions to protect cross-record invariants. External AWS/Google operations cannot be rolled back as part of a MongoDB transaction. Persist state and work records, verify possible side effects and use retryable compensating cleanup.

| Operation | Transaction participants / invariant |
|---|---|
| Create wedding | weddings, memberships, website_settings; creator membership and initial configuration |
| Admit partner | member_invites, memberships, weddings; maximum two slots |
| Approve manager | member_invites, memberships, weddings; approved and one workspace |
| Reset password | users, recovery_tokens, sessions; one-time token and session invalidation |
| Allocate guests | guests/events validation + event_attendance; no duplicate pair |
| Reserve photo | weddings, upload_reservations; capacity never exceeded |
| Finalize photo | weddings, upload_reservations, media; accepted/reserved transfer |
| Link receipt | expenses, media; same-tenant eligible attachment |
| Schedule reminder | reminder_rules, jobs; versioned durable schedule |
| Archive | weddings, website_settings, jobs; access disabled and retention work |
| Start delete / recover | weddings, jobs; conditional deadline and state |

### 10.1 Wedding creation and membership

Verify the authenticated account has no existing membership, start transaction, create wedding, create admin slot 1, initialize website settings, commit. Roll back if any step fails. Partner admission verifies valid claimed invitation, current wedding state and slot 2. Manager approval verifies intended claimant, pending approval and no current membership, then creates manager record and approves invite atomically. Unique userId is authoritative even if overlapping requests pass initial checks.

### 10.2 Concurrent lifecycle and access changes

A manager may attempt a write while an admin archives or removes membership. Checking only before the transaction is insufficient. The proposed V1 approach coordinates tenant mutation transactions by conditionally incrementing weddings.mutationSeq (and checking lifecycle/access versions) and resolving actor membership or grant in the same transaction. Membership/lifecycle changes participate in the same guard. Retry eligible transaction conflicts using fresh authorization; reject if archive/revocation now applies. Critical cross-collection business mutations, including RSVP and grant-sensitive media finalization, must not bypass the guard. This may serialize writes within a wedding; suitable as an initial conservative design, not a scalability claim. Protected read/download and provider send also recheck entitlement; external effects in flight cannot be recalled.

### 10.3 Gallery quota

If acceptedCount + reservedCount is below 2,000, atomically increment reservedCount and create a reservation in one transaction. If full, reject. On validation success, insert media, mark reservation completed, increment acceptedCount and decrement reservedCount exactly once under conditional state. On failure release reservation once. Hide/delete photo with coordinated counter update. A reconciliation job repairs counters against ready photos and current reserved slots. Do not trust frontend counts.

## 11. Principal database workflows

### 11.1 Registration and login

1. Validate, normalize email, hash password, create user (unique email).
2. Upon valid login, generate opaque token and atomically replace session by unique userId; set secure HTTP-only cookie.
3. On each protected request validate token digest, inactivity and absolute deadlines, current user and current membership. Conditional activity refresh cannot update a replacement session.
4. Logout removes only matching session; password reset consumes token and invalidates session. No automatic wedding membership at registration.

### 11.2 Bulk guest import and event allocation

1. Parse capped CSV/Excel; normalize and validate required fields, map columns and identify duplicate candidates.
2. Preview invalid rows and duplicate conflicts; user selects valid records. Do not merge silently.
3. Commit bounded batches using stable import request/row identity. Report success, skipped and failed counts; retry must not duplicate rows.
4. Validate every guest/event belongs to authorized wedding. Upsert one attendance row per pair with default pending only on insert. Existing accepted/declined response is preserved.
5. Five guests allocated to three events produce at most 15 assignments, not 15 guests. Remove allocations to revoke private event access.

### 11.3 Invite and RSVP

1. Validate guest and event allocations. Generate or retrieve personal guest invite; create per-recipient jobs for email or copy link. Family distribution sends separate individual links.
2. Worker loads current details and checks access/eligibility before sending fixed template. Email-less guest uses copied link.
3. Guest exchanges token for temporary portal session. Return only own private event allocations and wedding-wide authorized gallery; never other guest contacts or responses.
4. Validate event allocation, current event status and server time before each guest RSVP update. Write latest response and source/time atomically. Members may override after deadline while editable.
5. Member views update through normal request/refetch. Invitation tracking distinguishes generated, provider accepted, observed open and known failure; response status is authoritative in attendance.

### 11.4 Media upload and expense receipt

1. Verify uploader, correct ownership, grant/album and upload quota. Create reservation and issue scoped staging authorization.
2. Browser transfers directly to private S3. Confirm reservation ID; queue validation job.
3. Validate actual file bytes, size, format/decode and safe dimensions; authorize again and publish immutable final key.
4. Create ready media metadata and settle quota. Generate thumbnail asynchronously; retry failures without exposing staging.
5. For expense, validate exact amount and optional event/vendor references. Associate receipt only after successful validation; a failed receipt does not create invalid association. Receipts not counted in photo quota.
6. Revalidate eligibility before issuing signed media read. Short-lived URLs can remain valid until expiration; downloaded copies cannot be revoked.

### 11.5 Reminder and background-job scheduling

1. Create/edit automatic reminder rule and queue versioned work atomically where practical.
2. At due time, resolve eligible recipients with current event allocation and enabled settings; pending-only for RSVP reminders.
3. Generate unique per-recipient job identities. Claim job atomically with lease; worker rechecks current version, link, allocation and lifecycle.
4. Record SES API acceptance or known failure. Ambiguous delivery is uncertain; do not claim delivered without verified provider evidence.
5. Skip outdated, disabled, responded, canceled or revoked recipients. Manual sends create per-recipient jobs without storing an automatic rule.
6. Recover expired leases, reconcile abandoned uploads and due lifecycle jobs. Bound job attempts and worker concurrency.

## 12. Dashboard data aggregation

No dashboard collection. Use current tenant-scoped queries and aggregation rather than separately maintained duplicate counters (gallery quota is a deliberate consistency invariant).

| Metric | Source |
|---|---|
| Wedding countdown/date | weddings |
| Ceremony count and upcoming events | events |
| Total unique guests | guests |
| Invitation distribution | guest_invites (SES accepted not delivery) |
| Confirmed, declined, pending event attendance | event_attendance |
| Task status, overdue, completion | tasks |
| Expense total/category/event/recent expenses | expenses |
| Gallery accepted and reserved usage | weddings.galleryQuota; reconcile media/reservations |

Example: 350 unique guests and 800 event allocations are different measures. 30 of 40 completed tasks = 75%; zero tasks = 0%. Overdue means incomplete with dueAt passed. Guest-level mixed RSVP aggregation: not allocated, no response, partially responded, all assigned events responded; avoid counting one guest multiple times. Canceled events excluded from active metrics, history remains identifiable.

Expense example (illustrative): INR 450,000 total, comprising venue 150,000, catering 120,000, decoration 80,000, photography 60,000 and other 40,000. Expense aggregation matches wedding ObjectId and sums Decimal128 amounts.

```typescript
const summary = await Expense.aggregate([
  { $match: { weddingId: authorizedWeddingObjectId } },
  { $group: {
      _id: "$categoryKey",
      totalAmount: { $sum: "$amount" },
      expenseCount: { $sum: 1 }
  } }
]);
```

Return exact monetary strings, not binary floating-point. Include appropriate authorization, indexes/cache controls and pagination for underlying list views. Final mixed-response labels remain a UI/LLD decision.

## 13. Deletion and retention

### 13.1 Resource deletion behavior

| Resource | Behavior |
|---|---|
| Task | Delete record |
| Manager | Remove membership; unassign applicable incomplete tasks; preserve creator attribution |
| Guest | Revoke invitation; remove allocations and guest record; cancel obsolete jobs |
| Family group | Ungroup guests by default, preserve person records |
| Event | Cancel to preserve history or explicitly resolve dependencies before hard delete |
| Expense | Delete record; schedule receipt cleanup |
| Invitation/grant | Revoke or rotate credential and invalidate sessions |
| Saved vendor | Remove shortlist entry; detach references, preserve expenses |
| Album | Hide while deleting; clean associated media and staging, remove grant references |
| Photo | Hide immediately; coordinated quota adjustment and resumable S3 cleanup |
| Reminder rule | Disable/delete and invalidate obsolete scheduled jobs |
| Workspace | Immediate access restriction, state-aware recovery or resumable purge |

Event hard deletion removes attendance, cancels rules and jobs, removes video associations and public-event references, detaches associated tasks and expenses, and converts event albums to general or explicitly removes them (confirm disposition when executing). Event cancellation preserves history and disables active reminders/attendance. Guest/media uploader attribution may retain safe snapshot if needed. Avoid universal soft-delete flags; retain deletion state only where needed for recovery and external cleanup.

### 13.2 Workspace lifecycle

**Figure 6. Workspace lifecycle and retention**

```mermaid
flowchart TB
 A["Active"] --> C["Completed"]
 A --> R["Archived (read-only)"]
 C --> R
 R -->|Unarchive| E["Prior editable state; links disabled"]
 A --> D["Pending deletion"]
 C --> D
 R --> D
 D -->|Recover within 30 days| B["Prior state; external access disabled"]
 R -->|One year| P["Purging"]
 D -->|30 days| P
 P --> X["Permanently deleted"]
```

Archive is admin-only; record preArchiveState, archivedAt, one-calendar-year archiveExpiresAt, disable guest/photographer access and invalidate temporary sessions, stop obsolete external jobs. Proposed public-site auto-unpublish and explicit republish after restoration. Warning emails proposed at 30 and 7 days before expiry. Unarchive before deadline restores earlier editable state, cancels obsolete expiry schedules and leaves external access disabled until explicitly enabled by admin. Revoked links remain revoked. Re-archive establishes a fresh retention cycle.

Either admin may initiate manual deletion after password confirmation, notify both if present, revoke normal access immediately and store previous state plus 30-day deadline. Either admin can recover before applicable deadline; restore previous state, including archived when appropriate, never silently reactivate revoked or disabled links. Original archive expiry takes precedence where applicable. Automatic expiry does not grant a new 30-day grace period. Enforce server deadlines regardless of worker delay.

### 13.3 Resumable permanent deletion

1. Atomically transition to purging only if current lifecycle version and deadlines qualify; deny normal access.
2. Invalidate external portal grants/sessions, cancel obsolete jobs, quiesce in-flight uploads and processing. Preserve purge progress and lease until complete.
3. Account for previously authorized staging writes: wait for signed upload authorizations to expire or reconcile later writes (staging lifecycle cleanup is additional safeguard). Prevent late worker publication under stale access version.
4. Delete wedding S3 originals, thumbnails, bills, event/couple/website assets, exports, staging and retained versions if applicable. Retry incomplete batches; do not mark success while storage remains.
5. Delete wedding-owned data and operational records in tenant-scoped batches; do not remove the purge job/progress prematurely.
6. Remove membership and wedding root only after successful cleanup; finish or safely remove purge metadata once no longer needed. Do not delete unrelated user accounts, user-owned profile media or other wedding data.

No database backups initially. Logical recovery is not disaster recovery and cannot recover a physically deleted or corrupted database.

## 14. Data security

| Data | Control |
|---|---|
| Password | Salted password hash; never plaintext |
| Registered / portal session | Digest of random opaque token; cookie never localStorage |
| Recovery token | Digest plus protected short-lived delivery material if required |
| Guest / photographer access | Digest + authenticated encrypted reusable secret while active; separate environment key |
| Guest contact and notes | Wedding-scoped management only |
| Media | Private S3, scoped signing; receipts management only |
| Vendor notes | Wedding-scoped; no persistent restricted provider data |
| Background jobs | Minimal ID references and safe outcomes; no raw credentials |

Do not expose password hashes, token digests, encryption keys, DB/AWS credentials, lease tokens, another guest's private details or unrelated wedding records. Explicit DTO allowlists and schema field selection. Auth and tenant scope enforced in APIs, server reads, worker handlers and aggregations. Validate ownership of every relationship. Restrict Atlas access and encrypt transport. Safe logs exclude raw tokens, query strings, credentials, sensitive records and full bodies. Use appropriate CSRF/Origin checks, same-origin secure cookies, rate limiting and input allowlists. No shared cache of private resources. Knowledge of a token confers invitation access in V1; accepted forwarding risk. See [OWASP session handling](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [Amazon S3 presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).

## 15. Validation standards

Use Zod for API/form input validation, Mongoose for field types and conditional constraints, unique MongoDB indexes for authoritative uniqueness, and services for business rules, referential ownership and lifecycle checks. Update paths must not bypass needed validation. Prefer explicit update allowlists, conditional updates and controlled transactions rather than passing raw query operators from the client.

| Field | Proposed validation default |
|---|---|
| User name | 2-100 characters |
| Wedding/event/guest name | 1-150 characters |
| Task title | 1-200 characters |
| Description, note, welcome message | Up to 2,000 characters |
| Slug | Normalized lowercase letters/digits/hyphens; unique |
| Phone | Validate/normalize when possible; guest phone optional |
| Pagination | Default 50, maximum 100 |
| Amount | Positive finite decimal INR with two decimal places |
| Map latitude / longitude | -90 to 90 / -180 to 180 |
| Event time | End after start; deadline not after start |
| Gallery image | JPEG/PNG/WebP, max 10 MB and total quota 2,000 |
| Expense bill | Image or PDF, max 10 MB |

Text-length, row limits, API rate limits, max decoded image dimensions, lease/retry timings, and token and export settings are implementation recommendations. Existing approved hard upload/session/retention limits remain unchanged.

## 16. Schema maintenance and development

Use one repository; models, repositories and services belong to relevant modules. Shared database connection, type validation and transaction helpers may be placed in common libraries. Reuse connections per process. For example:

```text
src/
  lib/database/
    connection.ts
    transaction.ts
    database.config.ts
  modules/
    authentication/
      models/user.model.ts
      models/session.model.ts
      models/recovery-token.model.ts
      authentication.service.ts
      authentication.repository.ts
      authentication.schema.ts
    wedding/
      wedding.model.ts
      wedding.service.ts
      wedding.repository.ts
    guests/
    events/
    tasks/
    expenses/
    gallery/
  jobs/
    job.model.ts
    job.repository.ts
    handlers/
  migrations/
worker/
```

Model = schema; repository = persistence and tenant-scoped queries; service = business rules/authorization; Zod schema = validated input; DTO = safe output. Schema change strategy: optional additive fields, backfill, deploy compatible logic, add indexes/constraints, then remove obsolete fields only when safe. No uncontrolled destructive migrations; no backups initially. Development and staging seed fictional accounts, wedding, managers, guests, allocation, tasks and expenses; production seed only intended application templates.

Recommended manual database verification: test duplicate registration/membership and admin slot limits; latest login wins; two synthetic tenants cannot cross-reference; repeated allocation preserves RSVP; concurrency near photo cap; guest and photographer revoked mid-upload; retry/reconciliation of worker jobs; archive/restore/purge. These checks have not yet been run. Automated testing is deferred in V1.

## 17. Final decisions, assumptions and remaining work

| Design decision | Approved baseline |
|---|---|
| Database / ODM | MongoDB Atlas and Mongoose |
| Tenancy | Shared records with explicit weddingId and server-side scope |
| Environments | Three databases on one initial cluster |
| Collection count | 25, including additional portal_sessions |
| Admins | Two slots; one active membership per user |
| Registered session | Unique userId, latest login wins |
| External sessions | Scoped temporary sessions, proposed eight-hour lifetime accepted as design default |
| RSVP | One attendance record per guest/event |
| Family-manager removal | Preserve tasks, unassign applicable tasks |
| Event deletion | Preserve/detach expenses and tasks; resolve gallery albums |
| Event drafts | Template ceremonies may be unscheduled |
| Expense categories / money | Predefined and custom labels; Decimal128 |
| Videos | One enabled live per event, multiple recordings |
| Account cleanup | Preserve account and user profile media |
| Wedding export | Structured JSON plus CSV and ZIP as appropriate |
| Concurrency | Transactions and wedding-level coordination for important writes |
| Operational cleanup | Delete active storage before expiring associated metadata |
| Dashboard | Query-time aggregation |
| Storage and worker | Private S3; MongoDB durable jobs |
| Dates | UTC instants and local date-only values |
| Retention | One-year archive; 30-day recoverable manual delete |
| Backups / tests | Deferred |

### 17.1 Implementation clarifications and open details

For internal consistency this version makes explicit optional encrypted delivery material for expiring recovery tokens; active-only encrypted reusable invitation secrets that can be erased on revocation; import row keys for retry-safe commits; external access version binding for uploads/exports; and consistent user/wedding media scopes. These are implementation refinements of approved behavior, not extra modules. Final details in LLD include safe token key management, email change/recovery policies, import limits, job leasing and retention, reminder schedules, ZIP limits, image dimensions, exact Mongoose validators and indexes, access control, API schemas, signed URL expiry, account profile media access, deployment plans, query and load measurements.

The product baseline has no professional organizer workflow or vendor booking, and no separate organizer finalization state is modeled. If the earlier admin-only organizer-finalization idea is intended as a new shortlist action later, explicitly define its scope and permissions before adding a field or collection. This does not alter the current approved read/contact-only vendor discovery module.

Known V1 trade-offs: no automated tests or backups, common Atlas cluster, single EC2 host, basic logs, no guaranteed performance, guest bearer-link forwarding, and inability to recall previously downloaded photos or YouTube links. Proposed workload targets from HLD are not validated capacity or caps: 100 sample weddings, up to 1,000 guests each, 20 events/managers, 200 tasks and 500 expenses per sample; 50-100 active users and 10 concurrent photo uploads. Worst-case 20 GB original photos per wedding; 2 TB for 100 fully used galleries, before derivatives. Use synthetic data while safeguards are absent.

## 18. Project progress and source references

| Phase | Status |
|---|---|
| Product ideation | Completed |
| PRD | Approved |
| HLD | Approved |
| Database design | Approved, design baseline |
| Low-Level Design | Next |
| API design | Upcoming |
| UI/UX design | Upcoming |
| Development planning | Upcoming |
| Implementation and deployment | Upcoming |

This design is not a database implementation, migration, security audit, load test or production deployment. Next: low-level design of session, invitation, attendance, upload, job and lifecycle flows, then API contracts and implementation planning.

Requirements: [Make My Marriage PRD v1.0](https://chatgpt.com/library?file_id=libfile_fde3_f-639603fe952481919e04a76c19d42ea9_2ebe8a0c947c819181eba6741aeef25b&account_id=personal), [Make My Marriage HLD v1.0](https://chatgpt.com/library?file_id=libfile_fde3_f-35871aeea4f881919329451a12022129_2ebe8a0c947c819181eba6741aeef25b&account_id=personal), and approved database design discussion. Technical source links appear in the applicable sections. Confirm current provider guidance during implementation.
