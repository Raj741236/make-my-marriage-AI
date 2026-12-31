# Account registration

Phase 2.1 supports development and test accounts. Use fictional details and a unique test password. See [local setup](../../README.md#registration-environment), [registration results](../testing/Registration%20Test%20Report.md), the [authentication regression](../testing/Authentication%20Test%20Report.md) and [project status](../Project%20Status.md).

## Visitor journey

1. Open `/register` from the homepage. Enter a full name, email and password, confirm the password and acknowledge the draft terms and privacy policy.
2. Submit the form. Invalid fields receive descriptions and focus moves to the first error. A valid submission disables repeat submission and announces progress while the request is pending.
3. A confirmed registration displays a success heading and a link home. The visitor remains signed out and can [log in](Login.md). No wedding, membership, session or verification email is created.

## How the request moves through the app

```mermaid
sequenceDiagram
    participant Form as Registration form
    participant API as Next.js route
    participant Service as Credential service
    participant DB as MongoDB
    Form->>API: POST name, email, password
    API->>API: Check origin, rate, size and schema
    API->>Service: Validated input
    Service->>Service: Validate and hash password
    Service->>DB: Create user with unique normalized email
    alt Inserted
        DB-->>Service: Saved user
        Service-->>API: id, name, email
        API-->>Form: 201 Created
        Form->>Form: Check returned email against submission
    else Duplicate email
        DB-->>Service: Unique index conflict
        Service-->>API: Duplicate key error
        API-->>Form: 409, focus email
    end
```

| Layer                                                                                                                                     | Responsibility                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Form](../../src/modules/auth/components/register-form.tsx) and [client](../../src/modules/auth/api/register.ts)                          | Validate input, send only the three API fields and handle errors, focus, cooldown and success.                                                      |
| [Account fields](../../src/modules/auth/schemas/account-fields.ts) and [registration schemas](../../src/modules/auth/schemas/register.ts) | Share normalization and validation. Confirmation and acknowledgement are browser-only.                                                              |
| [Route](../../app/api/v1/auth/register/route.ts) and [handler](../../src/modules/auth/register-api.ts)                                    | Enforce HTTP rules, validate the strict payload and translate database errors.                                                                      |
| [Credential service](../../src/modules/auth/services/credentials.ts)                                                                      | Validate again so callers outside HTTP receive the same safeguards. Hash the password, wait for index initialization and call `UserModel.create()`. |
| [User model](../../src/modules/auth/models/user.model.ts)                                                                                 | Derive normalized email, enforce uniqueness, restrict query updates and exclude credential data from normal reads and serialization.                |

## Validation and persistence

Registration waits for the unique index before writing. If initialization fails, the service removes the failed model from that connection's cache. The request fails without inserting a user. A later request initializes the model again. Existing records and indexes remain intact.

- Trim names and count 2–100 Unicode code points. A supplementary character counts once. A visible character with combining marks can span multiple code points.
- Trim and lowercase the email, enforce a maximum of 254 characters and validate the address. The unique index on `normalizedEmail` resolves concurrent submissions.
- Preserve password whitespace. The schema checks 12–128 JavaScript string units (UTF-16). The service uses Argon2id with 64 MiB memory, three iterations, parallelism four and a 32-byte output. Only the encoded hash is saved.
- Use the service for credential writes. The model's format check cannot establish how a hash was produced. User upserts and replacements are unsupported.

## HTTP contract and recovery

Send JSON to `POST /api/v1/auth/register` with an allowed origin, matching host and `X-MMM-Request: 1`. Only `name`, `email` and `password` are allowed. The body limit is 8 KiB. See the [request example](../../README.md#registration-api), [API design](../API%20Design.md) and [Postman collection](../postman/Registration.postman_collection.json).

| HTTP result   | Expected behavior                                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 201           | Require a success envelope with ID, name and matching normalized email.                                                     |
| 400, 405, 415 | Check JSON syntax, POST method and JSON content type.                                                                       |
| 403, 413      | Use the configured application URL or shorten oversized details, respectively.                                              |
| 409, 422      | Correct the duplicate email or the indicated fields. Only model errors confined to name and email receive safe field hints. |
| 429           | Wait for the retry delay before manually resubmitting.                                                                      |
| 500, 503      | Show generic failure or temporary unavailability guidance. Internal field failures stay private.                            |

The browser waits up to 20 seconds. A lost response, malformed success or email mismatch leaves the outcome unconfirmed. The write may already have succeeded. The browser never automatically retries. A manual retry with the same email may return 409.

Responses carry `Cache-Control: no-store` and `X-Request-Id`. Failures include a request ID, error code, message and optional details. [Response logging](../../src/lib/api/response.ts) records request metadata, duration and safe error classifications without logging submitted fields, credentials or raw exceptions.

## Before public use

- The in-memory limiter allows five attempts per hour per key per process. Direct requests share a bucket. Only enable proxy trust behind a proxy that overwrites `X-Real-IP` and blocks direct access. Add shared enforcement and benchmark hashing under concurrent load.
- Review the explicit 409 account-discovery tradeoff and define ownership checks for recovery. Registration currently accepts unverified addresses.
- Replace draft legal text and decide how to record acknowledgement. The server currently receives no consent record.
- Production database access remains disabled. Plan HTTPS, secrets, backups, monitoring and manual accessibility testing before launch.

See [product requirements](../Product%20Requirements%20Document.md), [database design](../Database%20Design.md) and [architecture](../System%20Design%20Architecture.md) for broader scope.
