# Registration test report

**Phase 2.1.8 Batch 3B · 2026-12-29 · Passed for development and test**

The [registration feature](../features/Registration.md) passed the automated checks below. This review covers account creation under FR-01-01 and the applicable responsive and accessibility requirements in the [PRD](../Product%20Requirements%20Document.md). It excludes login, sessions, production infrastructure and formal accessibility certification.

## Environment and results

Windows desktop, Node.js 24.20.0, npm 12.0.2, Next.js 16.5.3 and Playwright 1.66.1. Use the [setup and replay instructions](../../README.md#browser-tests) with dedicated test credentials. The headed run used the isolated Next.js development server. The production build was checked separately.

| Run                                                                              | Result                           | Coverage                                                                                      |
| -------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run test:auth`                                                              | 26 passed                        | Model, credential handling, request and response contracts, client recovery and log redaction |
| `npm run test:registration:atlas`                                                | 1 passed                         | Loopback HTTP, concurrent registrations, unique index, throttling and cleanup                 |
| `npm run test:e2e -- --headed`                                                   | 94 passed in 3 minutes           | Chrome 40, Firefox 27, WebKit 27                                                              |
| [Postman collection](../postman/Registration.postman_collection.json) via Newman | 9 requests, 28 assertions passed | 405, two 403 cases, 201, 409, 422, 400, 415 and 429                                           |
| `npm run check`                                                                  | Passed                           | ESLint, type checking and production build                                                    |

The 121 Node and Playwright tests exclude Postman assertions. The 24 axe scans are included in the browser tests. Newman ran against the exported route through a temporary loopback HTTP server with a fresh limiter. The created account was deleted by ID and normalized email and its absence verified.

## Follow-up verification on 2026-12-29

The original run above preceded the index recovery fix. The expanded offline suite passed all 27 tests. The new regression uses Mongoose's real initialization cache with a simulated one-time network failure. The first request returned 503 without writing. The next request retried unique index creation and returned 201 with one insert.

ESLint passed alongside all three headed Chrome database tests (`npm run test:e2e:db -- --headed`). ESLint now ignores Playwright results, HTML reports and blob reports. Type checking and formatting of the changed files passed. The remaining browser cases were outside this focused rerun.

## Browser and database coverage

Chrome exercised real registration against `mmm_test` with synthetic data, including keyboard submission, duplicate prevention, dropped responses, corrected email and retry. Checks compared response and stored fields, verified Argon2id hashes and timestamps, and confirmed cleanup. Only Chrome ran the full simulated error matrix. Browser-only cases intercepted or avoided registration requests.

All three browsers passed the following checks.

- [13 viewport sizes](../../tests/e2e/helpers/viewports.ts) from 320 to 1920 CSS pixels, including 360×800, 768×1024, 1440×900 and widths around responsive breakpoints. Tests check overflow, field overlap, password controls and desktop photograph loading.
- 200% text enlargement at tablet width and at 1024×720, 1024×600, 1152×648 and 1280×600. Batch 2B also checked Chrome at 200% browser zoom separately.
- Forward and reverse keyboard navigation, password visibility, validation descriptions, focus on errors and success, reduced motion and homepage navigation.
- Zero violations in the selected axe WCAG rules across initial, invalid, server-error and success states at 375px and 1280px in each browser.

## Defects and regression coverage

| Finding                                    | Resolution and evidence                                                                                                                                  |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inconsistent name lengths and email limits | Shared schema and model checks cover supplementary characters, 1/2/100/101 name boundaries and 254/255 email lengths.                                    |
| Unrelated address in a successful response | The client checks normalized addresses. A simulated mismatched 201 requires manual recovery. Retry mocks use the submitted email.                        |
| Model errors and diagnostics               | Tests distinguish safe 422 field feedback from internal 500 failures and check that diagnostics exclude sensitive values.                                |
| Shared helper assumed creation             | Regression cases cover 200, 201, 202 and a bodyless 204. Registration still returns 201.                                                                 |
| Retry timing and cleanup races             | Controlled time checks 20-second timeout, four-second cooldown and 30 seconds without automatic retry. Held requests are cancelled on failed assertions. |
| Desktop clipping and misleading progress   | Enlarged promotional content stays visible. Invalid submissions produce field errors without a progress announcement or POST.                            |

## Remaining manual review

- On physical phones and Safari, check the on-screen keyboard, autofill, rotation, scrolling and focus at enlarged text sizes. Desktop viewports and WebKit provide partial coverage.
- With Narrator or NVDA, submit an empty form, confirm field labels and errors are spoken without a creation announcement, then submit valid synthetic details. Check pending speech, duplicate-email correction and success heading focus. No human listening test was performed in this run.
- Resolve the [launch prerequisites](../features/Registration.md#before-public-use) before accepting real accounts.
