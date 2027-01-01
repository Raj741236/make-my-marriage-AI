# Login and authentication

See the [authentication regression and security review](../testing/Authentication%20Test%20Report.md) for current coverage and known limitations.

Phase 2.2.4 runs against MongoDB Atlas for development and testing. Use a fictional account with a unique test password. The former browser simulation and its special email address have been removed.

## Try it locally

1. Follow the [local setup](../../README.md#local-mongodb-atlas-setup) and start `npm run dev`. Open the configured application origin, normally `http://localhost:3000`.
2. Register an account. Registration creates the user only. Select **Log in** on the homepage and use the same email and password.
3. New accounts open `/onboarding`. Existing members open `/dashboard`. Opening `/login` or `/register` with an active session follows the same rule. A restricted wedding displays an unavailable message and the user keeps their membership.
4. Sign in from a second browser profile. The first session loses access on its next check. Reload or refocus the old tab to refresh the header.
5. Select **Log out** in the header or mobile menu. You can sign in again. See [password recovery](Recovery.md) to reset a forgotten password.

If logout fails, the menu stays open so you can see the error and retry. When another tab has replaced your session, a rejected logout refreshes the page to show the current account. Confirm the account before selecting **Log out** again.

## API

All endpoints use `/api/v1/auth`. Responses use `Cache-Control: no-store` and a request ID. POST requests require the configured exact Origin, matching host and `X-MMM-Request: 1`. Keep the browser cookie jar enabled.

| Method and path | Request                                                    | Result                                                               |
| --------------- | ---------------------------------------------------------- | -------------------------------------------------------------------- |
| POST `/login`   | JSON email and password only, up to 8 KiB                  | 200, session context and Set-Cookie                                  |
| GET `/session`  | Current cookie                                             | 200, session context or 401 for absent, expired or replaced sessions |
| POST `/logout`  | Current cookie and `X-CSRF-Token` from the session context | 204, matching session removed and cookie expired                     |

The session context contains `user.id`, `user.name`, `membership`, `session.absoluteExpiresAt` and `csrfToken`. Login and session reads look up the current membership. It is null for unassigned accounts and contains `weddingId` and `role` for members. The wedding API separately enforces read access and lifecycle restrictions. The opaque browser credential is excluded from the JSON body.

The [login schema](../../src/modules/auth/schemas/login.ts) trims and lowercases the email and limits it to 254 characters. It accepts a nonempty password up to the registration limit of 128 UTF-16 code units, without trimming or truncation. The server verifies Argon2id hashes. Missing users and incorrect passwords share the same 401 response. The form masks passwords on submission, keeps entries on failure and clears the password before redirecting on success. A network interruption may occur after the server accepts login. Refresh to check the session before retrying.

## Sessions and limits

- The [session service](../../src/modules/auth/services/session.ts) creates a random 32-byte token. MongoDB stores a SHA-256 digest. Unique indexes on user ID and digest enforce one current session. Login replaces the whole session. Activity and logout match the current digest.
- Login captures the credential version alongside the verified password hash. Session creation checks it again inside a transaction, and each session read requires a matching version. Password changes increment the version in the same write as the hash. Existing accounts start at zero. Sessions without a version require a fresh login.
- Seven days of inactivity or 30 days from login ends access, whichever comes first. Checks enforce both deadlines even before MongoDB TTL cleanup. Session reads extend inactivity only up to the absolute deadline.
- The cookie is host-only, HttpOnly, SameSite=Lax and scoped to the root path. Local HTTP uses `mmm-session`. Production cookie settings use `__Host-mmm-session` and Secure. The CSRF value is derived from the session credential using HMAC and kept out of persistent client storage.
- Login allows five failed attempts per normalized email per 15-minute window. A successful verification resets that account counter. The separate client limit is 30 requests in 15 minutes. Throttling returns 429 and Retry-After. Counters are bounded and process-local. Without a trusted proxy, requests share the local client limit.
- Before deployment, configure a separate production database, HTTPS, exact origins and trusted proxy rate limits. The current [database connector](../../src/lib/db.ts) deliberately permits only development and test databases.

See the [test report](../testing/Login%20Test%20Report.md) and [Postman collection](../postman/Registration.postman_collection.json).
