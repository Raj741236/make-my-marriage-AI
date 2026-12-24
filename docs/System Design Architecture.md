# Make My Marriage
High-Level System Design (HLD)

| Document control | Details |
|---|---|
| Version | 1.0 |
| Date | 22 December 2026 |
| Product owner | Rajashekar A S |
| Design status | V1 architecture baseline; proposed implementation details are labeled |
| Product | Responsive Indian wedding planning and collaboration web application |
| Requirements baseline | Make My Marriage PRD v1.0, 21 December 2026, plus subsequent approved architecture decisions |

## Executive summary

Build Make My Marriage as a modular monolith: a single full-stack Next.js application using TypeScript, backed by MongoDB Atlas, with a separately running Node.js background worker from the same repository. Host both on a single AWS EC2 instance behind Nginx, with private Amazon S3 media storage and Amazon SES email delivery. Use Google Places API (New) for vendor discovery and YouTube for event playback. The design supports three portals, four user roles and all 16 approved product modules without microservices, a separate Express API, or real-time infrastructure.

V1 deliberately prioritizes learning, clear business boundaries, security and low operational complexity. It is not intended to offer an availability SLA, guaranteed email delivery, measured scalability or disaster recovery. Automated tests, database backups, advanced observability and multiple-device login are explicitly deferred. Use fictional weddings and synthetic personal data while those safeguards are absent.

### Contents

1. Design goals, scope and decisions
2. System context and high-level architecture
3. Functional module boundaries
4. Application architecture and repository
5. Identity, authorization and access security
6. Workspace lifecycle and retention
7. Data architecture and consistency
8. API, frontend and dashboard design
9. Guest, invitation and RSVP workflows
10. Media architecture
11. Background jobs and email delivery
12. External integrations
13. AWS infrastructure and CI/CD
14. Non-functional design and operating limits
15. Failure handling, logging and security controls
16. Delivery roadmap and scope traceability
17. Deferred decisions, risks and change control

## 1. Design goals, scope and decisions

### 1.1 Goals and constraints

- One shared workspace per wedding, with the bride and groom as administrators and approved family members as managers. One registered user may belong to at most one wedding.
- Responsive browser experience for the management, guest and photographer portals; accountless guests and photographers use scoped links.
- Protect wedding data by default: authorization and tenant scoping on the server; no private files in public storage; public content explicitly designated by members.
- Keep multiple regional ceremonies, tasks, guest allocation, RSVPs, expenses, vendor shortlists, invitations, reminders, website publishing, videos, gallery and lifecycle in one coherent application.
- Use a modular monolith, not distributed services. Deploy one web container and one worker on one EC2 host; shared Atlas database per environment.
- Learn full-stack TypeScript, REST contracts, MongoDB data modeling, cloud object storage, secure sessions, durable background work and AWS delivery.

No monetization, vendor booking/payment or vendor accounts, accommodation or transport management, native apps, professional organizer role, messaging channels beyond email and shareable links, custom reminder copy, notification history, predefined task checklist, AI features, complex invitation builder or budget cap is included.

### 1.2 Architecture decisions (ADR summary)

| ID | Decision | Rationale / trade-off |
|---|---|---|
| ADR-01 | Modular monolith; full-stack Next.js App Router and Route Handlers on Node.js | One deployable web application and clear domain modules; no separate Express backend. |
| ADR-02 | TypeScript; React, Tailwind CSS, shadcn/ui; TanStack Query, React Hook Form, Zod, optional Zustand | Consistent types, forms and request/refetch; avoid unnecessary global state. |
| ADR-03 | MongoDB Atlas and Mongoose; shared collections with weddingId; one database per environment on one cluster initially | Low operational overhead; enforce tenant isolation in code; shared cluster has shared failure domain. |
| ADR-04 | Custom, database-backed opaque sessions; one active session per user; latest login wins | Server revocation and simple sign-in; 7-day idle and 30-day absolute maximum. |
| ADR-05 | One domain and separate paths per portal; secure individual guest links and photographer upload links | No account burden; forwarded links confer access until restricted or revoked. |
| ADR-06 | Private Amazon S3 with presigned uploads/downloads; original media and thumbnails | Avoid proxying large files through the application; short-lived signed data-plane grants. |
| ADR-07 | MongoDB job collection and a separate Node.js worker container on same host | Persist reminders, processing and cleanup across restarts; no Redis/SQS initially. |
| ADR-08 | SES, Google Places API (New), Google Maps and YouTube integrations | Use managed email and external discovery/playback; availability and usage limits remain provider-dependent. |
| ADR-09 | EC2, Docker Compose, Nginx, ECR, GitHub Actions; production manual approval | Practical cloud deployment; subject to host failure and deployments causing downtime. |
| ADR-10 | Basic console logs and Docker rotation; no automated testing or managed backups in V1 | Learning scope; manual verification and synthetic data only; no DR or verified performance claim. |

### 1.3 Updates to original PRD

The PRD remains the functional baseline. This HLD resolves its open technical decisions: guests can view/download wedding-wide gallery photographs, while their private ceremony itinerary, RSVP, videos and guest upload album allocation remain event-scoped. Unpublishing a public website alone leaves valid invitation access intact. Archive disables all guest and photographer access and is read-only to registered members; completion remains editable. The confirmed lifecycle, upload limits and idle/absolute session limits apply.

The decision to defer automated test suites and database backups supersedes the PRD's proposed automated verification and backup/restoration expectations for V1. Manual acceptance checks remain recommended; the functional requirements and negative authorization expectations are not removed. There is no self-service account deletion in V1. The earlier provisional 5,000-photo target is replaced with the approved limit of 2,000.

## 2. System context and high-level architecture

The platform exposes one web domain over HTTPS. Nginx is the sole public application ingress and proxies requests to Next.js. The application performs authentication, authorization, validation and business operations. The worker is not publicly reachable; it polls durable jobs and calls shared domain services. Atlas stores business records and jobs. S3 stores bytes, not wedding lists or business state. Browser-to-S3 traffic is limited to presigned operations approved by the backend.

**Figure 1. Container and external-system architecture**

```mermaid
flowchart TB
    U["Browser: admins, managers, guests, photographers"] -->|HTTPS| N
    subgraph H["AWS EC2: one host, Docker Compose"]
      N["Nginx: reverse proxy / TLS"] --> W["Next.js: React UI + REST APIs + domain services"]
      J["Node.js worker: jobs + shared services"]
    end
    W <-->|Queries and jobs| D["MongoDB Atlas: database + job queue"]
    J <-->|Claim/update jobs| D
    W -->|Sign and authorize| S["Amazon S3: private media"]
    J -->|Validate / thumbnails / cleanup| S
    U <-->|Time-limited signed media requests| S
    J -->|Email| E["Amazon SES"]
    W -->|Search and details| G["Google Places / Maps"]
    U -->|Playback| Y["YouTube"]
```

This uses a production-style reverse proxy rather than exposing the Next.js port directly, consistent with [Next.js self-hosting guidance](https://nextjs.org/docs/app/guides/self-hosting). The two app processes are separate runtime containers, not independent business microservices. They share one codebase, model definitions and service contracts, and can be built from the same immutable revision.

| Runtime component | Main responsibility | Communication |
|---|---|---|
| Browser | Responsive pages, forms, maps, media playback, direct authorized uploads | HTTPS to domain; signed S3 requests; approved provider embeds |
| Nginx | TLS termination, routing, request limits, basic throttling | Private Docker network to Next.js |
| Next.js web container | Rendering, APIs, sessions, access gates, validation, domain services | Atlas, AWS SDK, Places API; enqueue jobs |
| Worker container | Scheduled and asynchronous jobs, validation, thumbnail/ZIP generation, cleanup and email | Atlas job queue and services; S3; SES |
| Atlas | Accounts, membership, domain records, media metadata, jobs | Restricted network and per-environment DB credentials |
| S3 | Private objects, temporary staging files, thumbnails, bills and ZIP files | IAM-authorized server operations; presigned browser access |
| SES / Google / YouTube | Email, vendor data and embedded video playback | Provider-specific credentials, quotas and fallbacks |

## 3. Functional module boundaries

Each module owns its business logic and calls other domains through explicit services rather than accessing another module's storage directly. The following mapping retains all 16 modules from PRD v1.0.

| Module | Owner responsibilities | Primary dependencies |
|---|---|---|
| M01 Authentication | Registration, login, single session, password recovery/change, profile | Users, sessions, recovery tokens, SES jobs |
| M02 Wedding workspace | Shared wedding details, partner invitation, lifecycle, one membership | Membership, invitations, lifecycle jobs |
| M03 Family management | Invite, approve, cancel and remove managers; collaborator list | Identity, membership, email jobs |
| M04 Dashboard | Current aggregated event, guest, task and expense totals; four quick actions | Read-only domain queries |
| M05 Events | Regional ceremony templates, editable/custom ceremonies, calendar, venue, dress code, banner | Guests/allocations, tasks, expenses, albums, reminders, video |
| M06 Task planner | Assignment, priority, due date, status, filtering; derived overdue | Membership, events, dashboard |
| M07 Guest management | Individual and family groups, import/export, duplicates, bulk event allocation | Guest, family group, event attendance |
| M08 Invitations | Standard design and preview, individualized links, distribution, tracking | Guests, events, link service, job queue |
| M09 RSVP | Per-event deadline; guest and member responses; attendance aggregates | Guest allocation, events, invitation entitlement |
| M10 Expenses | Common INR ledger, categories, optional bills and event/vendor reference, CSV | Events, saved vendors, private object service |
| M11 Vendor discovery | Places/Maps search; contacts; favourites, notes and shortlist | Google provider, saved Place IDs |
| M12 Wedding website | Template settings, preview, publish/edit/unpublish; public/private separation | Workspace, events, media, guest access |
| M13 Email and reminders | Fixed templates, enable/disable, scheduled and manual dispatch | Queue, SES, guest and event eligibility |
| M14 Video | Validate/store event YouTube Live and recorded video references | Events, guest entitlement, YouTube |
| M15 Gallery | Albums, uploaded originals, thumbnails, uploader, viewing and downloads | S3, worker, scoped links, events |
| M16 Settings and data | Account/workspace settings, CSV and wedding export, admin lifecycle | All scoped read services, cleanup job |

## 4. Application architecture and repository

### 4.1 Layered modular design

The API boundary translates HTTP to typed commands and queries. Authorization and domain rules are enforced in the service layer so that server-rendered data paths and worker jobs cannot bypass them. The repository layer builds persistence queries and indexes; it never trusts a caller-supplied weddingId without validated context. A server-only integration layer wraps AWS and Google SDK calls. Shared utilities provide error codes, validation, dates, logging and configuration.

| Layer | Responsibilities | Example: create event |
|---|---|---|
| UI / presentation | Server layouts and pages; interactive Client Components | Event form with RHF and Zod |
| Route Handler / server adapter | Parse body, query and request identity; return status | POST /api/v1/events |
| Auth and policy | Validate session/link, membership, role, workspace state | Only active/completed workspace member may write |
| Domain service | Apply business rules and coordinate dependencies | Validate time range, date, venue, associations |
| Repository | Scope every query, perform DB update/transaction | Insert event for resolved weddingId |
| External adapter | Side effects via queue or authorized provider operations | Pending reminder updates, media association |

Server Components may read through the same server-side secured services directly; they should not make a redundant HTTP request to their own Route Handler. Client Components use same-origin APIs. Keep database drivers, session logic, credentials and provider SDKs out of client bundles. See [Next.js server/front-end integration guidance](https://nextjs.org/docs/app/guides/backend-for-frontend).

### 4.2 Repository concept (proposed organization)

```text
make-my-marriage/
  app/
    (public)/             # landing, login, public wedding website
    (management)/         # dashboard, planning and settings
    (guest)/              # invitation exchange and guest portal
    (photographer)/       # secure upload exchange and portal
    api/v1/               # REST Route Handlers
  src/
    modules/              # domain services, schemas, repositories
    auth/                 # session/link resolution and policies
    integrations/         # Atlas, S3, SES, Google adapters
    jobs/                 # job types, claim/lease, handlers
    components/           # reusable UI
    lib/                  # errors, config, logging, dates
  worker/                 # Node.js worker entry point
  infra/                  # Dockerfiles, compose, Nginx configuration
  docs/                   # PRD, HLD, API and later LLD
  .github/workflows/       # build and deployment pipeline
```

Use one Git repository and one package manager/lockfile. Choose and pin compatible stable Next.js, Node.js LTS, TypeScript, Mongoose, Sharp and UI package versions when scaffolding. The web and worker builds must use the same model and job contract versions. Exact file layout and package versions belong to implementation, not this HLD.

### 4.3 Page and portal routes (illustrative)

| Path | Portal | Identity needed |
|---|---|---|
| /, /login, /register, /forgot-password | Public / account | No; account operations validate input |
| /dashboard, /dashboard/events, /dashboard/guests, /dashboard/expenses | Management | Registered session + approved membership |
| /dashboard/settings, /dashboard/vendors, /dashboard/gallery | Management | Registered session + permitted role |
| /wedding/:slug | Published public website | Public designated content only |
| /invitation/:token | Guest link entry | Valid personal invitation (then redirect to clean path) |
| /guest/:grantId | Guest portal | Scoped guest session and current link entitlement |
| /photographer/:token | Photographer link entry | Scoped valid upload link; redirect to clean path |
| /upload/:grantId | Photographer portal | Scoped upload grant only |
| /api/v1/... | REST API | Route-specific policy |

The paths are logical proposals; final route naming will be defined in the API/LLD. Slugs and grant IDs are identifiers, not authorization credentials. Public and accountless paths must never expose management data merely because a route parameter is known.

## 5. Identity, authorization and access security

### 5.1 Identity and role matrix

| Operation | Admin | Approved manager | Invited guest | Photographer |
|---|---|---|---|---|
| Manage wedding details, events, tasks, expenses, website and vendor shortlist | Yes | Yes | No | No |
| Invite/approve/remove family managers; invite partner admin | Yes | No | No | No |
| Complete, archive, unarchive, start deletion or restore | Yes | No | No | No |
| Manage guests, invitations, RSVP on behalf and reminders | Yes | Yes | Own response only | No |
| Assigned private ceremonies/YouTube playback | All | All | Assigned events only | No |
| View/download wedding-wide gallery while eligible | Yes | Yes | Yes | No |
| Upload to a permitted album | Yes | Yes | Permitted event/general albums | Authorized albums only |
| Moderate photos; export wedding data | Yes | Yes | No | No |
| Read archived workspace; export via non-mutating read flow | Yes | Yes | No | No |
| Publicly designated website content (published only) | Yes | Yes | Yes | Yes |

An active session does not imply membership. Approved managers are operationally equivalent to admins except for membership, partner invitation and lifecycle authority. At most two admins; the creator invites the partner, and neither can remove the other. Membership is unique per user; one-time email-bound membership invite plus explicit admin approval for managers. No registration/login email verification is required; verify possession of the secure invitation, not a self-declared email alone. Do not grant pending requests access. Reject concurrent attempts to add a third admin or join another wedding atomically. Manager removal immediately denies workspace access on the next authorized operation.

### 5.2 Registered authentication and one active session

Use normalized unique email and a salted Argon2id password hash; tune cost against the deployment host. Never store passwords in logs or records. Use cryptographically random opaque session tokens in Secure, HttpOnly, SameSite cookies. Store only a digest of the session token in the session record. A database session is the authoritative credential, not a JWT. Account registration does not require verification; password reset requires a short-lived, single-use token sent to the account email. Use non-enumerating responses for account recovery and throttling for login/reset.

**Figure 2. Latest-login-wins session policy**

```mermaid
flowchart TB
    A["Laptop login: valid credentials"] --> S["Atomic upsert: one session per user"]
    S --> D["MongoDB session: token digest A"]
    B["Mobile login: valid credentials"] --> R["Replace current session atomically"]
    D --> R
    R --> E["MongoDB session: token digest B"]
    E --> M["Mobile: valid"]
    E --> L["Laptop: next protected request fails; login redirect"]
```

- On login, verify password and atomically replace the single session record selected by unique userId. Set a new token cookie; previous digest ceases to match immediately. Two overlapping logins still leave only one valid session.
- For every protected request, look up the digest, validate last activity and created-at expiry, then resolve the current user and membership. Reject if 7 days inactive or 30 days since creation, whichever arrives first. Refresh activity without extending absolute expiry and avoid stale requests modifying a replacement session (conditional digest/version filter).
- Logout removes the matching active session and clears its cookie; a stale device cannot log out a newer session. Password reset/change invalidates the old session as appropriate; re-authenticate for destructive workspace deletion.
- Set cookie lifetime no longer than the server's absolute deadline; server checks enforce both deadlines. A TTL index can eventually remove expired session documents, not replace expiry checks. The previous device is rejected on its next protected request, not forcibly pushed off the screen; no WebSockets, device tracking or device management.
- OWASP recommends secure [session handling](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [password hashing](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Seven-day inactivity is a usability-oriented design choice, not a general security recommendation. Re-authenticate for destructive actions; adjust when real data is used.

### 5.3 Guest, photographer and membership invitation links

| Credential | Purpose | Lifetime / controls |
|---|---|---|
| Partner / family invite | Join the intended workspace and role | One-time consumption, cancel/resend and expiry; suggested 7 days, exact TTL in LLD |
| Guest invitation | Individual guest identity, permitted event info/RSVP, gallery | Valid until revoked or workspace retention ends; no PIN/account; revoked on guest removal |
| Photographer invitation | Upload only to specifically authorized albums | Until manually revoked; deny when archived, deleted or otherwise disabled |
| Reset token | Change account password | One-time, short-lived; suggested 15-30 minutes |
| Presigned S3 URL | Specific media operation, not portal authentication | Short lifetime; proposed 5 minutes, selected at authorization |

Use high-entropy random tokens and store a keyed/digest lookup representation. To support re-copying and resending a stable guest or photographer link, keep the reusable token encrypted at rest with a server-held key separate from the DB; authorize decryption only for management share or email rendering. Alternatively rotate on regenerate. A one-way digest alone cannot recover the original link. Do not store or log plaintext token URLs, including job payload logs. Proposed key management: authenticated encryption, environment-scoped secrets, documented rotation and migration in LLD.

Token-entry routes validate the credential, establish a narrowly scoped short-lived portal grant cookie, then redirect to a token-free route. Bind the grant to the exact invite, guest/photographer, wedding, grant ID and token version. Recheck current entitlement, revocation, deletion, archival and access switches on every protected request. Guest links can be used on more than one device; registered single-session restriction does not apply to them. Use separate cookie names/path scopes and avoid mixing guest or photographer identity with management sessions. A forwarded link gives its holder the invited guest's access, including the whole eligible gallery; no independent recipient verification. Link revocation stops further authorized operations, not files already downloaded or signed URLs still within their short validity.

### 5.4 Cross-cutting security

- Deny by default. Resolve tenant, actor, role, workspace state and resource entitlement from authenticated server records; then scope all reads/writes to that tenant. Verify related IDs belong to the same wedding.
- Use secure same-origin cookies, Origin/CSRF checks for state-changing requests, rate limits on auth, link access, provider search, email and media signing; never mutate via GET.
- Validate all untrusted input with Zod and explicit allowlists. Reject unsafe operator injection, disallow arbitrary file paths and arbitrary remote URL fetches. Escape user content; sanitize any supported rich text. Restrict CSP, frame sources and upload CORS to applicable domain/provider origins. Use a restrictive referrer policy on token-entry routes; clean URLs before loading external resources; use an appropriate origin-only policy on YouTube player pages.
- No shared caching of private pages, guest API data or signed URL responses; prevent search indexing of private routes. Do not treat robots directives as access control. Do not put emails, RSVP details, passwords, raw links, tokens or signed URLs in logs.
- Allow admin password confirmation and notify both admins on deletion. Preserve basic operational status records and access-control events internally without a user-facing notification-history screen.

## 6. Workspace lifecycle and retention

The lifecycle separates editable wedding states from read-only archival and recoverable deletion. All lifecycle transitions are admin-only except automatic retention enforcement.

**Figure 3. Workspace states and hard-deletion policy**

```mermaid
flowchart TB
    AC["Active: editable"] -->|Mark completed| CO["Completed: editable"]
    AC -->|Archive| AR["Archived: read-only; external access disabled"]
    CO -->|Archive| AR
    AR -->|Unarchive: previous state| RE["Active or Completed"]
    RE -->|Explicitly re-enable eligible links| GA["External link access enabled"]
    AC -->|Admin starts deletion| PD["Pending deletion: access revoked"]
    CO --> PD
    AR --> PD
    PD -->|Recover within 30 days| PR["Previous state: Active, Completed or Archived"]
    PD -->|30 days elapsed| PG["Purging: access remains denied"]
    AR -->|1 year elapsed| PG
    PG --> DE["Permanently deleted"]
```

| State | Registered members | Public site / guest / photographer | Lifecycle and jobs |
|---|---|---|---|
| Active | Editable except role restrictions | Public if published; eligible links active | Normal jobs and reminders |
| Completed | Editable; post-wedding uploads and exports | Same access as active, subject to entitlement | Reminders use current eligibility |
| Archived | Read-only; permitted reads and exports | All guest/photographer access denied; propose unpublish public site | Stop external jobs; archive expiry jobs only |
| Pending deletion | Normal wedding access revoked; admins see recovery-only control | Denied | Save previous state and deletion deadline; cleanup at deadline |
| Purging / deleted | Denied; deletion status only if needed | Denied | Retry failed cleanup; release membership only after successful purge |

Admin-only archive records the prior editable state, archival instant and retention deadline (one calendar year from archival, using a defined timezone rule). Unarchive before expiry restores the previous Active/Completed state, cancels the current archival deadline and leaves external access disabled. Admin explicitly re-enables eligible external links; revoked links stay revoked. Proposed: keep public site unpublished until a member explicitly republishes it. A later archive starts a fresh retention period; retain an internal archive version so old scheduled jobs cannot act on a reopened wedding.

Manual deletion is initiated by either admin after password confirmation, with a visible warning and both admins notified (if both exist). Revoke all access immediately; both admins retain a narrow authenticated recovery action through the 30-day grace period. Restore the recorded pre-deletion state, including Archived if that was the prior state; never resurrect revoked links or automatically reopen external access. If a restored archived workspace has already exceeded its original retention deadline, archive expiry takes precedence and the workflow must clearly explain that outcome. An archive may not be recovered after its one-year expiry: automatic purge at expiry does not add a new 30-day grace period. Propose archive warning emails 30 and 7 days before expiry; exact schedule is a recommended default.

Use server-enforced deadlines even if the cleanup worker is delayed. Do not rely on TTL to delete a workspace because related documents and S3 objects need coordinated cleanup. Queue idempotent, resumable purge work; first transition to Purging under a conditional state/version check. Deny access, cancel obsolete jobs, delete S3 objects including staging, thumbnails, bills, ZIPs and public assets, then delete wedding-scoped records, reversible links and memberships. Keep minimal non-sensitive purge status only until successful completion; repeated jobs must not delete records of another wedding. If S3 object versioning is enabled, remove retained versions consistent with the chosen policy. User accounts and profiles are separate from a workspace and are not automatically deleted; self-service account deletion is excluded for V1.

## 7. Data architecture and consistency

### 7.1 Database topology

Use one managed MongoDB Atlas cluster initially, with one primary application database per environment (e.g., mmm_dev, mmm_stage, mmm_prod), separate restricted DB users, separate configuration and no cross-environment data access. A single cluster reduces cost and setup but is a shared operational dependency; stage is deployed on demand. For real production, consider a dedicated cluster and backups. Use Mongoose for validated models and a reused connection pool per process on the Node.js runtime. Connect with encrypted transport, narrow network access and scoped DB credentials. Never expose Atlas connection details to the browser.

Tenant isolation is logical, not separate physical databases per wedding. All wedding-owned records include weddingId, and each operation derives it from server-resolved membership or token entitlement. Global users, ceremony templates and sessions are separate from tenant data; they still require access policies. Use explicit ObjectId references and same-wedding validation; do not embed unbounded guest/event/photos lists in one wedding document. No schema-per-wedding, sharding or database microservices initially.

### 7.2 Logical entity groups (not final physical schemas)

| Logical collection / group | Relationships and essential content |
|---|---|
| users; sessions; recovery_tokens | Unique normalized user email, password hash, profile; one session per user; digest, createdAt, lastActivityAt, expiresAt; expiring recovery token digests |
| weddings; memberships; member_invites | Wedding configuration/state/version/deadlines; user-to-wedding role; unique membership per user; partner/manager invitation and approval status |
| ceremony_templates; events | Global template definitions; wedding event date, timezone, status, banner, RSVP deadline, venue, dress code |
| tasks | weddingId, eventId optional, title, assignee membership, due date, priority/status |
| guests; family_groups | Individual guest, optional family group, categorization, contact, notes; family is not an account |
| event_attendance | weddingId, guestId, eventId, current RSVP (pending/accepted/declined), response source/time; one row per allocation |
| guest_invites; photographer_grants | Subject or allowed albums, token digest/encrypted reusable secret, token version, revocation/enablement, invite tracking |
| expenses; saved_vendors | Common INR expense record, category, optional event/vendor, receipt reference; shortlist Place ID and application-owned notes |
| website_settings; event_videos | Template + public designation and publish state; event-scoped YouTube video ID/type |
| reminder_rules; jobs | Target and timing, enabled/version; scheduled durable job/lease/idempotency and outcome |
| albums; media; upload_reservations; exports | Wedding/event album, original and thumbnail keys, uploader and validation state; quota reservation; temporary ZIP/export metadata |

Exact document fields, validation ranges, indexes and migration scripts will be specified in database design/LLD. A compound unique attendance key means assignment and current RSVP share one authoritative record (avoid parallel duplicative response tables).

### 7.3 Critical indexes and consistency strategy (proposed)

| Collection / query | Index or constraint | Purpose |
|---|---|---|
| users | Unique normalizedEmail | Prevent duplicate registration |
| sessions | Unique userId; unique tokenDigest; TTL expiresAt | One active session, fast lookup and cleanup |
| memberships | Unique userId; weddingId + role | One workspace per account, collaborators |
| events | weddingId + startAt | Calendar and upcoming events |
| event_attendance | Unique weddingId + guestId + eventId; weddingId + eventId + response | Prevent duplicate RSVP/allocation; guest/event totals |
| guests | weddingId + normalized search fields; family group | Query guest list and duplicate candidates (not globally unique email) |
| tasks / expenses | weddingId + relevant status/date/category fields | Filtering and dashboard aggregation |
| invites / grants | Unique token digest; weddingId + subject/album | Resolve tokens securely and revoke scope |
| jobs | Unique idempotencyKey; status + nextRunAt; lease expiry | Claim ready jobs and recover abandoned leases |
| media / reservations | weddingId + albumId + createdAt; unique object key | Gallery pagination, safe upload identity and quota |

MongoDB TTL cleanup is asynchronous, as described in [MongoDB TTL indexes](https://www.mongodb.com/docs/manual/core/index-ttl/); verify expiry in application code. Prefer atomic conditional single-document updates, unique indexes and bounded transactions where cross-document invariants require atomicity (membership creation, two-admin cap, quota reservation, state transition and job enqueue). DB transactions do not include SES or S3; use staged state changes and compensating cleanup.

To prevent silent concurrent overwrites, use version or updatedAt conditional updates for sensitive edits and return a conflict if stale. Use transactionally guarded quota counters for accepted + reserved gallery photos. Reconcile quota after failures and deletions using an idempotent repair task. For expense amounts, represent monetary values exactly (integer paise or Decimal128, not binary floating point arithmetic). Store actual instants in UTC, display/schedule in Asia/Kolkata by default, retain timezone for date/time semantics and validate end time after start.

## 8. API, frontend and dashboard design

### 8.1 API conventions

Use REST Route Handlers under /api/v1 on the Node.js runtime. JSON for normal control-plane requests; direct S3 transfer for files. Zod validates route inputs and form schemas; server validation is authoritative. Design response envelopes with data and optional pagination metadata on success, and error code, safe message and request ID on failure. Do not return stack traces. Use HTTP 400/422 for invalid data, 401 unauthenticated, 403 unauthorized where disclosure is safe, 404 for absent/unexposed resources, 409 conflict, 429 throttled, 503 transient dependency outage. Use OpenAPI documentation and examples with dummy IDs only; exact schemas, response contracts and endpoints belong to API specification.

| Endpoint family (illustrative) | Representative operations |
|---|---|
| /api/v1/auth | POST register, login, logout, forgot/reset/change password; GET session/profile |
| /api/v1/wedding and /members | GET/PATCH details; POST partner/family invite, approval, archive/recover/delete actions |
| /api/v1/events and /tasks | CRUD, list, calendar filter, template selection, assignments |
| /api/v1/guests and /attendance | Guest CRUD, import preview/commit, export, bulk allocation, manual RSVP |
| /api/v1/invitations and /guest | Generate/share/revoke/resend; get own portal; update own event RSVP |
| /api/v1/expenses and /vendors | Expense filters/CSV, receipt upload; Places search/details, shortlist |
| /api/v1/website, /reminders, /videos | Preview/publish/unpublish; schedules/send; event media references |
| /api/v1/albums, /media, /photographer | Album CRUD, upload reservation/confirm, download authorization, ZIP jobs |
| /api/v1/dashboard and /exports | Summary read; wedding export request/status/download |

Scope every endpoint; explicit management, guest and photographer actions prevent privilege blending. Use page-based pagination with stable sorting and maximum page size (proposed 50 default, 100 maximum); filters and sorts are allowlisted. For large galleries consider cursor pagination later. Use a request deduplication key for operations such as bulk import commit, send request and ZIP generation. An idempotent guest RSVP update replaces the current response without inserting duplicates. Return 202 + job ID for long-running asynchronous tasks and poll a protected status endpoint; never block until SES or ZIP creation finishes.

### 8.2 Frontend and server-state strategy

Use Next.js Server Components for layouts and initial authorized reads; Client Components for interactive forms, tables, calendars, maps and uploads. React Hook Form manages forms; Zod handles schema checks at both boundaries. Tailwind and shadcn/ui create a responsive, accessible design. Use TanStack Query for client-side fetching, loading/error states, mutation invalidation and refetching; URL query parameters for pagination and filters. React local state for modal/form interaction; Zustand only when genuine cross-component client state is needed. Auth derives from server-validated cookies, never local storage. Do not reuse private client cache when identity changes; clear/invalidate relevant query keys on logout, member removal or new login. No WebSockets or live presence; refresh on mutation, navigation, focus and bounded job/RSVP polling where needed.

### 8.3 Dashboard aggregates

Compute initial summaries from tenant-scoped MongoDB aggregation and indexed queries; do not maintain separate mutable counters unless required by a consistency invariant. Show wedding countdown, ceremony count and upcoming events, task totals and completion %, expense totals and breakdown/recent expenses, unique guest/invitation and event-level attendance. Four quick actions: add guest, event, expense and task. No recently updated activity feed, separate deadlines section, predefined task checklist or budget cap.

Proposed mixed-response dashboard rule: keep unique guest totals separate from per-event confirmed/declined/pending counts; for unique guest response completion use no response, partially responded, all responded, and separately show any-accepted/all-declined indicators. A guest with no event assignments appears as not allocated, not pending. Do not sum ceremony attendance as unique people. Task completion = completed / total (0% for empty); overdue = incomplete and due date passed. Expense sum excludes removed records; use exact INR arithmetic. Final labels and formulas to confirm in UI/LLD.

## 9. Guest, invitation and RSVP workflows

### 9.1 Guest import, allocation and exports

Admins/managers add an individual or family group; every family member remains an individual guest with separate invitation link and RSVP. Import Excel/CSV in two phases: parse a capped file, normalize and validate rows, show invalid/duplicate candidates and mapped columns, then commit chosen valid records with an import request ID. Proposed duplicate matching uses normalized email plus name or name/phone within wedding, not unique email alone (family members may share a contact address). Do not silently merge; user resolves conflicts. Enforce bounded file/row limits in LLD, not unbounded workbook parsing. Bulk allocation checks all guest/event IDs in the same wedding and upserts unique attendance rows.

Exports are authorized reads: guest list CSV, expense CSV, and proposed full wedding structured JSON with safe metadata (not credential hashes, encryption keys, tokens or raw signed URLs). Keep media download separate. Stream modest CSV/JSON; queue large exports and provide private time-limited downloads. Escape spreadsheet formula-leading input for CSV exports; handle UTF-8 and INR/ISO date formats. Archived members may export read-only data; no guest exports or management access by guests.

### 9.2 Invitation and RSVP sequence

1. Member selects guest(s), event allocations and standard invitation preview. Validate active/completed status and all associations. Generate one cryptographically random guest link for each individual; family sends are a group of individual jobs, not a shared family login.
2. Member copies link or requests email delivery. Record invitation state and enqueue bounded per-recipient jobs. The worker loads latest guest/event details and reevaluates enabled access and current eligibility before sending a fixed template. Email-less guests use a shareable link only.
3. Guest opens link; token entry resolves the guest grant and redirects to clean route. Backend returns only the guest's private assigned events, public designated content and wedding-wide gallery entitlement; never expose other guest records or their response data.
4. Guest accepts/declines each assigned event before its own RSVP deadline. Authorize link and allocation, check deadline in server time, and atomically update the single attendance record including response source/time. Admin/manager can update on behalf even after deadline when workspace editable.
5. Member sees fresh status through normal requests/refetch. For a pending RSVP reminder, recheck current pending state and event assignment at execution, skip already responded, disabled schedules, canceled events or unavailable links.
6. Guest removal revokes link and removes/marks allocations; event cancellation/edit handles affected reminders and dependent records explicitly. A current grant never preserves access to an event after allocation removal.

Invitation tracking: created, queued/sent (accepted by SES), opened when guest portal access is observed, failure where known and RSVP received. Do not infer actual inbox delivery or human reading from SES API success, link scanners or page access. Track provider delivery/bounce signals only if a verified event integration is configured; no notification-history UI.

## 10. Media architecture

All gallery originals, derivatives, receipt files, couple/venue banners and public template assets use controlled object storage. Keep buckets private; serve public site imagery only through an explicitly published public-media path or short-lived appropriate URLs, never by reusing private gallery URLs. Original photos must be retained; derived thumbnails reduce mobile bandwidth. Use Sharp as the proposed Node image processing library.

**Figure 4. Direct upload, validation and thumbnail workflow**

```mermaid
flowchart TB
    U["Authorized browser"] -->|Request reservation| W["Next.js: policy + quota"]
    W -->|Presigned upload| U
    U -->|Bytes| S["S3: unique staging object"]
    U -->|Confirm upload| W
    W -->|Persist job| Q["Atlas: reservation + media job"]
    Q --> J["Worker: verify bytes, type, dimensions"]
    S --> J
    J -->|Valid| F["S3: server-written original + thumbnail"]
    J -->|Invalid / expired / revoked| X["Reject and cleanup staging; release quota"]
    J -->|Publish validated metadata| D["Atlas: visible photo record"]
    D --> V["Gallery: fresh authorized signed downloads"]
    F --> V
```

### 10.1 Upload and access policies

| Resource | Approved constraints | Policy |
|---|---|---|
| Gallery photograph | JPEG, PNG, WebP; max 10 MB each; max 2,000 per wedding | Count accepted + reserved photos; gallery-wide authorized viewing/downloading |
| Bill/receipt | Image or PDF; max 10 MB each | Management only; linked to expense |
| Event/couple/profile/banner image | Proposed same safe image file formats/size cap | Public-designated image via separate publication path; profile/media scope explicit |
| Photographer | Dedicated upload-only grant; authorized album selection | No browse/download of general gallery or management data |
| Guest | Valid individual link | All wedding photographs view/download; upload to permitted albums, not unassigned private ceremony details |
| ZIP downloads | Proposed bounded selection and temporary retention 24h | Private generated object; same entitlement as photos requested |

The 2,000 and 10 MB limits are approved hard upload restrictions for gallery photos. Theoretical originals per wedding = 20 GB if every photo is 10 MB. Thumbnails, staging, bills, exports and other images add storage; no claim that all photos reach the limit. Implement quota reservation atomically to avoid simultaneous allocations exceeding the count.

### 10.2 Direct upload lifecycle

- Backend checks identity, tenant, role/link, current lifecycle, allowed album and declared size, reserves a slot and issues a short-lived, single-object presigned upload for a random staging key. Prefer presigned POST with size/type conditions; restrict CORS. Actual object bytes/length and file decoding are checked after upload. Signed URLs are scoped capabilities, not access-control replacement; see [Amazon S3 presigned URL documentation](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).
- Browser uploads directly to S3, then confirms using a reservation identifier, not an arbitrary key or path. Verify upload belongs to this reservation, current actor/album permission and actual object metadata. Record job; worker fetches bounded bytes, validates supported content/decoding, size, safe pixel dimensions, and rejects mismatches or malicious/unsupported formats. PDFs limited to management receipts, served as attachments; no executable content or arbitrary HTML.
- Worker publishes only verified bytes into an immutable server-owned final key not writable by the upload URL. This avoids a still-valid staging URL changing an already-approved photo. Publish original metadata after successful validation without manual moderation; generate thumbnail asynchronously with bounded concurrency. Use pending/failed thumbnail placeholders and retry; never return unvalidated staging files. Remove EXIF metadata from derived thumbnails; original downloads can retain original metadata, so disclose that potential privacy exposure.
- Confirm success only once validated/published; expired, archive/deletion-blocked, invalid or abandoned uploads are cleaned up and reservations released. The worker checks current lifecycle and album/link authorization immediately before publishing. Use object metadata + internal uploader subject type and safe display name, never expose contact information to guest viewers. Members can remove photos; invalidation and file cleanup are retriable.

### 10.3 Download and bulk export

On each photo request, resolve current access and exact wedding/resource, then generate a short-lived signed read URL. The gallery loads paginated thumbnails and fetches the original only when viewed/downloaded; no public S3 bucket policy. A signed URL already issued may remain usable until its expiry even after portal revocation; choose a short expiry and do not log it. Users can already have copies of files they downloaded. For multiple selected photos, authorize every selected ID, create durable ZIP job, stream bounded content to a temporary private object, and recheck access at download. Propose selection limit of 100 photos or 500 MB per ZIP (whichever first) to avoid overloading a single worker. Exact limits and 24-hour cleanup are proposed defaults, not user-confirmed constraints.

## 11. Background jobs and email delivery

### 11.1 Queue and worker model

Use MongoDB job collection rather than Redis, RabbitMQ, SQS or an in-process timer. Persist jobs, schedule in UTC, claim a ready job atomically (find-and-update with status/runAt/lease), attach a worker ID and lease expiration, and run a bounded handler. One worker process on the EC2 host initially, with controlled concurrency for CPU-heavy Sharp processing and ZIP tasks. Periodic DB polling finds due work; no cloud cron service is required. Worker restart does not lose durable jobs. A recurring reconciliation scan repairs abandoned upload reservations and failed lifecycle scheduling; prevent duplicate logical schedule records.

| Job type | Trigger and behavior |
|---|---|
| MEMBER_INVITE / PASSWORD_RESET | Send approved fixed account templates; use expiring secure token reference |
| GUEST_INVITE | Send one personalized invitation per eligible guest; record provider outcome |
| RSVP_REMINDER / EVENT_REMINDER / EVENT_UPDATE | Due time or manual request; current eligibility, schedule version and status validated at execution |
| PHOTO_VALIDATE / PHOTO_THUMBNAIL | Verify staged object and publish; generate derived thumbnail with retry |
| GALLERY_ZIP / WEDDING_EXPORT | Authorize scope, generate temporary private media or export |
| EXPIRE_UPLOAD / EXPIRE_EXPORT | Remove temporary bytes and release quota, idempotently |
| ARCHIVE_WARNING / PURGE_WORKSPACE | Send notice, or conditional lifecycle deletion after current deadline |

| Job state | Meaning |
|---|---|
| queued / scheduled | Waiting for nextRunAt |
| running | Leased to worker with lease token and deadline |
| succeeded | Handler completed and outcome recorded |
| retry_wait | Retryable failure with bounded backoff and jitter |
| failed / uncertain | Exhausted, non-retryable or ambiguous external outcome; safe manual action |
| canceled | No longer eligible due to changed state, schedule or access |

A worker heartbeat can renew a lease only if the current lease token matches; stale workers cannot finalize jobs held by another worker. Make DB changes and new jobs atomic where practical (transaction or durable outbox-style record), use unique idempotency keys and versioned jobs, update outcome only under current lease. Example: reminder rule version + guestId + eventId + occurrence time. Apply exponential backoff to transient failures and configurable attempt limits; do not retry permanent validation or unauthorized failures. No queue admin dashboard or commercial workflow scheduler in V1.

### 11.2 Amazon SES and reminder delivery

Use AWS SDK via instance role; templates are application-owned, fixed content with escaped values and current invitation link. Use a verified sender domain, configure DKIM/SPF and suitable DMARC policy; keep provider region/config separate. SES sandbox restricts recipients; request production access before emailing unverified recipients, as explained in [SES production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html). This is provider sender/recipient validation, not registration email verification in our application. In local/staging use a development-only mail sink or verified test recipients; never send sample invitation jobs to real guests by accident.

Manual sends validate member permission and queue one job per intended guest, excluding missing email addresses. Automatic reminders use schedule date/time, enable/disable flags, event status, allocation and RSVP pending-state checks. Update/reschedule/cancel invalidates obsolete versions. Enforce quotas and rate limits; use per-recipient messages so other guest addresses are not exposed. Retain necessary invitation status and job handling fields; no notification-history feature.

A unique job key prevents duplicate scheduling; the database and SES cannot guarantee exactly-once external delivery. Record provider message ID when accepted. If a crash occurs after SES may have accepted but before the result is persisted, mark uncertain/avoid blind immediate resend when the ambiguity is detectable; an authorized resend is explicit. A retry may still duplicate an email in edge cases. Never show "delivered" merely for API acceptance; distinguish failures. Optional future verified delivery/bounce integration only if configured; initial status is based on available provider responses.

## 12. External integrations

| Provider | Integration boundary and behavior | Failure / policy |
|---|---|---|
| MongoDB Atlas | Private credentials per DB; app and worker only | Graceful 503 on unavailable DB; no unsafe fallback or data recovery SLA |
| Amazon S3 | Private bucket with environment isolation; SDK signing; CORS/scoped keys | Upload retries and cleanup; short-lived signed URLs; no exposed AWS keys |
| Amazon SES | Worker sends fixed templates; sender/domain and regional configuration | Sandbox/production access, quotas, failures and uncertain acceptance |
| Google Places API (New) | Text/Nearby Search, Place Details, Photos, Autocomplete as appropriate; controlled field masks | Handle cost, missing details, limits, errors; persist Place ID and user-owned notes |
| Google Maps | Venue/vendor map display; location consent; separate restricted browser key | No automatic precise-location storage; graceful fallback to entered city/contact |
| YouTube | Store validated event video ID and type; render supported iframe player | Private, unavailable or embed-disabled videos show fallback; no hosting or streaming pipeline |

### 12.1 Vendor discovery

User chooses category and city/area or consents to location, requests search, sees provider-supplied values and available contact links, then optionally shortlists a Place ID with own notes. Use backend-controlled web service credentials with restricted APIs and possible network restrictions; separate restricted browser Maps credential for frontend maps. Limit requested fields and throttle to control paid quota. Do not scrape, persist a wholesale listing database or fabricate missing information. Follow [Places API policies and attribution](https://developers.google.com/maps/documentation/places/web-service/policies): store permissible place IDs and own shortlist metadata, retrieve fresh detail when needed, and display required provider/third-party attributions. Recheck current caching, billing and use terms before integration. No vendor booking, quotation, payment or external vendor portal.

### 12.2 Event video playback

Accept supported YouTube Live/recorded URL patterns, canonicalize to video ID with allowlisted hosts and render the approved embed URL. Verify event/guest eligibility before returning a private video reference. YouTube visibility and embedding rules are independent of app authorization; an unlisted or public video link may be shared outside the application. Private videos may require YouTube authentication or not play; handle provider errors, including unsupported embedding, with a clear message (see [YouTube player API](https://developers.google.com/youtube/iframe_api_reference)). Do not present the application as enforcing YouTube-level secrecy. No video storage, upload, broadcasting or transcoding.

## 13. AWS infrastructure and CI/CD

### 13.1 Deployment topology

Choose the AWS Mumbai region (proposed ap-south-1), and a compatible nearby Atlas region and suitable SES region/availability. Confirm availability, actual limits and cost at setup. One EC2 host in a VPC with a stable public endpoint/DNS, security group allowing HTTPS and HTTP redirect; restrict admin access to approved administration mechanism/IP. Nginx terminates TLS with a managed/renewed certificate and forwards to private web port. Worker has no ingress. Use Docker Compose with web, worker and Nginx; restart policies, health checks and persistent configuration. Do not open MongoDB access broadly; allow only required application egress/network access. Use EC2 instance role for AWS operations and separate least-privilege permissions where practical; static AWS keys are not needed in browser or image. A single host/role is a common trust and failure domain in V1.

| Environment | Deployment | Isolation |
|---|---|---|
| Development | Local Next.js and worker (Docker optional) | mmm_dev DB, restricted credentials, dev S3 bucket/prefix, safe mail configuration |
| Staging | On demand; protected demo endpoint | mmm_stage DB, credentials, isolated storage and email recipients |
| Production | Continuously running single EC2 instance | mmm_prod DB, credentials, private production bucket, verified sender/config |

Environment isolation includes secrets, bucket policies/keys, Google credentials, API limits and job workers; never run development jobs on production DB. Use separate private buckets when practical and avoid mixing production and test data. No always-running staging infrastructure, load balancer, autoscaling or Kubernetes initially. Use a small instance sized after observing representative workload; reserve CPU/memory for the web container and constrain image/ZIP worker processing. Exact instance type, disk size and cost estimate remain deployment decisions.

### 13.2 Delivery pipeline

**Figure 5. Build and manually approved production deployment**

```mermaid
flowchart TB
    C["GitHub repository: commit or PR"] --> L["GitHub Actions: type check, lint, build"]
    L --> I["Build web + worker Docker images"]
    I --> R["Amazon ECR: immutable revision-tagged images"]
    R --> S["On-demand staging / manual verification"]
    S --> A["Explicit production approval"]
    A --> D["EC2: pull pinned tags, Docker Compose update"]
    D --> H["Manual health and smoke verification"]
    H -->|If unhealthy| B["Rollback to previous compatible image tags"]
```

Use GitHub Actions on pull requests and main: install from lockfile, type check, lint and build; no automated unit/integration/E2E/load test tasks in V1. Build immutable images for the same commit (web/worker), scan dependencies/images where practical without adding a paid monitoring stack, authenticate to AWS using short-lived credentials (prefer OIDC federation with narrowly scoped roles), and push revision-tagged images to ECR. Trigger protected production deployment after manual approval (environment protection if available, otherwise controlled manual dispatch by authorized maintainer). On EC2 pull pinned tags and update Compose, verify health, and retain previous image tags for compatible rollback.

Apply additive, backward-compatible DB index/schema migrations first; use explicit one-off migration commands on authorized runtime, not uncontrolled migrations in every container. Acknowledge that rolling back a container image cannot undo destructive data migration, S3 deletions or sent emails. No database backups initially, so never practice destructive migrations against real data. Deployment may briefly interrupt requests; durable jobs resume when the worker restarts. Secrets are runtime environment variables/secure host configuration, never committed to Git, baked into build layers or exposed via NEXT_PUBLIC variables. Replace credentials when compromised. Use distinct CI deploy permissions, narrowly scoped IAM and git branch protection.

## 14. Non-functional design and operating limits

### 14.1 Confirmed limits versus proposed workload

| Item | Value | Meaning |
|---|---|---|
| Registered user's active session | 1; 7-day inactivity; 30-day max | Approved hard policy |
| Registered wedding memberships | At most 1 per user, 2 admins per wedding | Approved hard policy |
| Gallery photos | 2,000 per wedding; 10 MB each | Approved hard upload limits |
| Bills | Image/PDF up to 10 MB each | Approved hard per-file limit |
| Archived data | 1 year; no external access | Approved lifecycle policy |
| Manual delete recovery | 30 days | Approved grace period |
| Sample dataset | 100 wedding workspaces, up to 1,000 guests each | Proposed engineering workload, not measured or enforced cap |
| Per-wedding sample | 20 ceremonies, 20 managers, 200 tasks, 500 expenses | Proposed representative counts; expense count is not a budget/record cap |
| Concurrent workload | 50-100 active users; 10 simultaneous photo uploads | Proposed later test workload, not validated capacity |
| Internal API/list/dashboard latency | Prior PRD target: p95 under 2 seconds | Deferred measurement; explicitly excludes external latency and uploads |

At maximum gallery limits, 100 weddings could contain up to 2 TB of original photos (100 × 2,000 × 10 MB), plus derivatives and ancillary objects. This is a worst-case capacity illustration, not a forecast or price. Actual EC2, Atlas, S3 storage and egress, SES and Google API charges depend on chosen plans, regions and usage. Set usage limits, billing alerts and quotas before public deployment; no pricing or free-tier guarantee. Start with a small synthetic dataset and raise volume incrementally.

### 14.2 Design qualities

| Quality | V1 approach / limitation |
|---|---|
| Security and privacy | Server-side auth, scoped links, controlled media, input validation, no private public cache; manual negative checks recommended |
| Reliability | Atomic writes/unique keys; durable work leases and retries; one host and one cluster, no availability SLA |
| Performance | Indexed paginated queries, separate heavy work, direct uploads, lazy thumbnails; measure later |
| Maintainability | Shared TypeScript schema/service boundaries, REST versioning, config per environment |
| Responsive/accessibility | Phone, tablet, desktop; accessible labels, focus, keyboard and contrast; WCAG 2.2 AA aspiration, not certification |
| Recoverability | Logical 30-day workspace recovery only; no DB backups, no RPO/RTO commitment |
| Scalability | Related domains extracted only if actual demand warrants; web/worker can move to separate hosts later |

## 15. Failure handling, logging and security controls

### 15.1 Failure scenarios

| Scenario | Expected system behavior |
|---|---|
| Old browser after new login / expired cookie | Reject protected request; redirect on next action; no stale request updates new session |
| Member removed, guest or photographer revoked, or workspace archived | Deny subsequent protected checks immediately; previously issued short-lived S3 URLs may expire naturally |
| DB connection lost | Return controlled 503; do not authorize against stale membership; worker waits/retries connection |
| Worker crash or EC2 restart | Restart container; expired leases are reclaimed and handlers reconcile durable status |
| Email/provider throttling | Bounded retry/backoff; show known failure/pending, do not assume delivery |
| Upload invalid, changed, expired or interrupted | Keep staging private, reject/release reserved slot and delete staging; retry through new authorization |
| Thumbnail fails | Original visible only after validation; retry derivative; placeholder/fallback as appropriate |
| Duplicate/concurrent request | Idempotent operation IDs, unique index or conditional update; 409 for stale edits |
| Google or YouTube unavailable | Show clear empty/error state; saved vendor IDs/notes retained; no invented vendor contacts |
| Purge partly fails | Keep access denied and job state Purging; retry bounded batches rather than declaring deletion prematurely |
| EC2 host fails | Application unavailable until restored/redeployed; no automated failover |
| DB corruption/deletion | No database-level recovery guarantee; 30-day soft-delete is not a backup |

### 15.2 Minimal logs and health

Use native console.info, console.warn and console.error with consistent event name, timestamp, request/job ID, module, safe status, latency or attempt count and an opaque correlation ID. Prefer machine-readable fields without introducing Pino/Winston, CloudWatch, Grafana, Datadog or ELK in V1. Configure Docker's log driver and rotation to limit disk growth; use docker compose logs for inspection. Redact secrets and PII; exclude full request bodies, cookies, raw invitation URLs, signed query strings, reset tokens and password values from app and Nginx logs. Do not expose stack traces to clients.

Provide a minimal health endpoint (no secrets or cross-tenant counts) and process health checks; use manual inspection of host CPU, memory, disk and job statuses. No advanced alerting, dedicated log analytics, notification-history screen or operational dashboard. Invitation tracking and durable job status are domain/operational state, not a replacement for a full audit log. Preserve minimal security-relevant lifecycle changes as actor ID/time/state metadata, limited to what is needed for authorized operations.

### 15.3 Practical release security checklist

Manual verification is recommended because automated testing is deferred:
- Verify registration/login, latest-login-wins, expiry/logout/reset, password confirmation for deletion; try direct unauthorized API calls rather than relying on hidden buttons.
- Create two synthetic workspaces; prove cross-wedding requests, altered IDs, unapproved managers and unauthorized role/lifecycle actions are denied. Test guest private ceremony segregation, gallery visibility, and photographer upload-only rights.
- Exercise repeated RSVP/import/job attempts, a disabled reminder, a failed provider call, a canceled event, upload size/type/quota validation, signed URL behavior and archive/recover/purge in an isolated environment.
- Confirm public-site publish/unpublish, guest link independence, archive external access denial and explicit re-enable after unarchive; inspect guest UI on phone and keyboard.
- Verify price-sensitive provider usage, runtime secrets and logs; build, type check and lint then manually smoke-check on staging before production approval. These checks are recommendations, not assertions of executed tests.

## 16. Delivery roadmap and scope traceability

| Increment | Deliverable and dependencies | Completion evidence (manual in V1) |
|---|---|---|
| 1. Foundation | Repo, Next.js, Atlas, auth/session, workspace/partner/manager (M01-M03) | Single-session and role/tenant denial checks |
| 2. Planning | Events, dashboard/task, expense ledger/receipt (M04-M06, M10) | Edit ceremony/task/expense; correct totals |
| 3. Invitations | Guest groups/import/allocations, token access, RSVP, durable jobs/SES (M07-M09, M13) | Per-guest links, RSVP deadlines, retry/disabled reminder |
| 4. Public experience | Search/maps/shortlist and website templates/publishing (M11-M12) | Missing/provider errors; public/private content |
| 5. Memories | YouTube, private gallery/upload/thumbnail/ZIP (M14-M15) | All authorized gallery views, upload-only photographer, invalid object denied |
| 6. Lifecycle and release | Exports, archive/recover/delete/cleanup, AWS deploy (M16 + cross-cutting) | Synthetic workspace retention/recovery scenario, build and manual deployment |

Prioritize database schema and indexes, authorization policy catalog and API contracts next, followed by low-level design for session, link, attendance, media and job state transitions; UI/UX wireframes and implementation plan. This HLD does not supply final Mongoose schemas, exhaustive endpoint payloads, AWS account resources, sample code, sprint dates or actual deployment. V1 scope includes all 16 modules even if delivered incrementally.

## 17. Deferred decisions, risks and change control

### 17.1 Explicit V1 deferrals

| Deferred | Reason / risk | Revisit when |
|---|---|---|
| Automated unit, integration, E2E and load testing | Regressions and performance limits are not automatically detected | Later release / before real customer data |
| Database backups / restores | No recovery after DB corruption or accidental physical deletion | Before storing irreplaceable weddings |
| High availability / autoscaling | Single EC2 and shared cluster are failure domains | Higher uptime or actual user demand |
| Advanced application monitoring and alerting | Incidents require manual inspection | Production-like reliability required |
| Multiple-device sessions and device UI | Latest login revokes older browser session | Product feedback |
| Self-service individual account deletion | Manual support process not defined in V1; workspace deletion is distinct | Real-user onboarding/privacy requirements |
| Redis, SQS, microservices, Kubernetes, WebSockets | Avoid infrastructure and distributed complexity | Queue bottleneck, independent scale or genuine live updates |
| AI, vendor transactions and excluded product modules | Outside approved product scope | Explicit future product decision |

### 17.2 Proposed implementation defaults to review during LLD

- Archive retention reminder dates (30 and 7 days), website auto-unpublish on archive, link re-enable behavior after manual deletion recovery, archived read/export policy implementation.
- Expiry for partner/manager/reset tokens, signed media URLs and guest grant cookies; encryption/key rotation for recoverable reusable links; rate limits and protected-route referrer/CORS/CSP configuration.
- Final guest import column schema, duplicate resolution rules, exact mixed RSVP dashboard labels; JSON wedding export and ZIP caps/expiry.
- Allowed image pixel/dimension limits, upload reservation timeout, email retry/backoff and uncertain outcome policy, deletion reconciliation, S3 versioning and object lifecycle configuration.
- Exact cloud sizing, domain, region availability and costs, package versions, website/ceremony templates, user-visible error and accessibility details.

These defaults are recommendations made in design, not new approved product features. They should be verified when dependent LLD, database schemas and API contracts are finalized.

### 17.3 Revision record and source basis

| Version | Date | Summary |
|---|---|---|
| 1.0 | 22 Dec 2026 | Baseline HLD consolidates the approved architecture conversation and Make My Marriage PRD v1.0; records V1 changes and proposed decisions explicitly. |

Source baseline: [Make My Marriage PRD v1.0](https://chatgpt.com/library?file_id=libfile_fde3_f-639603fe952481919e04a76c19d42ea9_2ebe8a0c947c819181eba6741aeef25b&account_id=personal) and subsequent user-approved architecture decisions. Provider guidance is linked within the relevant sections; review current official documentation when implementing. This design is not an implementation, a security assessment, an availability commitment, measured capacity or evidence of deployment.
