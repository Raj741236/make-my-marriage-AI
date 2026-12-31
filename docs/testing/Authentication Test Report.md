# Authentication regression and security review

Phase 2.3.3E · 31 December 2026 · Windows · Node.js 24.20.0 · Playwright 1.66.1

## Results

All 295 Playwright cases passed across the initial run and focused reruns. The 41 offline and three Atlas tests also passed. See [project status](../Project%20Status.md) for the development scope.

| Command                           | Result                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------- |
| `npm run test:auth`               | 41 passed, including mocked AWS identity and delivery checks                       |
| `npm run test:registration:atlas` | 1 passed against the test database                                                 |
| `npm run test:login:atlas`        | 2 passed, including concurrent login and password reset                            |
| `npm run test:e2e -- --headed`    | 292 passed and 3 failed in 11 minutes. Chrome 106/109, Firefox 93/93, WebKit 93/93 |
| `npm run format:check`            | Passed. Both edited test files also passed a separate Prettier check.              |
| `npm run check`                   | ESLint with zero warnings allowed, TypeScript and Next.js production build passed  |
| `npm audit --omit=dev`            | No reported production dependency vulnerabilities                                  |
| `npm audit`                       | Two moderate findings in development dependencies                                  |

### How to reproduce

Follow the [browser setup](../../README.md#browser-tests). Start Mailpit and configure the dedicated Atlas test user for `mmm_test`. Run each command separately from the repository root. Playwright uses one worker, zero retries and a fresh Next.js development server on port 3127. Each run resets server-side rate limits. Browser tests force local mail delivery. No live SES messages were requested in this phase.

### Coverage and corrections

The full run included 190 login, 94 registration and 11 recovery cases, grouped by spec file. The focused rerun used a fresh server and repeated five of those cases. The first rerun passed four, including all three corrected registration tests. The added browser response body read timed out. A separate check found zero matching test users and messages after cleanup. Capturing the real response with `route.fetch()` and forwarding it to the page resolved the timeout. The final focused run passed 5/5. Only tests and documentation changed.

```sh
npm run test:e2e -- --headed --project=chrome registration-database.spec.ts registration.spec.ts recovery-mail.spec.ts
```

- **Registration** — Form validation, pointer and keyboard submission, timeout, retry, duplicate email and response loss. Three Chrome scenarios initially stopped at the same saved-record assertion. The [fixture](../../tests/e2e/helpers/test-accounts.ts) now requires `credentialVersion` to start at zero. It still checks the complete field set, verifies the Argon2id hash and limits public response data to ID, name and email.
- **Login and logout** — Validation, pending and error states, session replacement, expiration, mobile logout failure, stale tabs and CSRF. The [Atlas tests](../../tests/login.atlas.mjs) exercise the race between password verification and session creation.
- **Recovery** — The [Mailpit tests](../../tests/e2e/recovery-mail.spec.ts) cover resend, expiry, delivery failure, rollback, concurrent consumption, confirmation, old session rejection and signing in with the new password. The public response assertion now checks identical generic JSON and `no-store` for known and unknown addresses, in addition to HTTP 202.
- **Browser coverage** — Firefox and WebKit run the browser-only subset. Live browser database workflows, registration failure simulation and actual 200% browser zoom run in Chrome. Responsive views, enlarged text, keyboard checks and selected axe scans supplement functional checks. Desktop emulation does not establish physical-device, Safari or spoken screen reader behavior.
- **Delivery evidence** — Phase 2.3.3D verified two reset links and one confirmation in a single Gmail inbox. All three displayed a sender warning. This earlier observation is separate from the Mailpit regression.

## Code and security review

The review covered the authentication routes, forms, data access, session lifecycle, recovery transport and test isolation. These are source and functional checks. They do not measure resistance to sustained load, guarantee equal response timing or certify a production deployment.

- [Request checks](../../src/lib/api/request.ts) enforce first-party origin and request headers on authentication mutations. JSON inputs are bounded. [Responses](../../src/lib/api/response.ts) disable caching and use request IDs. The public recovery response precedes account lookup.
- [Sessions](../../src/modules/auth/services/session.ts) use opaque tokens, stored digests and credential version checks at creation and use. A fresh login replaces the existing session. Logout validates the session-bound CSRF value.
- [Recovery](../../src/modules/auth/services/password-recovery.ts) stores a digest per user, checks the 15-minute deadline independently of TTL deletion and replaces the digest on resend. The transaction consumes the link, changes the password, increments the version and removes sessions. Users sign in again. These checks follow the [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
- [SES](../../src/lib/email/ses.ts) checks the expected AWS account and assumed role with temporary credentials. Development delivery is opt-in. A failed send revokes the corresponding reset digest. Confirmation failure after commit leaves the changed password intact.

## Follow-up

1. **Before public email delivery** — Configure a project-owned sender domain, verify DKIM and DMARC alignment and repeat inbox checks with separate recipients. See [AWS SES domain authentication](https://docs.aws.amazon.com/ses/latest/dg/send-email-authentication-dmarc.html). The [background callback](../../src/modules/auth/recovery-api.ts) is best effort. Add durable delivery and redacted failure monitoring before relying on it in production. A 202 alone cannot establish delivery.
2. **Before deploying multiple instances** — Replace [process-local limits](../../src/lib/api/rate-limit.ts) with shared enforcement and configure trusted proxy handling. With proxy trust disabled, direct clients share a bucket. Production database access remains disabled.
3. **Recovery experience** — By inspection, the [login failure counter](../../src/modules/auth/login-api.ts) survives a reset. After five failures a valid new password can still encounter HTTP 429 until the 15-minute window ends. Decide whether a successful reset should clear only the account counter and test that policy while retaining client limits.
4. **Dependency maintenance** — npm flagged `minimatch` and `@isaacs/nonrecursive-glob-match` under ESLint tooling. Review the compatible lockfile update separately and repeat both audits and lint. No dependency versions were changed in this review.
5. **Product decisions** — Registration explicitly returns 409 for duplicate addresses. Decide whether to retain that disclosure, finalize legal text and define consent recording. Password recovery demonstrates inbox access for that reset. Registration email verification and signed-in password change remain separate work.
