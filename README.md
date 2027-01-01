# Make My Marriage

Make My Marriage is a portfolio project for Indian couples and families planning a wedding together. The planned platform covers shared planning, invitations, RSVPs, expenses and private media.

See [Project status](docs/Project%20Status.md) for completed milestones, current limitations and the next planned feature.

## Local setup

Use Node.js 24 (tested with 24.20.0) and npm 12 (tested with 12.0.2). From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the URL printed by Next.js. Check the navigation, product preview tabs and FAQ. Stop the server with Ctrl+C. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

The public landing page runs without database credentials. At `/register`, successful submission creates an account in `mmm_dev` during development. Use fictional details and a unique test password. The draft acknowledgement and password confirmation stay in the browser. After registration, return to the homepage.

### Login and logout

Register a fictional account, then open `/login` and sign in with the same credentials. New accounts open `/onboarding`. Select **Create my wedding**, complete both steps and submit once to save a real development wedding. Reload the confirmation page to see the saved details. Unsaved drafts are cleared on refresh. Members sign in to `/dashboard`. Each account can belong to one wedding. Signing in from another browser replaces the old session. Select **Forgot password?** to recover the account.

## Password recovery with Mailpit

1. Install [Mailpit](https://github.com/axllent/mailpit/releases/tag/v1.35.1) on PATH or extract the Windows x64 executable to `.tools/mailpit/mailpit.exe`. The binary is ignored by Git.
2. Run `npm run mailpit` once and leave it running. The launcher binds SMTP to `127.0.0.1:1025` and the [local inbox](http://127.0.0.1:8025) to loopback. It clears inherited Mailpit configuration and sets a one-hour retention limit.
3. In another terminal run `npm run dev` with your development database. Open [Forgot password](http://localhost:3000/forgot-password), enter a fictional registered address and open the latest email in Mailpit. Use the link within 15 minutes. A successful reset signs the account out and sends a confirmation to the same inbox.
4. With Mailpit running and dedicated test credentials in `.env.test.local`, use `npm run test:e2e:recovery -- --headed`. The full browser suite also requires Mailpit.

The defaults in `.env.example` work on port 3000. For another port set both `APP_URL` and `APP_ORIGINS` to the local origin without a trailing slash. Keep the inbox private and use fictional data. See the [recovery guide](docs/features/Recovery.md) for API behavior and limits.

For real development email, follow the [Amazon SES sandbox setup](docs/features/Recovery.md#amazon-ses-sandbox). Mailpit remains the default and Playwright always uses it. The offline `npm run test:auth` suite mocks AWS.

See the [login guide](docs/features/Login.md) for cookies, session expiry, login limits and API requests. Production database access remains disabled by design. Use `npm run dev` with `mmm_dev` for local use.

## Registration API

The [registration endpoint](app/api/v1/auth/register/route.ts) **does create accounts**. The registration form calls this endpoint directly. Run `npm run dev` with development credentials and send `POST /api/v1/auth/register` with these headers and a JSON body of at most 8 KiB.

```http
Content-Type: application/json
Origin: http://localhost:3000
X-MMM-Request: 1
```

```json
{
  "name": "Sample Planner",
  "email": "planner@example.com",
  "password": "fictional-sample-only"
}
```

Only these three fields are accepted. Names must contain 2–100 Unicode code points after trimming, emails are limited to 254 characters after trimming and lowercasing, and passwords must contain 12–128 characters. A successful request returns HTTP 201 with `success` and `data` containing only the account ID, name and email. It does not start a session or create a wedding.

Use `X-Request-Id` for troubleshooting. Errors include the same `requestId` and a safe `error` object. Expect 400 for malformed JSON, 403 for invalid origin or headers, 405 for unsupported methods, 409 for a duplicate email, 413 for oversized bodies, 415 for non-JSON requests, 422 for invalid fields, 429 with `Retry-After` for throttling, 503 for database outages and 500 for unexpected failures.

### Local checks and Postman

- `npm run test:team:atlas` uses temporary accounts in `mmm_test` and mocked SMTP. No email is sent.
- Import [FamilyInvitations.postman_collection.json](docs/postman/FamilyInvitations.postman_collection.json) and send requests individually with local Mailpit, cookies enabled and private environment variables `adminEmail` and `adminPassword` for either test admin. Sign in, invite a fictional family member, list invitations and check delivery. Wait for success and at least 60 seconds from queueing before resending. Review the current invitation before canceling. The collection retains the ID and version from the last successful send. Gmail and SES configurations attempt real delivery.
- Import [PartnerInvitation.postman_collection.json](docs/postman/PartnerInvitation.postman_collection.json) separately. Use local Mailpit and a fictional wedding creator with an empty partner slot. Set `adminEmail` and `adminPassword` in a private Postman environment, enable cookies and run the three requests in order. Repeat only the status request to check progress. This logs the account in and creates a real development invitation. With Gmail or SES enabled it attempts external delivery. The acceptance page is planned for Phase 4.5.

- `npm run test:auth` runs the authentication schema, user model, client and API checks offline.
- `npm run test:login:atlas` tests session replacement, expiry, logout and throttling with temporary records in `mmm_test`.
- `npm run test:registration:atlas` uses the dedicated test credentials in `.env.test.local`. It exercises the route over loopback HTTP and removes its synthetic accounts. It never needs a running Next.js server.
- Import [Registration.postman_collection.json](docs/postman/Registration.postman_collection.json) into Postman and run the collection once in order with a fresh development server. The default `baseUrl` is `http://localhost:3000`. This creates **one synthetic account in mmm_dev** and intentionally reaches the registration limit. Keep cookies enabled so the final requests can log in, read the session and log out. Use only a local development URL without a trailing slash.

### Browser tests

Install dependencies with `npm ci`, have Google Chrome installed and run `npx playwright install firefox webkit` for the additional browser engines. Run commands from the repository root. The full suite needs Mailpit and a dedicated `mmm_test_user` connection to `mmm_test` in `.env.test.local` for live registration, session and recovery tests.

- `npm run test:e2e:validation` runs browser checks without reading database credentials or connecting to Atlas.
- `npm run test:e2e -- --headed --project=chrome onboarding.spec.ts` checks wedding creation, recovery after a lost response and membership routing using temporary accounts in `mmm_test`.
- `npm run test:e2e:errors` simulates HTTP and network failures without Atlas. Playwright advances browser time to check the 20-second timeout, the four-second retry delay and a 30-second window without automatic retries.
- `npm run test:e2e:db` runs the Chrome tests that write to `mmm_test`. To watch just these tests with slowed actions, use `npm run test:e2e:headed -- registration-database.spec.ts registration.spec.ts`.
- `npm run test:e2e:responsive` checks login and registration layouts from 320px through 1920px, including breakpoint boundaries, 200% text size and desktop-only photograph requests. Empty-form screenshots under `test-results/` last until the next run.
- `npm run test:e2e:responsive -- --headed --grep login` replays the five login states across 13 standard viewports and six enlarged layouts in Chrome, Firefox and WebKit. Text enlargement doubles the root font size. A separate Chrome test changes page zoom to 200% in a disposable profile and verifies both CSS viewport width and device pixel ratio. It uses Chrome's appearance settings and needs a desktop window wide enough to show the split layout at 100%.
- `npm run test:e2e:a11y` checks login and registration keyboard journeys, visible focus, reduced motion, validation feedback and selected axe rules. Login scans cover the default form, field errors, loading, rejected credentials and service outages at 375px and 1280px. Registration scans cover the initial, invalid, server-error and success states.
- `npm run test:e2e:a11y -- --headed login-responsive.spec.ts --grep "accessibility|keyboard|respects Tab|live region|WCAG"` includes the short-screen result visibility and focus preservation regressions. Playwright holds the login response for the pending scan. A DOM observer checks status updates independently of spoken output.
- `npm run test:e2e:browsers` checks mocked login requests, registration validation, reduced motion, recovery, home navigation and FAQ interactions without database credentials. Use `npm run test:e2e:browsers -- --headed --grep login` for the login checks alone.
- `npm run test:e2e:headed` opens Chrome, Firefox and WebKit in sequence. Use `npm run test:e2e -- --headed` for a replay at normal speed.
- `npm run test:e2e` runs the same checks in the background.
- `npm run test:e2e:ui` opens Playwright's interactive test runner.

Append `-- --headed` to any focused suite to watch it, or add `--project=firefox` after the separator to select a browser. Playwright uses a temporary Firefox profile with 1:1 CSS pixel scaling for Windows breakpoint tests. Phone sizes use desktop browser viewports. WebKit coverage and automated WCAG checks still leave physical device, Safari and screen reader testing for manual review.

Playwright starts a separate Next.js development server on `http://127.0.0.1:3127`. Leave this port free. Each run copies the application into the ignored `.next-e2e/` workspace with its own `next-env.d.ts` and build output. Restart the runner after application edits to refresh the copy. The launcher sets `MMM_E2E=1` and clears inherited database settings. Do not add this flag to your usual development environment.

The Enter registration test continues through real login, refresh, a second browser session, mobile logout and desktop login and logout. The database tests verify the response fields against the saved record, normalized email, timestamps and Argon2id hash. One test drops a successful response after the write, retries with different email casing and then registers a different address. The suite uses all five attempts on its isolated server. Restart the test runner before repeating live tests in UI mode.

Let the run finish so each test can drain pending requests, delete only its synthetic records and verify cleanup. Browser-only tests intercept requests. Use `npm run test:registration:atlas` separately for concurrent writes and server-side throttling.

### Registration environment

Set `APP_ORIGINS` to comma-separated exact origins. The non-production defaults are `http://localhost:3000` and `http://127.0.0.1:3000`. The request host must match its origin. Production has no default allowlist or database configuration.

Five POST attempts are allowed per hour after the origin and first-party header checks. The in-memory limiter is bounded, resets on restart and is local to one process. With `TRUST_PROXY=false`, all direct requests share one bucket. For separate per-IP limits, enable `TRUST_PROXY=true` only behind a trusted reverse proxy that overwrites `X-Real-IP` with the client address and prevents direct access to Next.js. Add proxy-level enforcement before public deployment.

## Local MongoDB Atlas setup

The Make My Marriage project uses the free `mmm-cluster` in AWS Mumbai. Allow only your current public IP in Atlas Network Access. If your IP changes, replace the old entry. Keep credentials in the ignored files below. See [.env.example](.env.example) for the URI format.

| Environment | Local file        | Database   | Database user   |
| ----------- | ----------------- | ---------- | --------------- |
| Development | `.env.local`      | `mmm_dev`  | `mmm_dev_user`  |
| Test        | `.env.test.local` | `mmm_test` | `mmm_test_user` |

Each file defines `MONGODB_URI`. Leave it unset in the shell to avoid overriding the selected file. Next.js loads the development file during `npm run dev`. Standalone test scripts must set `NODE_ENV=test` and load `.env.test.local` before connecting.

Use `await connectDatabase()` from [src/lib/db.ts](src/lib/db.ts) in server code. Register models on the returned Mongoose connection. The helper rejects mismatched database names and production access. Use synthetic data in both environments.

## Development commands

| Command                | Purpose                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `npm run dev`          | Start Next.js with development reloads                                                 |
| `npm run lint`         | Check Next.js and TypeScript lint rules with zero warnings allowed                     |
| `npm run typecheck`    | Generate route types and check TypeScript without emitting JavaScript                  |
| `npm run format:check` | Check formatting of the scaffold                                                       |
| `npm run format`       | Format source, configuration and this README while leaving docs and the lockfile alone |
| `npm run build`        | Compile the production application                                                     |
| `npm run check`        | Run lint, type checking and the production build in order                              |
| `npm start`            | Serve the production build locally after a successful build                            |

Before review, run `npm run format:check` and `npm run check`. Start the production server, reload the home page at desktop and mobile widths, and check for console errors. Run `npm run test:auth` for offline user model and credential tests. These use Node’s test runner and a mocked MongoDB driver.

Use [the credential service](src/modules/auth/services/credentials.ts) for registration and authorized password changes. Profile queries support direct assignments, `$set` and `$unset`. Avoid raw collection writes, which bypass model middleware. The model accepts the current node-argon2 encoding profile only. Update the format check and tests before changing the hashing parameters.

## Architecture and layout

The planned modular monolith uses Next.js App Router with TypeScript. Future REST handlers belong under `app/api/v1` and feature code under `src/modules`. Introduce those directories as features arrive.

- [app/](app/) contains the routes, local fonts and Tailwind CSS v4 theme.
- [src/modules/landing/](src/modules/landing/) contains the landing page sections and sample data. Photos are in [public/images/landing/](public/images/landing/).
- [src/lib/utils.ts](src/lib/utils.ts) provides the shadcn/ui class name helper. The alias `@/*` resolves to `src/*`.
- [components.json](components.json) configures shadcn/ui. Shared layout, branding and link components live under [src/components/](src/components/).
- [docs/](docs/) contains the approved designs.

Use npm and keep `package-lock.json` in sync with the pinned dependencies. ESLint 9 is pinned for compatibility with the plugins bundled by eslint-config-next. Upgrade when the plugin chain supports ESLint 10.

## Project documentation

- [Project status](docs/Project%20Status.md)
- [Registration guide](docs/features/Registration.md)
- [Registration test report](docs/testing/Registration%20Test%20Report.md)
- [Login and session guide](docs/features/Login.md)
- [Login test report](docs/testing/Login%20Test%20Report.md)
- [Authentication regression and security review](docs/testing/Authentication%20Test%20Report.md)
- [Product requirements](docs/Product%20Requirements%20Document.md)
- [System architecture](docs/System%20Design%20Architecture.md)
- [Database design](docs/Database%20Design.md)
- [API design](docs/API%20Design.md)
