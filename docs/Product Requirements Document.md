# Make My Marriage — Product Requirements Document (PRD)

| **Document control** | **Details**                                                       |
|----------------------|-------------------------------------------------------------------|
| Version              | 1.0                                                               |
| Date                 | 21 December 2026                                                  |
| Product owner        | Rajashekar A S                                                    |
| Status               | Feature scope approved; PRD prepared for review                   |
| Product type         | Responsive web application for learning and portfolio development |
| Target geography     | India                                                             |
| Scope                | 16 functional modules, 4 user roles, 3 application portals        |

# 1. Product vision

Make My Marriage will give Indian couples and their families a shared digital workspace to plan ceremonies, manage tasks and guests, track expenses, find vendors, communicate with invitees and preserve wedding memories. The project aims to replace fragmented coordination across spreadsheets, messages and separate tools with one coherent workflow.

## 1.1 Problem statement

Indian weddings often involve multiple ceremonies, multiple family contributors, individual and family invitations, event-specific attendance and post-wedding photo sharing. Coordinating those activities across disconnected tools creates repeated manual work and makes it difficult to maintain accurate information.

## 1.2 Objectives and success criteria

- Provide a single shared wedding workspace for the couple and their family members.

- Support ceremony-level guest allocation, individualized guest links, RSVP and reminder workflows.

- Make total expenses, tasks and attendance visible in one dashboard.

- Connect guests to a personalized wedding website, live or recorded events and a private photo gallery without requiring an account.

- Demonstrate full-stack engineering skills through a working, secure, responsive end-to-end portfolio application.

Success is measured through the release acceptance tests in section 8, not commercial revenue, paid subscriptions or unverified claims about user growth.

# 2. Scope and product boundaries

The current release includes the listed functional scope. Implementation order may be phased, but a later phase does not remove an approved module. No technology stack is mandated by this PRD; technical design will follow.

| **Portal**          | **Users and scope**                                                                                                                                                  |
|---------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Management portal   | Registered bride and groom (admins) and family members (managers). Manage wedding planning, guests, tasks, expenses, vendors, website, media and reminders.          |
| Guest portal        | Account-free access using an individual invitation link. View permitted event details, RSVP, live/recorded videos and private galleries; upload and download photos. |
| Photographer portal | Account-free secure upload link. Select an authorized event album and upload photos; no management workspace or general private gallery access.                      |

## 2.1 Out of scope

- Professional wedding organizer or vendor accounts; vendor registration, quotation management, bookings and payments.

- Accommodation and transportation management; multiple workspaces per registered account.

- Email verification for registration or login; predefined wedding task checklists; dashboard recent activity or a separate upcoming deadlines section.

- Advanced invitation design builder, user-authored reminder messages, notification history, SMS, WhatsApp API and push notifications.

- Budget caps, separate bride/groom budgets, payment gateway, accounting and settlement workflows.

- Native mobile applications, subscriptions, monetization, self-hosted video broadcasting, AI planning assistant and AI photo recognition.

## 2.2 Module index

| **ID** | **Module**          | **ID** | **Module**                   |
|--------|---------------------|--------|------------------------------|
| M01    | Authentication      | M09    | RSVP management              |
| M02    | Wedding workspace   | M10    | Expense tracker              |
| M03    | Family management   | M11    | Vendor discovery             |
| M04    | Wedding dashboard   | M12    | Wedding website              |
| M05    | Event management    | M13    | Email and reminders          |
| M06    | Task planner        | M14    | Live streaming               |
| M07    | Guest management    | M15    | Photo gallery                |
| M08    | Digital invitations | M16    | Settings and data management |

# 3. Users, permissions and core business rules

**Admin:** The bride and groom are administrators of the same wedding workspace. Both can perform every management action, including manager invitations, approval, removal and lifecycle changes.

**Manager:** A family member with an individual registered account and approved workspace membership. Managers have all operational permissions except family membership management and workspace lifecycle management.

**Guest:** An invited individual with a unique, account-free invitation link. Guests can access only authorized wedding information and submit their own RSVP and photos.

**Photographer:** External photo contributor with a dedicated upload link. The link grants only authorized uploads, not access to private guest, expense or workspace data.

| **Capability**                        | **Admin** | **Manager** | **Guest** | **Photographer** |
|---------------------------------------|-----------|-------------|-----------|------------------|
| Manage workspace details and planning | Yes       | Yes         | No        | No               |
| Invite, approve or remove managers    | Yes       | No          | No        | No               |
| Complete, archive or delete workspace | Yes       | No          | No        | No               |
| Manage invitations, RSVP, reminders   | Yes       | Yes         | No        | No               |
| Manage website and media              | Yes       | Yes         | No        | No               |
| View assigned events; personal RSVP   | N/A       | N/A         | Yes       | No               |
| View and download private photos      | Yes       | Yes         | Yes\*     | No               |
| Upload photographs                    | Yes       | Yes         | Yes\*     | Yes\*            |
| Delete albums and photos; export data | Yes       | Yes         | No        | No               |

\* Guest and photographer access is constrained by the permissions of the link. No registered account is required. The entitlement check applies to every protected resource, including direct media downloads.

## 3.1 Cross-module rules

- One wedding workspace per registered account. The couple shares the same workspace, with their approved managers; no cross-workspace access.

- Admin and manager permissions are enforced server-side. A removed member must immediately lose access to protected workspace operations.

- Individual guests may be organized into family groups, but every guest receives a distinct invitation link and individual event-level responses.

- A guest must not receive or see private details of a ceremony to which they are not assigned. Public wedding website content must not reveal private gallery assets.

- Expenses belong to the common workspace. Store the amount, date, category and contributor; optional event/vendor associations must refer to the same workspace.

- All reminders use predefined messages. Manual reminders and scheduled automatic reminders are supported. Invitation tracking is retained independently of notification history.

- Photos from authorized guests and photographers appear after successful upload and basic safety validation, without a manual approval step. Workspace members may remove photos.

- Lifecycle changes are admin-only; the exact data retention and archived-link behavior will be resolved in technical design.

## 3.2 Core user journeys

**Create and collaborate:** An admin registers, creates the wedding, invites the partner as a second admin, invites family members, approves their joining requests and works in the same workspace.

**Plan and coordinate:** An admin or manager selects a regional ceremony template, edits or adds events, assigns tasks, records costs and monitors the dashboard.

**Invite and confirm:** A workspace member adds individuals or family groups, allocates events, generates individual links and sends invitations. Guests respond by event; the management portal reflects their latest responses and sends reminders when appropriate.

**Discover vendors:** A member chooses a category and preferred location, sees matching external listings, opens contact details and saves a shortlist with personal notes. Contact happens outside the app.

**Celebrate remotely:** A member publishes a wedding website, assigns live or recorded YouTube links to events and shares invitation links. Guests access only their intended event details and permitted media.

**Preserve memories:** Guests upload photos through their invitation links; photographers upload using their dedicated link. Authorized viewers browse/download albums; members manage photos and export wedding information before archiving.

# 4. Functional requirements and acceptance criteria

Requirements carry unique identifiers (FR). Acceptance criteria (AC) define observable outcomes for each module. All requirements are in scope unless qualified as a proposed implementation detail or external-provider dependency. AC checks must pass before that module is accepted.

## M01 — Authentication and account management

**User story:** As a bride, groom or family member, I want an individual account so I can securely access my wedding workspace.

**FR-01-01 Registration.** Collect name, email and password; validate required fields and prevent duplicate accounts. Do not require email verification for registration or login.

**FR-01-02 Authentication.** Provide login, logout and authenticated session management. Invalid credentials or expired sessions must not expose private data.

**FR-01-03 Password management.** Support forgot password, password reset and change password. Password recovery uses a secure, time-limited recovery mechanism.

**FR-01-04 Profile.** Allow users to view and update profile information, contact details and profile photographs.

**AC-01-01** A user can register, log in and log out without an email-verification step. Duplicate email and invalid input are rejected with useful feedback.

**AC-01-02** A valid password reset allows the user to log in with the new password; invalid or reused reset tokens are rejected. Profile changes persist.

**AC-01-03** An unauthenticated request to management features is denied; a user cannot access a second workspace.

## M02 — Wedding workspace management

**User story:** As a couple, we want one shared workspace that both of us and our family members can use.

**FR-02-01 Create workspace.** Record wedding title, bride and groom names, wedding date and location, couple photographs and selected wedding tradition.

**FR-02-02 Partner access.** Allow the creator to invite the other partner into the same workspace as an admin. Both admins have full management access.

**FR-02-03 Edit wedding.** Allow approved workspace members to view and update wedding information including date, location, tradition and couple photos.

**FR-02-04 Single workspace.** Enforce one workspace per registered account. Membership creation must reject attempts to join a second wedding workspace.

**FR-02-05 Lifecycle.** Admins can mark a wedding completed, archive it or delete it. Managers cannot perform those actions. An active workspace is the initial state.

**AC-02-01** A creator and invited partner share the same data, and both appear as admins. A manager can update wedding details but cannot archive or delete the workspace.

**AC-02-02** Creating or joining another workspace while already assigned is rejected. A lifecycle update is reflected for all members.

**AC-02-03** Destructive actions require clear confirmation; removal/retention behavior is defined and tested before release.

## M03 — Family member management

**User story:** As an admin, I want to decide which family members help manage the wedding.

**FR-03-01 Invitation.** Allow admins to enter a family member name and email, send an invitation, view its pending status, resend it or cancel it.

**FR-03-02 Join and approval.** A family invitee registers or logs in through the invitation and awaits admin approval. An admin can approve and add the member as a manager.

**FR-03-03 Member management.** Admins can view current managers and remove members. All registered members can identify collaborators; only admins change membership.

**FR-03-04 Permission enforcement.** Managers cannot issue, approve, cancel or remove manager invitations, change roles or manage workspace lifecycle.

**AC-03-01** An invited individual cannot access the workspace until the admin approves the joining request; the accepted invite cannot create a duplicate membership.

**AC-03-02** Removing a manager invalidates their workspace access. A manager attempting an admin-only operation is denied.

**AC-03-03** Pending and approved membership states are distinguishable; canceled invitations no longer permit joining.

## M04 — Wedding dashboard

**User story:** As a workspace member, I want an overview of wedding preparation so I can understand current progress.

**FR-04-01 Wedding overview.** Show countdown to the wedding date, wedding date, total ceremony count and upcoming events.

**FR-04-02 Guest overview.** Show unique guest count, invitations sent, confirmed, declined and pending responses. Clearly distinguish unique guests from event-level attendance where relevant.

**FR-04-03 Task overview.** Show total, completed, pending, in-progress and overdue tasks and completion percentage.

**FR-04-04 Expense overview.** Display total expenses, category breakdown, expense charts and recent expenses.

**FR-04-05 Quick actions.** Provide direct actions to add a guest, expense, event or task. Do not show a recently updated activity feed or separate upcoming deadlines section.

**AC-04-01** Creating or editing a guest, task, event or expense updates the relevant dashboard figures using current workspace data.

**AC-04-02** An empty workspace shows meaningful empty states and zero-valued totals rather than invalid charts or percentages.

**AC-04-03** Each quick action opens the correct create flow; dashboard metrics use consistent status definitions.

## M05 — Wedding event management

**User story:** As a family member, I want to organize the multiple ceremonies of an Indian wedding and manage their individual requirements.

**FR-05-01 Ceremony templates.** Provide predefined regional/cultural ceremonies, including an initial selection of Telugu, Kannada, Tamil, North Indian, Muslim and Christian traditions. Users can modify loaded ceremonies, add custom events and remove unwanted ceremonies.

**FR-05-02 Event details.** Create and edit event name, description, date, start/end time, venue name/address, map location, photograph/banner and dress code.

**FR-05-03 Event operations.** View, create, edit, delete, reschedule and cancel events, with chronological itinerary, list and calendar views, and upcoming/completed status.

**FR-05-04 Event relationships.** Assign guests to events and view their guest list, count and RSVP; connect tasks, expenses, live/recorded video links and photo albums to events.

**FR-05-05 Consistency.** Validate date/time ranges and preserve or explicitly resolve dependent guest allocations, reminders and media when an event is changed or deleted.

**AC-05-01** Selecting a regional template creates editable ceremonies. A custom event appears in the calendar and chronological itinerary.

**AC-05-02** Editing or rescheduling an event updates its guest-facing details. Canceling an event is clearly reflected in management and guest views.

**AC-05-03** Guests assigned only to the reception cannot view a private ceremony they were not assigned; event totals and linked records are scoped correctly.

## M06 — Task planner

**User story:** As a workspace member, I want to assign and track tasks so family responsibilities are clear.

**FR-06-01 Task details.** Capture title, description, assignee, due date, priority (high/medium/low) and optional event.

**FR-06-02 Task operations.** Create, edit, delete, assign/reassign and mark a task as completed. Support To Do, In Progress and Completed; show non-completed tasks past their due date as overdue.

**FR-06-03 Filtering.** Filter tasks by assignee, status, priority, event and due date.

**FR-06-04 Dashboard integration.** Update task counts and completion progress. No predefined wedding checklist.

**AC-06-01** A member can create, assign, reassign and complete a task; its status and assigned member are displayed accurately.

**AC-06-02** An overdue incomplete task is identifiable; completed tasks do not remain counted as overdue.

**AC-06-03** Filters return matching tasks only, and the dashboard reflects task changes.

## M07 — Guest management

**User story:** As a wedding manager, I want organized individual and family guest lists with ceremony-level allocation.

**FR-07-01 Individual records.** Capture guest name, email, optional telephone, relationship, bride/groom-side classification, category and notes.

**FR-07-02 Family groups.** Create groups, add/edit/remove individual guest members and show family-wise counts; guests remain separate records with separate invitation links.

**FR-07-03 Categorization and list operations.** Support bride/groom sides, family, relatives, friends, colleagues and custom groups. Add, edit, delete, search and filter by category, family, event and RSVP status.

**FR-07-04 Event allocation.** Assign or remove individual guests to one or multiple events. Support bulk allocation and show event-wise lists and counts.

**FR-07-05 Bulk import/export.** Import guest records from Excel or CSV, validate fields and report errors; detect duplicates before committing imports. Export guest lists.

**FR-07-06 Invitation status.** Show each guest’s invitation and RSVP status; preserve associations consistently when guest records change.

**AC-07-01** A family of four has four individual guest records and four unique invitation links. Each can have different event allocations.

**AC-07-02** A bulk import identifies duplicates and invalid rows without silently creating duplicate records; valid data can be imported and exported.

**AC-07-03** Changing event allocation updates the event guest count and guest’s permitted event view. Removed guests cannot continue to use revoked access.

## M08 — Digital invitation management

**User story:** As a workspace member, I want to send a personalized digital invitation to each guest using email or a shareable link.

**FR-08-01 Standard design.** Use a simple standard digital invitation, populated with guest name, couple details, wedding information, venue and only assigned events; provide preview. No custom design builder.

**FR-08-02 Individual invitation links.** Generate one unique account-free access link per individual guest, including each member within a family group. The link grants access to their invitation, RSVP and permitted guest content.

**FR-08-03 Distribution.** Send via email, copy and manually share links, and resend invitations as required. A guest without an email can receive a manually shared link.

**FR-08-04 Tracking.** Record created, sent, opened where observable, delivery failure where supplied by the email provider, and RSVP received. A sent state is not proof of delivery or viewing.

**FR-08-05 Access changes.** Ensure guest removal or event allocation changes affect the link entitlement; support revocation or regeneration as part of secure access design.

**AC-08-01** Preview and actual guest invitation contain the correct name and assigned events; different family members receive distinct links.

**AC-08-02** An emailed link and a copied link provide account-free access only for the corresponding guest. Invalid or revoked links fail securely.

**AC-08-03** Resending does not create duplicate guests or RSVP records, and invitation tracking distinguishes failures from successful submission to the email provider.

## M09 — RSVP management

**User story:** As a guest, I want to confirm my attendance at each invited ceremony without creating an account.

**FR-09-01 Event responses.** Allow guests to accept or decline each assigned event through their unique link. Pending represents no response. Permit updating an existing response.

**FR-09-02 Management views.** Show guest-level, family-level and event-level attendance, including confirmed, declined and pending responses.

**FR-09-03 Deadline and reminders.** Allow configurable RSVP deadlines; identify pending invitees and trigger automatic or manual reminders. Exact post-deadline behavior is a design decision.

**FR-09-04 Manual response.** Allow admins and managers to update a guest’s RSVP on the guest’s behalf; indicate the latest response source and avoid duplicate responses.

**AC-09-01** A guest can accept one event and decline another, then revise a response; only the latest response counts for each event.

**AC-09-02** The management portal shows correct unique guest and event-level totals and supports manual updates without duplicating attendance.

**AC-09-03** Reminder targeting includes pending responses only, excludes irrelevant events and respects configured enable/disable settings.

## M10 — Wedding expense tracker

**User story:** As a workspace member, I want to record common wedding expenditure and see the overall total.

**FR-10-01 Expense details.** Record title, category, amount in INR, expense date, description and creator, with optional event and vendor association and bill/receipt attachment.

**FR-10-02 Categories.** Provide venue, catering, decoration, photography/videography, makeup, clothing, jewellery, entertainment, invitations, gifts, miscellaneous and custom categories.

**FR-10-03 Expense operations.** Add, edit, delete, search and filter by category, date, event and contributor.

**FR-10-04 Reporting.** Show total, category-wise and event-wise expenses, charts and recent expenses; export CSV. No budget cap, family-specific budgets, payments or settlements.

**FR-10-05 Receipts.** Upload, view and download associated bills or receipts; restrict access to authorized workspace members.

**AC-10-01** Adding and editing expenses changes totals correctly; deleted expenses no longer contribute. Filtering and exports reflect the selected scope.

**AC-10-02** An expense can exist without an associated event or vendor, and no budget cap prevents a valid expense from being recorded.

**AC-10-03** Authorized members can upload and retrieve a receipt; guests and photographers cannot retrieve expense data or receipts.

## M11 — Vendor discovery

**User story:** As a workspace member, I want to find relevant nearby vendors and keep a shortlist without booking through the application.

**FR-11-01 Search categories.** Support venues, caterers, photographers/videographers, decorators, makeup/Mehendi artists, entertainment providers, clothing and jewellery stores, and invitation/printing services.

**FR-11-02 Search and location.** Use entered city or preferred location, optional current location with consent, location autocomplete, category and distance filtering where available, and a map view.

**FR-11-03 Vendor information.** Display provider-supplied name, address, map location, telephone, website, photographs, ratings/reviews and hours where available. Missing fields must be clearly identified without invented contact information.

**FR-11-04 Shortlist.** Save favorite vendors, view and remove shortlisted vendors, and add personal notes in the wedding workspace.

**FR-11-05 Proposed integration.** Use Google Places API (New): Text Search, Nearby Search, Place Details, Place Photos and Autocomplete as appropriate, with Google Maps visualization. Store eligible place IDs and application-owned notes, not a permanent copy of restricted Google listings. Display required attribution.

**FR-11-06 External contact.** Allow the user to use available vendor contact details or website; no vendor account, quotation, booking, payment or vendor portal.

**AC-11-01** A category/location query retrieves matching available vendor results; empty and provider-error responses are handled gracefully.

**AC-11-02** A user can shortlist a result, add a note, view it in their workspace and remove it. Shortlisting persists the external place ID and user-owned metadata.

**AC-11-03** Missing contact information is not fabricated. Provider attribution appears in the relevant result display, and no booking/payment workflow exists.

## M12 — Wedding website builder

**User story:** As the couple or a manager, I want to publish a personalized wedding website for invited guests.

**FR-12-01 Templates.** Provide predefined customizable wedding website templates such as traditional, royal, modern and floral. Final artwork and the first template set will be selected during UI/UX design.

**FR-12-02 Customization.** Allow theme color, font, background/couple images, welcome message and supported section settings.

**FR-12-03 Content.** Display couple introduction, countdown, event information and itinerary, venue/directions, RSVP, live/recorded streams, gallery and contact information as permitted.

**FR-12-04 Publishing.** Preview, publish, edit published content, share a website link and unpublish the website.

**FR-12-05 Privacy.** Only share designated general information publicly; private ceremonies, RSVP records and private media are accessible solely through entitled guest access or management authentication.

**AC-12-01** A member can select and customize a template, preview it, publish it and update it; the published site reflects the saved changes.

**AC-12-02** Unpublishing removes access to the public published website; guest-link behavior is governed by the separately defined privacy/lifecycle policy.

**AC-12-03** A public website visitor cannot access the private photo gallery or another guest’s RSVP or private ceremony details.

## M13 — Email notifications and reminders

**User story:** As a workspace member, I want invites and reminders sent to the appropriate guests at the right time.

**FR-13-01 Email notifications.** Support family member invitations, guest invitations, updated event information, RSVP reminders and event reminders.

**FR-13-02 Automatic reminders.** Configure schedule date/time for event and pending RSVP reminders; send to eligible guests with relevant event assignments. Enable or disable automatic reminders.

**FR-13-03 Manual reminders.** Send reminders to an individual, a family group or event guest list; resend invitations. Each guest receives the correct personal link.

**FR-13-04 Message templates.** Use fixed, predefined message templates populated with current wedding/event/guest details. Do not allow customized reminder message text or a notification history screen.

**FR-13-05 Delivery safeguards.** Handle send failures without marking them as successful; avoid duplicate sends from repeated job execution and respect disabled/canceled schedules.

**AC-13-01** An enabled scheduled reminder is sent to the specified eligible recipients at its configured time; disabling it prevents future scheduled sends.

**AC-13-02** A manual event reminder excludes guests not invited to that event and uses each guest’s correct invitation link.

**AC-13-03** A failed send is handled accurately; retrying a background operation does not cause duplicate messages for the same schedule/recipient.

## M14 — Wedding live streaming

**User story:** As an invited guest who cannot attend in person, I want to watch permitted ceremonies remotely.

**FR-14-01 Live stream configuration.** Allow members to add, edit and remove a YouTube Live URL for each event. Validate supported URLs.

**FR-14-02 Guest playback.** Present the stream in the guest-facing event or wedding site and embed a YouTube player where supported. Respect event-level access.

**FR-14-03 Recorded videos.** Allow add, edit and removal of recorded YouTube video URLs associated with events; guests can watch permitted recordings after ceremonies.

**FR-14-04 Provider dependency.** Handle unavailable, private or embedding-disabled videos with clear states. Do not build video broadcasting, transcoding or video storage infrastructure.

**AC-14-01** A valid event video URL renders for an eligible guest where the provider permits playback; it is not exposed in unassigned private event views.

**AC-14-02** Members can replace or remove a live or recorded link and the guest view updates. Unavailable streams produce a clear fallback or error instead of broken layout.

## M15 — Wedding photo gallery

**User story:** As a family member or guest, I want to collect, browse and download wedding photos while keeping the gallery private.

**FR-15-01 Album management.** Create, edit and delete albums, including event-specific albums. Workspace members manage photographs and remove unwanted/inappropriate uploads.

**FR-15-02 Member and guest uploads.** Allow admins, managers and invited guests to upload supported images to permitted albums. Guest uploads use their personal link and become visible immediately after successful upload and safety validation; no manual approval.

**FR-15-03 Photographer uploads.** Generate and share a dedicated secure upload-only link for an authorized photographer, without requiring an account or granting management access. Allow upload into permitted event albums.

**FR-15-04 Gallery viewing.** Authorized guests and members can browse permitted album photographs, view full-screen images and see uploader information. Public viewers cannot view private photos.

**FR-15-05 Downloads.** Download one photo or select and download multiple authorized photos. No unrestricted public media links.

**FR-15-06 Upload safety.** Validate file type/content and enforce configurable size/quantity limits. Handle failure and unauthorized access without exposing private storage.

**AC-15-01** A valid guest-uploaded photo appears for authorized viewers immediately after successful upload; managers can remove it.

**AC-15-02** A photographer with a valid upload link can upload to the intended album but cannot view expenses, guest lists, general private gallery or protected management pages.

**AC-15-03** Invited guests and members can download one or multiple permitted photographs; an unauthenticated public visitor or invalid link cannot fetch them directly.

## M16 — Settings and data management

**User story:** As a workspace member, I want to update preferences and export wedding data, while admins retain lifecycle control.

**FR-16-01 Account settings.** Expose profile updates, profile photograph, password change and logout.

**FR-16-02 Wedding and website settings.** Expose wedding details, tradition preferences and website settings; restrict membership/lifecycle operations to admins.

**FR-16-03 Notification settings.** Enable or disable automatic reminders and configure schedule dates/times.

**FR-16-04 Data exports.** Download guest lists, expense reports and export wedding information in agreed formats. CSV expense export is confirmed; full wedding export format is pending design.

**FR-16-05 Lifecycle settings.** Allow admins to mark completed, archive and delete the wedding workspace; require confirmation for destructive operations.

**AC-16-01** Settings changes are reflected in appropriate modules; managers cannot gain admin-only access through settings.

**AC-16-02** Authorized users can download workspace-scoped guest and expense exports with correct contents; unrelated data is excluded.

**AC-16-03** Completing, archiving or deleting a workspace is permitted only for admins and results in the defined lifecycle behavior.

# 5. Data and state requirements

These are product-level information requirements, not a database schema. The technical design will establish relationships, constraints and storage mechanisms.

| **Information domain** | **Essential data or states**                                                                                                                      |
|------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------|
| Account and membership | User identity, profile, role, workspace membership; pending/approved/canceled/removed invitations.                                                |
| Wedding and events     | Wedding details, cultural template, lifecycle, ceremony time/location, banner/dress code, scheduled/completed/canceled status.                    |
| Task                   | Task details, assignee, priority, due date, status; overdue is derived from due date and completion.                                              |
| Guest and invitation   | Unique individual guest ID, family group, categories, contact information, assigned event IDs; invitation token and observed distribution states. |
| RSVP                   | One current response per guest/event: pending, accepted or declined; update source and response time.                                             |
| Expense                | Amount in INR, category, date, creator, optional event/vendor association, attachments.                                                           |
| Vendor shortlist       | External Google Place ID, workspace association, creator and user-owned notes.                                                                    |
| Website and reminders  | Template, content/settings, published/unpublished status; reminder target and date/time, enabled state and delivery state as needed.              |
| Media                  | Event/album association, photo metadata and uploader attribution, access entitlement; video URL and type (live or recorded).                      |

## 5.1 Metric definitions

- Total guests counts unique individual guest records, not family groups or the sum of event guest lists.

- Event attendance counts each assigned guest once for the relevant event. A single guest may attend multiple events.

- RSVP response uses the most recent accepted or declined value for each assigned event. Pending means no response. Define aggregate confirmed/declined/pending counting rules for guests with mixed responses before dashboard implementation.

- Task completion percentage is completed tasks divided by total tasks; show 0% or a clear empty state when no tasks exist. Overdue is derived for incomplete tasks.

- Total expense is the sum of recorded, non-deleted amounts in the shared workspace. No budget or payment balance is implied.

# 6. Non-functional requirements

These quality requirements support the approved functionality. Numeric targets and operational limits below are proposed release targets for a portfolio application, not measured performance or guarantees; confirm them during technical design.

| **ID / area**                 | **Requirement and validation**                                                                                                                                                                                                                                    |
|-------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| NFR-01 Security               | All private operations require server-enforced role or link entitlement checks. Protect password storage, sessions and secrets; use HTTPS in deployment. Verify cross-workspace and role denial with negative tests.                                              |
| NFR-02 Link access            | Use unguessable scoped invitation, manager and photographer tokens; support expiry/revocation policy, avoid leaking full URLs in logs and validate every protected action. Test invalid, expired/revoked and unauthorized tokens.                                 |
| NFR-03 Privacy                | Do not expose guest contact data, RSVP, expenses or private media publicly. Provide controlled downloads; ensure users understand that account-free links act as access credentials and should not be shared beyond recipients.                                   |
| NFR-04 Uploads                | Validate file contents and supported types; enforce configurable size/count limits and protect storage. Reject invalid or malicious uploads without manual pre-publication approval for valid photos. Test upload, partial failure and unauthorized access.       |
| NFR-05 Responsive usability   | Management and guest portals must work at common phone, tablet and desktop widths. Proposed validation widths: 360, 768 and 1440 CSS pixels. No unintended horizontal overflow or inaccessible primary controls.                                                  |
| NFR-06 Accessibility          | Use accessible labels, keyboard-operable controls, visible focus, readable contrast and clear error messages. Test core user journeys with keyboard and a screen reader. Proposed target: WCAG 2.2 AA where applicable.                                           |
| NFR-07 Performance            | Proposed target: typical internal list/dashboard actions complete within 2 seconds at the 95th percentile under a documented portfolio test workload; exclude third-party latency and large uploads. Page lists should support scalable pagination or equivalent. |
| NFR-08 Reliability            | Persist data changes consistently; prevent duplicate membership, guest responses and scheduled sends. Display failures and allow safe retries where applicable. Test repeated and interrupted operations.                                                         |
| NFR-09 Observability          | Capture useful application errors and operational diagnostics without sensitive data or raw access tokens. Internal diagnostics are not a user-facing notification history.                                                                                       |
| NFR-10 Maintainability        | Separate authentication, workspace data, guest access, provider integrations and media responsibilities; document configuration and tests. Architecture, stack and exact storage choices follow design.                                                           |
| NFR-11 External APIs          | Restrict keys, minimize requested fields, configure usage limits/budget alerts, respect provider terms and handle rate limits/outages. No claim of guaranteed free usage or complete vendor data.                                                                 |
| NFR-12 Recovery and lifecycle | Test backups/restoration and admin-authorized deletion/archival. Define retention, recovery options and cleanup of associated media/links before implementation.                                                                                                  |

# 7. Dependencies, assumptions and open decisions

## 7.1 External integrations

| **Integration**         | **Purpose and dependency**                                                                                                                                           |
|-------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Google Places API (New) | Proposed vendor discovery provider; open Google Cloud/credential setup, eligible billing, field masks, quotas and attribution. Search and details may incur charges. |
| Google Maps             | Proposed maps for vendors and venue information. Confirm API configuration and location consent.                                                                     |
| YouTube                 | Confirmed external live/recorded playback. Embedding and visibility depend on video settings and provider behavior.                                                  |
| Email provider          | Invitations, recovery and scheduled/manual reminders; provider not yet selected. Determine sending quotas, delivery events and template configuration.               |
| File storage            | Protected uploads and downloads for images, gallery and receipts; provider not yet selected. Define file limits and bulk-download behavior.                          |

Google integration references: [<u>Places API overview</u>](https://developers.google.com/maps/documentation/places/web-service/overview); [<u>Places API policies and attribution</u>](https://developers.google.com/maps/documentation/places/web-service/policies); [<u>usage and billing</u>](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing). Refer to current provider documentation during implementation.

## 7.2 Open product and design decisions

These decisions do not add new modules. They should be recorded before implementing the dependent features.

| **Decision**            | **Question / recommended starting point**                                                                                                                                                                                                                                 |
|-------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Manager joining         | Use invite acceptance plus explicit admin approval. Decide how a canceled or expired invitation is renewed and whether either admin can remove the other admin (recommended: prohibit independent admin removal).                                                         |
| Lifecycle and retention | Define read/write behavior for completed and archived workspaces, grace period, export availability, physical deletion and guest/media link access after archival. Recommended default: archived management data is read-only; links follow an explicit retention policy. |
| Public website          | Define which wedding information is public, which sections require a guest link and whether unpublishing the public site leaves invitation links active.                                                                                                                  |
| RSVP deadline / metrics | Decide whether guests can edit after the deadline and how mixed event responses map to unique guest dashboard statuses; members may still manually update responses.                                                                                                      |
| Link entitlement        | Define expiration and regeneration/revocation rules, photographer album scope, allowed guest album access and treatment of forwarded links. Recommended default: event-album access follows assigned events where private.                                                |
| Import/export           | Confirm spreadsheet column mapping, duplicate match rule, full wedding export format, filters and large import handling.                                                                                                                                                  |
| Media                   | Define file types, upload and bulk-download limits, uploader label displayed to guests, and policy for taking down inappropriate photos.                                                                                                                                  |
| Design assets           | Finalize available regional ceremony templates, their contents, initial website designs and standard invitation layout.                                                                                                                                                   |
| Provider configuration  | Choose email and file-storage providers and verify Google/YouTube credentials, use terms and operational cost constraints.                                                                                                                                                |
| Engineering targets     | Confirm performance workload, test data sizes, security mechanisms, timezone handling (India default), accessibility validation, storage and recovery strategy.                                                                                                           |

# 8. Release validation and sequencing

## 8.1 Recommended implementation increments

This sequence is a suggested engineering approach for learning and dependency management; the approved 16-module scope remains unchanged. The PRD does not commit to dates or a particular technology stack.

| **Increment**            | **Modules and outcome**                                                                     |
|--------------------------|---------------------------------------------------------------------------------------------|
| 1\. Foundation           | M01–M03: secure authentication, shared workspace and admin-controlled member collaboration. |
| 2\. Planning             | M04–M06, M10: dashboard, ceremonies, tasks and expense tracking.                            |
| 3\. Guests               | M07–M09, M13: guest import and allocation, links, RSVP and email reminders.                 |
| 4\. Website and vendors  | M11–M12: discovery, shortlist and configurable published wedding website.                   |
| 5\. Memories and closure | M14–M16: live/recorded videos, protected gallery, exports and lifecycle controls.           |

## 8.2 End-to-end release acceptance

1.  Register both admins, create one workspace, invite and approve a manager, and prove that the manager cannot add/remove members or change workspace lifecycle.

2.  Create events from a regional template and a custom event; add tasks and expenses and reconcile dashboard metrics.

3.  Import individual/family guests, detect duplicates and allocate different events. Generate individual links; verify an unassigned private event is inaccessible.

4.  Send a standard email invitation, update event-level RSVP from a guest link, manually update a response and exercise manual and scheduled reminders.

5.  Use vendor discovery with a valid or test provider configuration, view available details, save a shortlist note and remove a favorite; verify no booking/payment flow.

6.  Customize, publish, update and unpublish a wedding website. Verify public content cannot expose private guest or gallery information.

7.  Add a live and recorded link; simulate unavailable playback. Upload photos as a member, guest and photographer, verify immediate visibility, authorized downloads and denied access for public/invalid links.

8.  Export guest and expense data, exercise admin-only archive/delete workflow in a test workspace, and verify the agreed data/link lifecycle policy.

9.  Validate responsive layouts, authorization, invalid tokens, upload safety, failed-provider handling, retry behavior and core accessibility criteria.

## 8.3 Definition of done

- Each module satisfies its functional requirements and acceptance criteria, including negative authorization tests.

- Core end-to-end journeys execute successfully in a test environment; no known critical access-control or data-leak defects remain.

- Required external services are configured or explicitly identified as using a documented test substitute; no unavailable provider is represented as working in production.

- Responsive guest and management experiences, data export and lifecycle behavior are tested with representative data.

- Project documentation explains setup, environmental configuration, external integrations, known limitations and the validated release scope.

# 9. Revision and approval

| **Revision** | **Date**    | **Summary**                                                                                                                                                                                                                            |
|--------------|-------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1.0          | 21 Dec 2026 | Consolidates the approved product discovery scope, role model, 16 modules, three portals and proposed Google Places integration into a formal PRD. Non-functional targets and open implementation decisions are explicitly identified. |

Scope changes after this baseline should be recorded as explicit additions, removals or revisions to requirement IDs. The next step is UI/UX and high-level design, followed by low-level design, database and API design. No implementation is asserted by this PRD.
