# Password recovery

Follow the [local setup](../../README.md#password-recovery-with-mailpit) first. Mailpit is a development inbox. Anyone who can read it can use the links. Use fictional accounts only.

## Using the feature

From login, select **Forgot password?** and enter an email address. The confirmation is the same for every valid address. Check the address or request another email after 30 seconds. Only the latest issued link works. The reset page removes the token from the address bar, so reopen the email link after a refresh. Enter and confirm a password of 12–128 characters. After success, sign in again.

## API

All paths below start with `/api/v1/auth/`. Use POST with same-origin JSON, `X-MMM-Request: 1` and a body no larger than 8 KiB. Responses prohibit caching. Never log request bodies or email links.

| Path                      | Fields                 | Success                                                                                                     |
| ------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| `forgot-password`         | `email`                | 202 after database connection and SMTP preflight. Account lookup and email delivery run after the response. |
| `reset-password/validate` | `token`                | 204 without consuming the link.                                                                             |
| `reset-password`          | `token`, `newPassword` | 204 after the database transaction commits. Confirmation stays in the browser.                              |

Invalid, replaced, expired or consumed links return 410 during validation. Reset rechecks the token in the transaction. Invalid request fields return 422. Throttled requests return 429 with Retry-After. Requests are limited to 20 per client per hour and three per normalized email per hour, with a 30-second cooldown per email. Validation and reset each allow 60 per client per hour. Local clients share one bucket when proxy trust is disabled.

## Storage and delivery

A random 32-byte token travels in the email URL fragment and then in a POST body. MongoDB stores only the SHA-256 digest in `recovery_tokens`, with one record per user. The server checks the 15-minute expiry independently of TTL cleanup. Password replacement through the Argon2id credential service, token consumption and session deletion share one MongoDB transaction. A successful reset does not automatically sign the user in.

A failed SMTP preflight returns 503. If sending subsequently fails, the service revokes that digest. A notification failure after commit cannot undo a password change. Background work uses Next.js after and has no durable retry queue. Local rate limits reset on restart. Production requires a trusted HTTPS origin, production database configuration, a real delivery provider, abuse controls shared across instances and monitored delivery.
