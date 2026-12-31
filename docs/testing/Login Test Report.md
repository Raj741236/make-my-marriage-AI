# Login test report

## Phase 2.2.4 — Login and authentication

Tested on 2026-12-30 against the local Next.js development server with dedicated Atlas fixtures. The [login guide](../features/Login.md) describes session policy and local configuration.

| Headed browser | First run passed | Total | Result after focused rerun |
| -------------- | ---------------: | ----: | -------------------------- |
| Chrome         |              102 |   104 | All passed                 |
| Firefox        |               88 |    90 | All passed                 |
| WebKit         |               87 |    90 | All passed                 |

The two-worker run passed 277 of 284 checks. Six assertions still expected the retired preview completion text on a simulated outage. They now verify the service alert while preserving keyboard focus and visibility. WebKit also missed the outline on the registration success link once. All 16 serial rerun checks passed, including those seven cases and the updated logout failure test. The WebKit check then passed three additional isolated runs without changes. Its original failure remains unexplained.

- The real [Chrome sign-in journey](../../tests/e2e/helpers/authentication.ts) follows registration via Enter. It covers a wrong password, sign-in, reload, rejected logout, authenticated redirects, session replacement in another browser context, mobile logout, login again and desktop logout.
- A follow-up headed Chrome run passed the expanded journey. At 390×844, touch and keyboard submissions kept the mobile menu open and the error visible after a simulated 503. A second tab replaced the shared cookie while focus refresh was unavailable. The first tab received 403, revalidated and reloaded without repeating logout. A manual retry returned 204 and both tabs were signed out.
- Cross-browser UI checks use intercepted responses for pending, incorrect credentials, network failures, rate limiting, outages and redirects. They also cover keyboard use, validation, text enlargement, responsive layouts, selected axe rules and credential privacy. Chrome includes 200% zoom.
- All 35 offline checks and both Atlas integration tests passed. The [login integration test](../../tests/login.atlas.mjs) verifies database indexes, password handling, concurrent replacement, session-bound CSRF, stale logout, expiry boundaries, inactivity refresh and throttling. Synthetic accounts and sessions were cleaned up.
- All 14 Postman request definitions returned the expected status when replayed against route handlers in Node with temporary test data. The scripts were syntax checked. The Postman application was not run.
- ESLint, TypeScript and the production build passed. The build does not enable production database access. Real Safari, physical devices and speech output for the new login journey remain unverified.

### Repeat the checks

Use the [test database setup](../../README.md#browser-tests). Run the browser suite with a single worker to avoid competing headed windows.

```sh
npm run test:auth
npm run test:login:atlas
npm run test:registration:atlas
npm run test:e2e -- --headed --workers=1
npm run check
npm run format:check
```

## Historical preview results

Phase 2.2.3C.3 completed on 2026-12-30. The preview runs locally with fictional credentials. Real authentication and session handling remain outside this test scope.

### Automated results

The full headed run took 6.1 minutes with two workers. All 284 browser checks passed without retries or skips.

| Browser | Login | Registration and shared pages | Passed |
| ------- | ----: | ----------------------------: | -----: |
| Chrome  |    64 |                            40 |    104 |
| Firefox |    63 |                            27 |     90 |
| WebKit  |    63 |                            27 |     90 |
| Total   |   190 |                            94 |    284 |

All 30 offline authentication tests and the isolated Atlas registration API test passed, bringing the total to **315**. Lint, TypeScript, formatting and the production build passed.

### Coverage

- [Login states](../../tests/e2e/login-states.spec.ts) cover password masking on click and Enter, clearing on completion, validation on resubmission, retained entries after failure, manual retry, duplicate protection and cancellation. The isolated server can simulate a service rejection.
- The privacy check looks for fictional email and password markers in request URLs and bodies, navigation, console messages, local and session storage, and cookies. No markers were detected in the tested completion flow.
- [Validation](../../tests/e2e/login-validation.spec.ts), [keyboard navigation](../../tests/e2e/login-keyboard.spec.ts) and [accessibility](../../tests/e2e/login-accessibility.spec.ts) cover pointer stability, visible focus, selected axe rules, reduced motion and live-region updates.
- [Responsive checks](../../tests/e2e/login-responsive.spec.ts) cover short screens, text enlargement and result visibility. A disposable Chrome profile also tested 200% browser zoom.

### Manual checks and limits

Windows Narrator in Chrome previously read the required-field and invalid-credentials errors. On the final production build, it read completion on both attempts. A distinct spoken “Logging in…” could not be confirmed during the 1.5-second wait. Automated checks verified the status text update. Physical phones, Safari and native zoom outside Chrome remain unverified.
