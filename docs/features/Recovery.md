# Password recovery

See the [authentication regression and security review](../testing/Authentication%20Test%20Report.md) for Mailpit coverage, prior Gmail delivery evidence and production prerequisites.

Follow the [local setup](../../README.md#password-recovery-with-mailpit) first. Mailpit is a development inbox. Anyone who can read it can use the links. Use fictional accounts only.

## Gmail SMTP for development

Use one dedicated Gmail sender for password resets and password change confirmations. Recipients need only a registered app account. No AWS identity setup is involved.

1. Enable 2-Step Verification on the sender and create a [Google app password](https://myaccount.google.com/apppasswords).
2. In the ignored `.env.local`, set `EMAIL_PROVIDER=gmail`, set `EMAIL_FROM="Make My Marriage <your-sender@gmail.com>"` and save the app password as `GMAIL_APP_PASSWORD`. Keep it private. Never use the account's normal password.
3. Restart the development server. Request a fresh link through Forgot password. Open it on the computer running the app because the link uses localhost.

The app verifies the [Gmail SMTP connection](https://developers.google.com/workspace/gmail/imap/imap-smtp) over TLS on port 465. If authentication fails, check the sender and [app password settings](https://support.google.com/accounts/answer/185833). There is no automatic fallback. To switch back to SES, restore the SES provider and verified sender settings below. Browser tests still use Mailpit.

## Amazon SES sandbox

Use only a mailbox you control. Both sender and recipient must be verified in the Mumbai sandbox. For a single-mailbox test, register the verified sender as the development account. Open the reset link on the machine running the local app.

1. The local AWS profile `mmm-ses-dev` must assume `MakeMyMarriage-SESDevSender` through the browser-authenticated `mmm-admin` profile. Run `aws login --profile mmm-admin` when the session expires. Check the role with `aws sts get-caller-identity --profile mmm-ses-dev`. Keep permanent keys out of the application.
2. In the ignored `.env.local`, keep `EMAIL_PROVIDER=mailpit`. Set `AWS_REGION=ap-south-1`, `AWS_PROFILE=mmm-ses-dev`, `APP_URL=http://localhost:3000` and `EMAIL_FROM="Make My Marriage <your-verified-address@example.com>"` with the address authorized by the IAM policy.
3. Set `SES_EXPECTED_ACCOUNT_ID` in `.env.local` to the trusted 12-digit account ID from the intended AWS console. Keep leading zeros. Both the STS account and the account in the assumed-role ARN must match this value. Mailpit does not require it.
4. Stop any existing dev server. For a real send, start the app in PowerShell with the following temporary override. Stop it with Ctrl+C to restore the previous setting.

```powershell
$env:EMAIL_PROVIDER = "ses"
try { npm run dev } finally { Remove-Item Env:EMAIL_PROVIDER }
```

The app checks temporary credentials and the assumed role with STS before preparing SES delivery. This check does not send a message or confirm inbox delivery. IAM restricts the sender. The SES client makes one send attempt. An invalid profile, wrong region, unexpected role or failed delivery never triggers a switch to another provider. Automated browser tests pin Mailpit and its local sender independently of shell settings. Production delivery remains disabled.

## Using the feature

From login, select **Forgot password?** and enter an email address. The confirmation is the same for every valid address. Check the address or request another email after 30 seconds. Only the latest issued link works. The reset page removes the token from the address bar, so reopen the email link after a refresh. Enter and confirm a password of 12–128 characters. After success, sign in again.

## API

All paths below start with `/api/v1/auth/`. Use POST with same-origin JSON, `X-MMM-Request: 1` and a body no larger than 8 KiB. Responses prohibit caching. Never log request bodies or email links.

| Path                      | Fields                 | Success                                                                                                      |
| ------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `forgot-password`         | `email`                | 202 after database connection and email provider checks. Account lookup and delivery run after the response. |
| `reset-password/validate` | `token`                | 204 without consuming the link.                                                                              |
| `reset-password`          | `token`, `newPassword` | 204 after the database transaction commits. Confirmation stays in the browser.                               |

Invalid, replaced, expired or consumed links return 410 during validation. Reset rechecks the token in the transaction. Invalid request fields return 422. Throttled requests return 429 with Retry-After. Requests are limited to 20 per client per hour and three per normalized email per hour, with a 30-second cooldown per email. Validation and reset each allow 60 per client per hour. Local clients share one bucket when proxy trust is disabled.

## Storage and delivery

A random 32-byte token travels in the email URL fragment and then in a POST body. MongoDB stores only the SHA-256 digest in `recovery_tokens`, with one record per user. The server checks the 15-minute expiry independently of TTL cleanup. Password replacement through the Argon2id credential service, token consumption and session deletion share one MongoDB transaction. A successful reset does not automatically sign the user in.

A failed email provider preflight returns 503. If the provider rejects the send or the application cannot confirm acceptance, the service revokes that digest. A notification failure after commit cannot undo a password change. Background work uses Next.js after and has no durable retry queue. Local rate limits reset on restart. Production requires a trusted HTTPS origin, production database configuration, a deployment role, production SES access, abuse controls shared across instances and monitored delivery.
