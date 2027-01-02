# Make My Marriage — Project status

## Current progress

The scaffold, public landing page and development and test databases are ready. Visitors can explore the product at `/` using sample wedding data.

**Registration** — The form at `/register` creates accounts through the registration API in development. Use fictional details and a unique test password. Success returns users to the homepage via a link.

**Phase 2.1 complete for development and testing** — The [registration guide](features/Registration.md) and [test report](testing/Registration%20Test%20Report.md) cover the implementation, verification and launch prerequisites. Physical devices, Safari and spoken screen reader feedback remain unverified. Draft legal copy, consent handling, abuse protection and production configuration remain open.

**Phase 2.2.4** — [Login and logout](features/Login.md) use real credentials and database-backed sessions in development and testing. The homepage shows the signed-in name and logout action. A new login replaces the previous session.

**Development email** — [Gmail SMTP](features/Recovery.md#gmail-smtp-for-development) supports recovery for registered addresses without individual AWS setup. The recipient confirmed delivery and a successful password reset.

**Phase 2.3.2** — [Password recovery](features/Recovery.md) works in development and testing. Visitors can request a link, read it in local Mailpit, reset their password and sign in again.

**Phase 2.3.3C** — Password recovery supports Mailpit and opt-in [Amazon SES sandbox delivery](features/Recovery.md#amazon-ses-sandbox). Local delivery defaults to Mailpit and browser tests enforce it. The SDK successfully assumed the restricted role.

**Phase 2.3.3D** — All three recovery messages reached the verified Gmail inbox in a headed Chrome test. Gmail displayed a sender verification warning on each message.

**Phase 2.3.3E** — The [authentication regression and security review](testing/Authentication%20Test%20Report.md) is complete for development. All 295 Playwright cases passed across the full run and focused reruns. All 44 offline and Atlas tests passed.

**Phase 3.2** — The two-step onboarding form collects the couple’s details, date, Indian location and tradition. Refreshing before submission clears the draft.

**Phase 3.3** — The [wedding API](API%20Design.md#m02---wedding-workspace-management) can create and retrieve a signed-in user's wedding. Creation saves the active wedding, creator membership and unpublished website settings together.

**Phase 3.4** — New accounts open `/onboarding`. Submitting the form saves the wedding and opens a confirmation that survives refresh. Members return to a minimal `/dashboard` showing saved details. Restricted weddings show an unavailable message.

**Phase 3.5** — The responsive dashboard greets the signed-in user and shows saved wedding details and a countdown in the wedding timezone. The shared Stitch photograph is a placeholder.

**Phase 4.2** — Reviewed 21 Stitch team screens and implemented the MongoDB invitation model and transactional service. Partner claims admit the second admin. Family claims require approval.

**Phase 4.3** — Wedding creators can queue partner email through the API and check the current delivery attempt. Live Gmail invitation delivery is unverified.

**Phase 4.4** — Both admins can invite family managers, list and filter invitations, resend eligible links and cancel unclaimed invitations through the API. Live family email delivery remains unverified.

**Phase 4.5** — Email invitations resume through registration, login and account switching in the same tab. Partners join directly as the second admin. Family members can check approval at `/pending-approval`.

**Phase 4.6** — Both admins can approve or reject family requests and remove managers through the API. Members can view the team roster. Only admins see email addresses. Task unassignment awaits the task module.

**Phase 4.7** — [Team Members](features/Team.md) is available from the dashboard. Admins manage invitations, requests and managers. Family managers see a read-only roster. Temporary refresh failures preserve open drafts. Late approvals respect navigation away from the team page. Initials stand in for profile photos.

**Phase 4 complete for development and testing** — The final review covered partner and family invitations, permissions, membership removal, responsive layouts and keyboard focus. Native Chrome tab switching after removal passed. Email delivery was tested locally with Mailpit.

**Phase 5.2** — The responsive Events screens at `/events` include tradition selection, ceremony drafts, custom events, list, itinerary and calendar. Phase 5.5 replaces the temporary preview.

**Phase 5.3** — Six shared ceremony templates are seeded in `mmm_dev`. The MongoDB event model supports editable drafts, scheduled events, completion, cancellation and version checks. Run `npm run seed:ceremonies` after changing template definitions and `npm run test:events:atlas` for the focused checks.

**Phase 5.4** — Administrators and approved managers can manage saved events through the [Events APIs](API%20Design.md#m05---event-management). The [Postman collection](postman/Events.postman_collection.json) includes login and ten event and template requests. Run `npm run test:events:api` for focused Atlas checks.

**Phase 5.5** — Administrators and managers share saved ceremonies. The workspace loads all matching API pages, refreshes on return and supports manual refresh. Editors retain their original version during background refresh. Archived weddings are read-only. Venue links use Google Maps search and banners use local fallback photos.

**Phase 5.6** — The calendar loads the selected month and keeps the selected date in the URL. The itinerary groups saved events by their IST start date. Both views include completed ceremonies and exclude drafts and cancellations.

**Phase 5.7** — The dashboard shows saved event counts, ongoing events and the next three celebrations. Cards open filtered event lists using server time. Refresh updates the wedding title, date and lifecycle alongside event counts. A failed refresh keeps the last summary visible with a retry option.

**Phase 5.8** — Phase 5 is complete for the management workspace. Template selection checks all existing ceremonies and opens the unfiltered list after import. Users can add, replace or remove a map pin. Venue changes clear the old pin by default, while unrelated edits preserve it. Directions use the pin when present and the venue details otherwise.

**Next step** — Phase 6 is planned for guest management. Guest-facing updates, attendance and RSVP visibility (PRD AC-05-02 and AC-05-03) await guest integration. Banner uploads, linked tasks, expenses, videos, albums, reminders and earlier authentication follow-ups remain pending. Deletion blocks detected dependencies.

## Milestone history

### 1. Project scaffold — Complete

Committed on 2026-12-25 in `3626f67`.

- Set up Next.js App Router, TypeScript, Tailwind CSS and shadcn/ui configuration.
- Added local development commands and checks for formatting, linting, types and production builds.
- Added the product requirements, architecture, database and API design documents.

See the [setup and development guide](../README.md) for commands and prerequisites.

### 2. Public landing page — Complete

Committed on 2026-12-25 in `27d93fb`.

- Implemented the responsive [homepage](../app/page.tsx) from Google Stitch, including mobile navigation, a wedding dashboard preview, feature descriptions, planning steps, an FAQ and registration links.
- Added the shared theme, locally hosted Inter and Manrope fonts, wedding photos and reusable branding and navigation components.
- Built five interactive previews covering the dashboard, event calendar, guests and RSVPs, vendor shortlist and photo gallery. These use [sample data](../src/modules/landing/sample.ts). The homepage describes expense tracking without showing sample financial figures.

Formatting, lint, type checks and the production build passed during implementation. Browser checks covered mobile and desktop layouts, navigation, keyboard controls, previews, image loading, FAQs and hover behavior.

### 3. Development and test databases — Complete

Verified on 2026-12-28.

- Created the Make My Marriage Atlas project and a single free cluster in AWS Mumbai. Restricted network access to the current development IP.
- Configured `mmm_dev` and `mmm_test` with separate database-scoped users and local credentials. Added a [Mongoose connection helper](../src/lib/db.ts) that reuses connections.
- Verified read, write, cleanup and connection reuse in both environments. Atlas denied access to the opposite database for each user. Only an empty `_connection_checks` collection remains in each database.

### 4. Registration frontend preview — Complete

Verified on 2026-12-28 and committed in `dedba6a`.

- Built the responsive [registration form](../src/modules/auth/components/register-form.tsx) using the existing rings logo and local ceremony photograph. Added draft Terms of Service and Privacy Policy pages.
- Added React Hook Form and Zod validation, independent password visibility controls, a 12–128 character password rule and loading and preview completion states.
- Checked layouts from 320px to 1440px and exercised validation, password matching, draft links, submission and reset on mobile and desktop. No registration request was sent.

### 5. MongoDB User model — Complete

Verified on 2026-12-28.

- Added the [connection-specific User model](../src/modules/auth/models/user.model.ts) with strict validation, automatic timestamps and optional profile fields. The model derives a unique normalized email on creation. Email changes are disabled pending a verified change flow.
- The credential service hashes passwords with node-argon2 and uses `User.create()` for registration. Password changes require an authorized caller and use document saves. The model checks the encoded format, excludes hashes from default reads and removes them from normal serialization.
- Profile queries force validation. Credential query updates, upserts, replacements, pipelines and batch writes are unsupported. Run `npm run test:auth` for offline regression checks. Synthetic account creation, duplicate rejection, password changes and cleanup were verified in `mmm_test`.
- Verified the unique index in `mmm_test.users`, model reuse, field validation, timestamps, hash redaction and duplicate handling, including concurrent writes. Removed all synthetic records. Development data was untouched.

### 6. Registration API — Complete

Verified on 2026-12-28.

- Added [POST /api/v1/auth/register](../app/api/v1/auth/register/route.ts) with first-party request checks, bounded JSON parsing, strict validation, throttling and safe response bodies. The endpoint calls the credential service without creating a session or wedding.
- Ran offline regression tests and verified account creation, password hashing, concurrent duplicate handling, throttling and cleanup over HTTP using `mmm_test`. Ran the [Postman collection](postman/Registration.postman_collection.json) against the handler with a mocked database.
- Local requests share a single five-attempt hourly limit. Per-IP enforcement requires a trusted proxy. See the [setup guide](../README.md#registration-api) before deployment.

### 7. Registration frontend integration — Complete

Verified on 2026-12-28.

- Connected the [form](../src/modules/auth/components/register-form.tsx) to the [registration client](../src/modules/auth/api/register.ts). Only name, email and password are submitted. Added pending and success states, duplicate submission protection, field errors and retry guidance.
- Updated the draft terms and privacy pages to describe test account creation. The acknowledgement remains browser-only. Registration does not establish a session.
- Limited normalized registration emails to 254 characters in the form and API. Added specific guidance for HTTP 403 and 413.
- Passed 21 offline auth tests, lint, type checking, production build and formatting checks. Exercised the built UI in Chrome at 390px and 1440px through a local HTTP bridge to the registration route. Verified single creation on double-click, password hashing, duplicate rejection, focus and fixture cleanup in `mmm_test`. Simulated throttling, validation and network failures in the browser.

### 8. Registration regression testing and final review — Complete for development

Verified on 2026-12-29.

**Batch 1 complete** — Phase 2.1.8 Batch 1 passed five Chrome tests alongside a production build on 2026-12-29. [Browser test instructions](../README.md#browser-tests) cover setup and replay. The suite exercises double-click and keyboard registration through Next.js, pending and success states, homepage navigation, refresh, blocked invalid submissions and password visibility. It verified normalized records and cleanup in `mmm_test`. A regression test checks that a cancelled submission and duplicates cannot reach the API. Run `npm run test:e2e:validation` without Atlas credentials.

**Batch 2A complete** — On 2026-12-29 all 15 headed Chrome tests passed. Nine browser-only scenarios cover HTTP errors, lost connectivity, malformed responses, the client timeout and recovery. A live registration test drops the response after a successful write, verifies that the browser waits for a manual retry, checks duplicate rejection and registers a corrected address. Database tests compare public response fields with stored records, verify Argon2id hashes and timestamps and confirm fixture cleanup in `mmm_test`. The separate Atlas concurrency test, 21 offline auth tests, lint, type checking, formatting and production build passed.

**Batch 2B complete** — On 2026-12-29 all 90 headed Playwright checks passed across Chrome (38), Firefox (26) and WebKit (26). The production build passed 39 checks including four desktop sizes at 200% text enlargement, monitoring for transient progress announcements on invalid submissions and checking the email sent on each retry. The isolated test server passed the remaining 51 checks, including live registration and cleanup. Coverage includes layouts from 320px to 1920px, reduced motion, keyboard navigation, error recovery and homepage FAQ navigation. The 24 axe scans reported no violations under the selected WCAG rules. A separate Chrome check at 200% browser zoom showed all five validation errors without horizontal overflow. The 21 offline tests, lint, TypeScript, formatting and production build passed.

The registration layout now gives the photograph a desktop-only source, improves input contrast, enlarges the checkbox and mobile home link, announces progress and keeps links keyboard-reachable in WebKit. The three Next.js photo and scrolling warnings did not recur. Physical devices, Safari and screen readers still need manual review.

**Batch 3 complete** — Reviewed registration against requirements, code quality and security. Aligned Unicode name and email validation across layers, checked the returned email before confirming success, separated correctable model errors from internal failures and added safe diagnostics. Added 360×800 coverage. All 94 headed tests, 26 offline tests, the Atlas integration test and 28 Postman assertions passed. Lint, TypeScript and production build passed. See the [test report](testing/Registration%20Test%20Report.md) for scope and manual follow-up.

### 9. Login layout and reusable components — Preview complete

Verified on 2026-12-29.

- Phase 2.2.2 replaced the placeholder with a [login page](../app/%28auth%29/login/page.tsx) and [login form](../src/modules/auth/components/login-form.tsx). The shared authentication layout supplies branding, navigation and the desktop wedding photo.
- Visitors can toggle password visibility, open registration, return home and visit the temporary password recovery page. Submitting displays a preview notice. No login API or session is active.
- All 12 [headed login checks](../tests/e2e/login-layout.spec.ts) passed in Chrome, Firefox and WebKit. Coverage includes 320px, 390px and 1440px layouts, axe scans, hover styling, keyboard interaction and navigation. Lint, TypeScript and production build passed.

### 10. Login inline validation — Phase 2.2.3A complete

Verified on 2026-12-29.

- Connected React Hook Form to the [login schema](../src/modules/auth/schemas/login.ts). Email uses the shared normalization and 254-character limit. Passwords must be nonempty and whitespace is preserved. Valid submissions still display a local preview.
- Passed 30 offline authentication tests and 18 headed login checks across Chrome, Firefox and WebKit, including [field correction, mobile focus and accessibility](../tests/e2e/login-validation.spec.ts). Lint, type checking, formatting and production build passed.
- Reserved space for wrapping login errors so blur validation keeps controls under the pointer. The follow-up run passed all 72 headed browser checks, including 36 pointer cases at 320px and 1440px. All eight original click scenarios also passed in production Chrome with normal motion.

### 11. Login loading and simulated authentication — Phase 2.2.3B complete

Verified on 2026-12-29.

- The [login form](../src/modules/auth/components/login-form.tsx) masks the password, announces progress after validation and prevents repeated submissions. The [temporary simulation](../src/modules/auth/services/login-preview.ts) uses only the normalized email and cancels on navigation.
- Invalid credentials focus an alert and preserve both entries for correction. Editing either field dismisses the alert. A completed preview leaves the visitor signed out. Real authentication and password recovery remain pending.
- All 84 headed browser checks passed across Chrome, Firefox and WebKit, including [preview timing, duplicate prevention, recovery and cancellation](../tests/e2e/login-states.spec.ts), pointer interactions and registration regressions. All 30 offline authentication tests, lint, type checking, formatting and production build passed.

### 12. Login responsive testing and zoom — Phase 2.2.3C.1 complete

Verified on 2026-12-30.

- Fixed horizontal overflow at 320px with doubled text and overlapping desktop headings on login and registration. Narrow layouts allow wrapping, and heading line height scales with text. Long login placeholders use an ellipsis while labels remain visible.
- Tested [five login states](../tests/e2e/helpers/login-layout.ts) across [13 standard and six enlarged viewports](../tests/e2e/login-responsive.spec.ts) in Chrome, Firefox and WebKit. Verified [200% browser zoom](../tests/e2e/login-zoom.spec.ts) in a disposable Chrome profile using CSS viewport width and pixel ratio.
- All 154 headed checks passed, including 58 login layout and zoom checks, 42 login validation and pointer checks, and 54 registration layout checks. Lint, type checking, formatting and production build passed. Mobile coverage used desktop viewports. Physical phones, Safari and native zoom outside Chrome remain unverified.
- Follow-up keyboard fixes preserve deliberate navigation and reveal the result when focus stays with the submitting form or drops to the page. The tests no longer scroll results into view. All 85 headed login responsive, zoom and state checks passed, including Enter at 320×568, 390×420 and 568×320 and Tab during both outcomes. Six additional keyboard checks passed in production Chrome.
- The focused Create an account link now stays visible when either result shifts the layout. All 21 focused keyboard checks passed across the three browsers, including both outcomes at 320×568 and 390×420. Production Chrome also confirmed full link visibility after both outcomes at 320×568.

### 13. Login keyboard navigation and accessibility — Phase 2.2.3C.2

Tested on 2026-12-30.

- Fixed clipped focus outlines on short screens. [Keyboard tests](../tests/e2e/login-keyboard.spec.ts) cover forward and reverse navigation at six viewport sizes, password visibility, error correction and navigation to registration.
- All 60 headed checks passed across Chrome, Firefox and WebKit, including 21 short-screen regressions and nine registration checks. [Login accessibility tests](../tests/e2e/login-accessibility.spec.ts) found no violations of the selected axe rules across five states at 375px and 1280px. They also verify reduced motion and live-region updates.
- Windows Narrator in Chrome read both required-field errors and the incorrect-credentials alert. Browser focus moved to the address bar during the check, so spoken progress and completion remain unverified. Physical phones and Safari still need manual review.
- Follow-up tests covered enlarged focus outlines and isolated the preview delay from unrelated browser timers. All 75 headed checks passed, followed by 27 focused checks after the final timer adjustment.

### 14. Login frontend review and regression — Phase 2.2.3C.3 complete

Verified on 2026-12-30.

- Every submission masks the password. Preview completion clears it, and failure preserves entries for manual retry. Shared password inputs disable spellchecking, autocorrection and capitalization.
- All 284 headed checks, 30 offline tests and one Atlas integration test passed. The [test report](testing/Login%20Test%20Report.md) records coverage and manual limits. Real login, sessions and password recovery remain pending.

### 15. Login and authentication — Phase 2.2.4 complete for development and testing

Verified on 2026-12-30.

- Replaced the simulation with login, session and logout endpoints. Argon2id verification, request limits, session-bound CSRF protection, digest-only session storage and expiry checks are in place. The homepage supports desktop and mobile logout.
- The [test report](testing/Login%20Test%20Report.md) covers 35 offline checks, two Atlas integration tests, 284 headed checks and the focused reruns. One intermittent WebKit focus outline failure could not be reproduced in four subsequent runs.
- The registration Postman collection now includes login through logout. The [login guide](features/Login.md) records local cookie settings, session behavior, process-local limits and deployment prerequisites.

### 16. Password recovery and Mailpit — Phase 2.3.2 complete for development and testing

Verified on 2026-12-31.

- Added the request, resend, validation, reset and completion screens. Mailpit captures reset links and password change notifications locally. The [setup guide](../README.md#password-recovery-with-mailpit) explains how to run it.
- Only the latest link works, once, for 15 minutes. A MongoDB transaction consumes the token, updates the credential and removes the account's sessions together. Delivery runs after the response and has no durable retry queue.
- Follow-up checks passed for concurrent login during reset and for both password fields staying masked through submission and service failure. Sessions now require the credential version verified at login. Older unversioned sessions require a fresh login.
- All 11 recovery checks passed, including the Chrome and Mailpit flow, Atlas expiry, rollback and concurrent reset checks, and browser scenarios with axe scans across Chrome, Firefox and WebKit. All 15 targeted login navigation checks, 35 offline auth tests, the Atlas login regression, lint, type checking, formatting and production build passed. The full application suite remains pending.

### 17. SES sandbox and local AWS authentication — Phases 2.3.3A and 2.3.3B

Verified on 2026-12-31.

- Confirmed the verified sender and an existing Gmail test delivery in the Mumbai sandbox. Only the project mailbox is currently verified.
- Attached the existing sender policy to the development role. The local AWS CLI profile `mmm-ses-dev` uses the browser-authenticated `mmm-admin` profile and assumes the role for up to one hour. Fresh role authentication succeeded after the old access key was deactivated.
- STS confirmed role assumption. IAM simulation allowed `ses:SendEmail` for the configured Mumbai identity and denied the alternative sender, region and administrative actions tested. Sending a real recovery email through the role remains pending.

### 18. Amazon SES application integration — Phase 2.3.3C

Verified on 2026-12-31.

- Shared text and HTML templates now support local Mailpit and SES in Mumbai. The SES provider verifies the temporary sender role before use and never falls back to another provider.
- Both local provider checks passed. SES requires the STS account and the role ARN to match the configured AWS account. Live STS checks accepted the intended identity and rejected a mismatched account.
- All 41 offline tests and 11 headed recovery suite checks passed. Coverage includes cross-account rejection, mocked SES rejection and throttling, failed-delivery token revocation in Atlas, and a Mailpit recovery journey. Lint, type checking and the production build passed.
- No application email was sent through SES during this phase. Gmail delivery remains unverified. Background email still has no durable retry queue.

### 19. Live Gmail recovery test — Phase 2.3.3D

Verified on 2026-12-31 using an isolated development server, a temporary account in `mmm_dev` and one verified mailbox as both sender and recipient.

- Gmail Inbox showed the first link at 4:14 PM IST, the resend at 4:15 PM and the change confirmation at 4:18 PM. All three displayed a warning that Gmail could not verify the sender. The SES rolling counter went from one to three during the observation window. Delivery was verified directly in Gmail.
- The resend replaced the original link. The latest link worked once, then returned 410. The reset changed the Argon2id hash, incremented the credential version and ended the original session. Both the old password and the old session returned 401. The confirmation email opened login and the new password worked. An unknown address received the generic 202 response.
- Logged out, removed the temporary user and recovery record, verified zero remaining fixture sessions, and stopped the isolated SES server. The regular development server stayed on Mailpit. Delivery to other mailboxes and production sender authentication remain untested.

### 20. Authentication regression and security review — Phase 2.3.3E

Verified on 2026-12-31 using headed Chrome, Firefox and WebKit, isolated Atlas test accounts and Mailpit.

- The first run passed 292/295. Updated the three affected registration checks to require an initial credential version of zero. Added matching generic response and cache checks for known and unknown recovery addresses. After correcting a response read timeout, the final focused run passed 5/5.
- All 41 offline tests and three Atlas integrations passed, along with lint, type checking, formatting and the production build. No application behavior or dependencies changed. No additional SES mail was sent.
- The production dependency audit was clean. The full audit reported two moderate development findings. The [review](testing/Authentication%20Test%20Report.md) records the login cooldown after reset, delivery limitations and production prerequisites.

### 21. Wedding onboarding preview — Phases 3.1 and 3.2

2026-12-31 — Reviewed eight Stitch designs and built the welcome screen, joining instructions, couple and wedding forms and editable preview journey. The form supports a suggested title, Indian locations, IST and six traditions. The Stitch photo URLs required Google sign-in, so the screens reuse local wedding images.

Focused headed Chrome testing passed at 360px and 1440px, covering the signed-out redirect, signed-in entry, validation, custom title preservation, Back navigation and summary. TypeScript and focused lint passed.

### 22. Wedding models and API — Phase 3.3

2026-12-31 — Implemented authenticated POST and GET at `/api/v1/wedding`. Unique membership and administrator slot indexes protect the shared workspace. Fixed a rollback error so concurrent submissions return one 201 and one 409 with a single wedding. GET enforces lifecycle restrictions and unsupported methods return 405 before authentication. All seven tests reported by `npm run test:wedding:atlas` passed against `mmm_test`, along with focused ESLint and TypeScript checks. The frontend still previews drafts only.

### 23. Wedding frontend integration — Phase 3.4

2026-12-31 — Connected creation, confirmation and the dashboard to the wedding API. Session reads now include current membership. Protected pages redirect according to membership, and a late dashboard response no longer overrides logout.

Six focused headed Chrome tests passed, including duplicate tabs, lost confirmation after a committed write, restricted access, returning login and logout during a pending read. Focused ESLint and TypeScript passed.

### 24. Gmail SMTP for development

2027-01-01 — Verified a live password reset through the dedicated Gmail sender. All eight email tests passed. SES remains available and browser tests use Mailpit.

### 25. Dashboard welcome — Phase 3.5

2027-01-01 — Implemented personalized greetings, responsive wedding details and a calendar-day countdown. The local 512 × 279 Stitch photo may appear soft on large displays. Two headed Chrome tests passed with dashboard checks at 320, 390, 768 and 1440px, including refresh, returning login, logout and restricted access. Countdown boundary tests, focused ESLint and TypeScript passed.

The first greeting now follows confirmed creation, including recovery from a lost response. Headed tests verified that revisiting confirmation does not repeat it and used fixed dates for plural, singular, wedding-day and past countdowns.

### 26. Team invitation foundation — Phases 4.1–4.2

2027-01-01 — Added single-use seven-day invitations, resend with token rotation, cancellation, rejection and transactional admission. The service checks expiry on use and records expired states when issuing invitations. Pending requests grant no access. All four Atlas scenarios and their parent test passed with temporary data in `mmm_test` using `npm run test:team:atlas`. Focused lint and TypeScript passed. No emails were sent.

### 27. Partner invitation API and email — Phase 4.3

2027-01-01 — Added the partner invite endpoint, delivery status lookup, branded email and [Postman collection](postman/PartnerInvitation.postman_collection.json). A failed send cancels only its own invitation version. Interrupted attempts can be replaced after five minutes. Seven Atlas checks with mocked SMTP and eight email tests passed, as did focused lint and TypeScript. Background delivery uses Next.js without a durable queue.

### 28. Family invitations and management — Phase 4.4

2027-01-01 — Added family email, admin invitation lists, version-checked resend and cancellation, and a [Postman collection](postman/FamilyInvitations.postman_collection.json). Eleven Atlas checks with simulated SMTP and eight email checks passed, along with focused lint and TypeScript. No real emails were sent.

### 29. Invitation acceptance and authentication — Phase 4.5

2027-01-01 — Added invitation preview, explicit acceptance, status checks and [Postman examples](postman/InvitationAcceptance.postman_collection.json). One headed Chrome journey passed with Mailpit and temporary Atlas accounts. It covered partner registration, lost-response recovery, mobile account switching, pending access restrictions and manager access after service-level approval. All 11 Atlas checks, focused lint and TypeScript passed. Live delivery and admin controls remain untested.

Phase 4.5 follow-up — Family acceptance and wedding creation now coordinate on the same account inside their transactions. Recipients can retry while delivery confirmation is pending without reopening the email. All 13 focused invitation and wedding checks passed, including a concurrent Atlas regression. Headed Chrome verified retry with Mailpit. TypeScript and focused lint passed.

### 30. Administrator approval and member management APIs — Phase 4.6

2027-01-01 — Added the roster, approval, rejection and removal endpoints and [Postman collection](postman/MemberManagement.postman_collection.json). All 18 initial checks in `npm run test:team:atlas` passed, including competing decisions, workspace isolation, immediate access loss and safe reinvitation.

Phase 4.6 follow-up — Roster reads now check the requester before loading profiles. Protected pages recheck membership when revisited. Seven focused member API checks, TypeScript and lint passed. Headed Chrome with Mailpit verified approval and removal with an unchanged session and a simulated focus event. Native tab switching remains unverified.

### 31. Team management frontend and integration — Phase 4.7

2027-01-01 — Connected the responsive team screens and dashboard navigation to the existing APIs. One focused headed Chrome journey passed with temporary Atlas accounts and Mailpit, covering partner and family invitations, resend, cancellation, rejection, approval, read-only mobile access and removal. TypeScript and focused lint passed. Live email delivery and other browsers were outside this check.

### 32. Final team integration review — Phase 4.8

2027-01-01 — All 19 Atlas checks and both headed Chrome journeys passed after fixing focus restoration when closing an invitation dialog with Escape. Added overflow checks at 390 × 844, 768 × 1024 and 1440 × 900. A separate native Chrome check confirmed that a removed manager returned to onboarding on tab activation. Lint, TypeScript and the production build passed. Live email delivery, physical devices and other browsers were outside this review.

### 33. Ceremonies and wedding events frontend — Phase 5.2

2027-01-02 — Added a protected Events preview with six tradition selections, draft and scheduled ceremonies, event actions, list filters, itinerary and calendar. One focused headed Chrome journey passed across desktop, tablet and mobile widths, including validation, rescheduling, cancellation, deletion and reload. TypeScript and focused lint passed. Event persistence, uploads, guest workflows and dashboard metrics remain pending.

### 34. Ceremony templates and MongoDB models — Phase 5.3

2027-01-02 — Added global ceremony templates and wedding-owned events with shared scheduling rules and calendar indexes. The first development seed created six templates and the second changed none. Focused checks passed for repeat seeding, draft independence, overnight scheduling, invalid records and stale edits. Atlas test writes were rolled back. The Events screen still uses local preview data.

### 35. Event management APIs — Phase 5.4

2027-01-02 — Added authenticated template imports, custom events, filtering, calendar queries, versioned edits, cancellation and guarded deletion. Focused Atlas route tests passed, including simultaneous imports, manager removal during a write and midnight boundaries. TypeScript and focused lint passed. Postman scripts and bodies were syntax-checked. The UI still uses preview data and deletion blocks detected dependencies.

### 36. Events frontend integration — Phase 5.5

2027-01-02 — Connected the Events screens to saved templates and versioned event APIs. Two headed Chrome journeys passed against mmm_test, covering persistence, mobile actions, midnight boundaries, lost creation responses, manager edits, IST display and conflict recovery. Focused lint, TypeScript and the overnight schedule check passed. Run `npm run test:e2e:headed -- events.spec.ts --project=chrome` to repeat the browser checks.

### 37. Calendar and itinerary integration — Phase 5.6

2027-01-02 — Added monthly API loading, date history, empty-month navigation and a chronological itinerary. Two focused headed Chrome journeys passed against mmm_test, covering overnight and midnight boundaries, mobile layout, failed refresh recovery, cross-month rescheduling, cancellation and return navigation. Focused lint and TypeScript passed. Repeat with `npm run test:e2e:headed -- events.spec.ts --project=chrome --grep Schedule`.

### 38. Dashboard integration — Phase 5.7

2027-01-02 — Connected the dashboard to a wedding-scoped event summary. It refreshes on tab return, scheduled boundaries and manual request. Guest, task and expense metrics remain future work. TypeScript, focused lint, `npm run test:dashboard:atlas` and both journeys in `npm run test:e2e:headed -- events.spec.ts --project=chrome --grep Dashboard` passed. Coverage includes time boundaries, wedding isolation, admin changes, mobile manager navigation and refresh recovery.

### 39. Final event integration review — Phase 5.8

2027-01-02 — Reviewed management flows against M04 and M05, including wedding isolation, write permissions, version conflicts and linked deletion. All six headed Chrome journeys passed. Fixed hidden template drafts and missing coordinate-only directions, then reran both affected journeys successfully. The model, API and dashboard suites reported 16 passing tests using isolated mmm_test fixtures. ESLint, TypeScript and the production build passed. Guest and media workflows remain deferred.
