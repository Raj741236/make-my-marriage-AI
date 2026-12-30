# Login preview test report

Phase 2.2.3C.3 completed on 2026-12-30. The preview runs locally with fictional credentials. Real authentication and session handling remain outside this test scope.

## Automated results

The full headed run took 6.1 minutes with two workers. All 284 browser checks passed without retries or skips.

| Browser | Login | Registration and shared pages | Passed |
| ------- | ----: | ----------------------------: | -----: |
| Chrome  |    64 |                            40 |    104 |
| Firefox |    63 |                            27 |     90 |
| WebKit  |    63 |                            27 |     90 |
| Total   |   190 |                            94 |    284 |

All 30 offline authentication tests and the isolated Atlas registration API test passed, bringing the total to **315**. Lint, TypeScript, formatting and the production build passed.

## Coverage

- [Login states](../../tests/e2e/login-states.spec.ts) cover password masking on click and Enter, clearing on completion, validation on resubmission, retained entries after failure, manual retry, duplicate protection and cancellation. The isolated server can simulate a service rejection.
- The privacy check looks for fictional email and password markers in request URLs and bodies, navigation, console messages, local and session storage, and cookies. No markers were detected in the tested completion flow.
- [Validation](../../tests/e2e/login-validation.spec.ts), [keyboard navigation](../../tests/e2e/login-keyboard.spec.ts) and [accessibility](../../tests/e2e/login-accessibility.spec.ts) cover pointer stability, visible focus, selected axe rules, reduced motion and live-region updates.
- [Responsive checks](../../tests/e2e/login-responsive.spec.ts) cover short screens, text enlargement and result visibility. A disposable Chrome profile also tested 200% browser zoom.

## Manual checks and limits

Windows Narrator in Chrome previously read the required-field and invalid-credentials errors. On the final production build, it read completion on both attempts. A distinct spoken “Logging in…” could not be confirmed during the 1.5-second wait. Automated checks verified the status text update. Physical phones, Safari and native zoom outside Chrome remain unverified.

## Reproduce

Follow the [browser setup](../../README.md#browser-tests) with dedicated `mmm_test` credentials. The registration tests create and clean up synthetic records. Run from the repository root.

```sh
npm run test:e2e -- --headed --workers=2
npm run test:auth
npm run test:registration:atlas
npm run check
npm run format:check
```
