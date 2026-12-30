# Login preview

Open `/login` with fictional credentials. The browser simulates login for 1.5 seconds and leaves you signed out. It creates no session or database record. Password recovery opens a placeholder.

## Try the form

1. Enter `invalid@example.com` and any nonempty test password. Use **Show password** to check the entry, then press Enter. The password is masked and an incorrect-credentials alert appears after the delay.
2. Change the email to `test@example.com`. The alert clears and the masked password is retained for retry.
3. Submit again. The completion message appears, the email stays populated and the password clears. Submitting again requires a new password.

## Behavior

- The [schema](../../src/modules/auth/schemas/login.ts) trims and lowercases the email for comparison and enforces a valid address of up to 254 characters. Passwords are preserved verbatim. Validation runs on blur and submission, then as errors are corrected.
- The [form](../../src/modules/auth/components/login-form.tsx) masks the password before validation. Password fields disable spellchecking, autocorrection and capitalization even while revealed. Login retains the current-password autocomplete hint.
- The [simulation](../../src/modules/auth/services/login-preview.ts) receives only the normalized email and an abort signal. The form blocks duplicate submissions and cancels the wait on unmount. An unexpected failure displays a generic message and allows manual retry without erasing the entries.
- Keyboard users can use Tab and Shift+Tab to navigate and Space or Enter to toggle visibility. Result messages receive focus unless the user navigated elsewhere during the wait. The status region communicates progress and completion.

## Next step

Replace the simulation with the login endpoint and session handling described in the [API design](../API%20Design.md). Remove the preview-only email behavior and test controls when switching to real authentication. See the [test report](../testing/Login%20Test%20Report.md) for verification and limits.
