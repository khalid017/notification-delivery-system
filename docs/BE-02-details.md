# Notification Platform — Backend Technical Details (v5)

Full specification for the build plan in `BE-01-plan.md`. Section 5 is the API contract the frontend relies on.

---

## 1. Architecture and Flows

### 1.1 Components

| Piece | Role |
| --- | --- |
| CloudFront | One public domain. Serves the dashboard from S3 and forwards `/api/*` to API Gateway |
| S3 (private) | Holds the Angular build. Only CloudFront can read it (Origin Access Control) |
| API Gateway (HTTP API) | Front door with one catch-all route to the API Lambda |
| API Lambda | The whole ASP.NET Core app in one function |
| SQS + DLQ | Buffer and retry mechanism between the API and the worker |
| Worker Lambda | Reads one message at a time, sends the email through SES, records the result |
| SES | Sends the email |
| MongoDB Atlas M0 | Stores tenants, notifications and delivery logs |
| CloudWatch Logs | Default Lambda logging |

### 1.2 Diagram

```
Browser / 3rd-party app
        │
        ▼
CloudFront (one domain)
   ├── /*      → S3 (private bucket, Angular build)
   └── /api/*  → API Gateway (HTTP API) → Lambda: .NET API ──► MongoDB Atlas
                                                │
                                                ▼  (SendMessage: notification id)
                                         SQS: notification-email-queue ──(3 failed receives)──► DLQ
                                                │
                                                ▼  (batch size 1)
                                         Lambda: .NET Worker ──► SES ──► recipient
                                                │
                                                └──► MongoDB Atlas (status + delivery log)
```

### 1.3 Send flow

1. A third-party app calls `POST /api/notifications` with `X-API-Key`.
2. The API hashes the key, finds the tenant, validates the body, inserts a `notifications` document with status `queued`, sends the notification id to SQS, and returns `202 Accepted` with the id.
3. If sending to SQS fails after the insert, the API sets the notification to `failed` with `lastError` = "Could not queue the notification for delivery." (a fixed message: tenants see `lastError`, so the exception details go to the logs only) and returns `503` with "Could not queue the notification. Try again later."
4. SQS triggers the worker Lambda with one message (batch size 1).
5. The worker calls `DeliveryProcessor` (section 6.4) and, if delivery failed, throws so SQS retries the message.
6. The dashboard polls the API to show live status.

### 1.4 Retry rule

- The queue's **maximum receives is 3**, so a message gets 3 attempts. After the third failed receive SQS moves it to the DLQ.
- The worker reads `ApproximateReceiveCount` from the SQS record and uses it as the attempt number (1, 2, 3).
- On attempt 3 the processor marks the notification `failed`. The `maxAttempts` constant (3) must match the queue's maximum receives.
- The SQS trigger must keep **batch size 1**. The handler throws on any failure, which retries the whole batch, so with larger batches one bad message would resend the others. (Larger batches would need `ReportBatchItemFailures`.)
- Between attempts the message waits for the queue's **visibility timeout (180 seconds)**, so retries are about 3 minutes apart.

### 1.5 Local mode

The same code runs locally. Only the queue differs, chosen in the API's `Program.cs`:

| `Queue__Url` | Queue | Email |
| --- | --- | --- |
| set (production) | `SqsNotificationQueue` sends to SQS. The worker Lambda consumes it | `SesEmailSender` |
| empty (local) | `LocalNotificationQueue`: an in-process `Channel<string>` plus a hosted background service (`LocalDeliveryWorker`) that calls the same `DeliveryProcessor`, up to 3 attempts with a **5-second** delay between them, one notification at a time. Queued ids live in memory and are lost if the API stops | `SesEmailSender` (real SES) |

This lets you run the whole flow on your machine without deploying the worker Lambda, while still sending real email through SES.

---

## 2. Authentication

Two patterns for two kinds of caller.

| Aspect | Dashboard (human) | Tenant API (machine) |
| --- | --- | --- |
| Credential | JWT in the `Authorization: Bearer` header | `X-API-Key` header |
| Lifetime | 60 minutes (`Jwt__ExpiryMinutes`), then log in again | Long-lived, regenerated on demand |
| Validation | Verify signature, issuer, audience and expiry. No database lookup | SHA-256 hash lookup in MongoDB |
| Revocation | Not supported. The client discards the token | Regenerate the key |
| Protects | `/api/auth/me`, `/api/tenants/*`, `/api/dashboard/*` | `/api/notifications*` |

### 2.1 Dashboard JWT

- `POST /api/auth/register` and `POST /api/auth/login` return `{ token, expiresAt, tenant }`. Registration also returns the new API key, **once**.
- The token is HS256, signed with `Jwt__Secret` (at least 32 characters). Fixed issuer and audience strings in code. Claims: `sub` (tenant id), `tenant_id` (the same value, read by `User.GetTenantId()`), `email`, `name`, `exp`.
- Passwords are hashed with BCrypt. Implementation (B2.2): `BCrypt.EnhancedHashPassword` / `EnhancedVerify` (work factor 11). The enhanced variant pre-hashes with SHA-384, because plain BCrypt ignores everything after 72 bytes and passwords may be up to 100 characters.
- Email is trimmed and lowercased on register and login. Name is trimmed.
- Login with an unknown email still runs one BCrypt verify against a fixed dummy hash, so a failed login takes the same time whether or not the email exists.
- There is no refresh endpoint and no logout endpoint. When the token expires, or the API returns `401`, the dashboard sends the user to the login page. Logging out means the browser deletes the token.
- Set `ClockSkew` on the validation parameters to 30 seconds. The default is 5 minutes, which would let an expired token keep working for 5 more minutes.
- Implementation (B2.1):
  - Issuer `notification-platform` and audience `notification-platform-dashboard` are constants on `JwtOptions`. Both are validated.
  - `TokenService.CreateToken(tenant)` returns `IssuedToken(Token, ExpiresAt)`, built with `JsonWebTokenHandler` (the handler `JwtBearer` validates with; it ships in the `System.IdentityModel.Tokens.Jwt` package). Times come from an injected `TimeProvider` and are truncated to whole seconds, so `expiresAt` equals the token's `exp`.
  - `TokenService.CreateValidationParameters()` is the single definition of how tokens are validated: issuer, audience, lifetime, signing key, `ClockSkew` 30 s, and `ValidAlgorithms = [HS256]` (pinning the algorithm blocks `alg: none` and algorithm-confusion attacks). `AddJwtBearer` uses it in B2.2, and the unit tests use it too.
  - `JwtOptions` (`[Required, MinLength(32)] Secret`, `[Range(1, 1440)] ExpiryMinutes = 60`) is bound and validated in the **Api host only**, not in `AddServices()`, because the Worker also calls `AddServices()` and has no `Jwt__Secret`.

### 2.2 API key

- Format: `np_` followed by 32 random bytes encoded as base64url.
- Stored: the SHA-256 hex hash (`apiKeyHash`) and a short display prefix (`apiKeyPrefix`, `np_` plus the first 8 characters of the random part). The full key is never stored and is shown to the tenant only once, at registration or regeneration.
- Implementation (B2.1): `ApiKeyService.Generate()` returns `GeneratedApiKey(Key, Hash, Prefix)`. The random part is `Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32))` (43 characters, no padding, so a key is 46 characters). `ApiKeyService.Hash(key)` is SHA-256 of the full key including `np_`, as 64 **lowercase** hex characters.

### 2.3 Implementation in ASP.NET Core

Use the built-in authentication system with **two schemes**:

- **`Bearer`** (default scheme): `AddJwtBearer`, with `MapInboundClaims = false` so claim names stay as written. Controllers use `[Authorize]`.
- **`ApiKey`**: a small custom `AuthenticationHandler` in the Api project. It reads `X-API-Key`, hashes it with SHA-256, looks up the tenant through `ITenantDataAccess`, and builds the principal. The notifications controller uses `[Authorize(AuthenticationSchemes = "ApiKey")]`.
- Both schemes add a `tenant_id` claim. A helper `User.GetTenantId()` (an extension method on `ClaimsPrincipal`, in `Api/Auth/ClaimsPrincipalExtensions.cs`, created in B2.2 because `/auth/me` needs it) reads it.
- Bearer setup (B2.2): `AddJwtBearer()` is configured through `AddOptions<JwtBearerOptions>(...).Configure<TokenService>(...)`, so it takes `TokenService.CreateValidationParameters()` from DI. A missing, malformed, expired or tampered token gives `401 { "error": "Unauthorized" }` (with a `WWW-Authenticate: Bearer` header).
- **A controller never takes the tenant id from the request body or query string.** Every query is scoped to the authenticated tenant.
- Compare hashes with `CryptographicOperations.FixedTimeEquals`.
- ApiKey handler (B2.3, `Api/Auth/ApiKeyAuthenticationHandler.cs`, constants `SchemeName = "ApiKey"`, `HeaderName = "X-API-Key"`), registered with `AddScheme<...>` after `AddJwtBearer()`. Bearer stays the default scheme. Steps:
  1. No or empty header → `NoResult` (no credentials offered).
  2. `ApiKeyService.HasValidFormat` fails (not `np_` + 43 characters) → `Fail`, without a database call.
  3. `GetByApiKeyHashAsync(Hash(key), RequestAborted)`. A read, so cancelling on client disconnect is safe.
  4. No tenant, or `ApiKeyService.Matches(key, tenant.ApiKeyHash)` false → `Fail`. `Matches` uses `FixedTimeEquals`. Since the lookup already matched on the hash and a caller controls the key, not its hash, this is defence in depth, kept in case the lookup ever changes.
  5. Success → a principal with a single `tenant_id` claim.

  `NoResult` and `Fail` both end in a bodiless 401, which the status code pages turn into `{ "error": "Unauthorized" }`. Failure messages never contain the key. A MongoDB error is not caught, so it becomes a 500 rather than a misleading 401. The schemes are not interchangeable: a JWT on an `ApiKey` endpoint, or an API key on a `Bearer` endpoint, gets 401.

---

## 3. Configuration (Environment Variables)

.NET maps `Section__Key` environment variables to `Section:Key`. Use the same names locally and in Lambda. Bind them to strongly typed options classes (`JwtOptions`, `MongoOptions`, `EmailOptions`, `QueueOptions`) with the options pattern, and validate them on startup so a missing value fails fast (`ValidateDataAnnotations().ValidateOnStart()`). Each options class is added in the milestone whose code uses it (`MongoOptions` in B1.2, `JwtOptions` in B2.1, `EmailOptions` in B3.2, `QueueOptions` in B5.1), so earlier milestones don't require secrets they don't use.

**API Lambda**

| Variable | Meaning |
| --- | --- |
| `Mongo__ConnectionString` | Atlas `mongodb+srv://...` connection string |
| `Mongo__Database` | `notifications` |
| `Jwt__Secret` | Random string, at least 32 characters |
| `Jwt__ExpiryMinutes` | Optional, default `60` |
| `Queue__Url` | The SQS queue URL. **Leave empty locally** |
| `Registration__Enabled` | Optional, default `false`. Public sign-up. **Leave unset in production** (sign-up closed, the admin creates accounts, section 7). Set `true` locally |
| `SendLimits__PerMinute` | Optional, default `10`. Per-tenant sends in the last minute (rolling) |
| `SendLimits__PerDay` | Optional, default `100`. Per-tenant sends in the last 24 hours (rolling) |

**Worker Lambda**

| Variable | Meaning |
| --- | --- |
| `Mongo__ConnectionString` | Same as above |
| `Mongo__Database` | `notifications` |
| `Email__From` | The SES-verified sender address |

**API, local only** (local mode sends mail itself): `Email__From`, plus AWS credentials and region from your normal AWS profile (`AWS_PROFILE`, `AWS_REGION`).

`SendLimitOptions` (section `SendLimits`, Services, both `[Range(1, 100000)]`) and `RegistrationOptions` (section `Registration`, Api) are bound in the **Api host only** (B4.4, B4.5): the Worker never creates tenants or notifications.

`EmailOptions` (section `Email`, `[Required, EmailAddress] From`) is bound and validated only by hosts that send email, through `AddEmailSender(config)`: the Worker, and the API in local mode. The API Lambda in production never sends email, so it doesn't need `Email__From`. The region for everything is **us-east-1** (decided 2026-11-21).

Lambda environment variables are encrypted at rest by default, but anyone with read access to the function in the console can see them. That is acceptable for a personal project.

---

## 4. MongoDB Data Models

Ids are strings (an ObjectId hex string). All timestamps are UTC.

**tenants**
```json
{
  "_id": "string",
  "name": "Acme Inc",
  "email": "admin@acme.com",
  "passwordHash": "bcrypt",
  "apiKeyHash": "sha256-hex",
  "apiKeyPrefix": "np_ab12cd34",
  "createdAt": "..."
}
```

**notifications**
```json
{
  "_id": "string",
  "tenantId": "string",
  "to": "user@example.com",
  "subject": "Your order has shipped",
  "body": "Your order #1234 is on its way.",
  "status": "queued | processing | delivered | failed",
  "attempts": 0,
  "lastError": null,
  "createdAt": "...",
  "updatedAt": "...",
  "deliveredAt": null
}
```

**deliveryLogs** (one document per attempt, kept separate so retries don't grow the notification document)
```json
{
  "_id": "string",
  "notificationId": "string",
  "tenantId": "string",
  "attempt": 1,
  "status": "success | failed",
  "errorMessage": "…",
  "attemptedAt": "..."
}
```

**Indexes** (created at API startup by `MongoIndexInitializer.EnsureIndexesAsync()`, called in `Program.cs` right after `Build()`. Idempotent. All five creations sit in **one** try/catch that logs the error and lets the API start, so an unreachable database costs one server-selection timeout, not five)

| Collection | Index | Why |
| --- | --- | --- |
| tenants | `{ email: 1 }` unique | Login lookup, and duplicate email protection |
| tenants | `{ apiKeyHash: 1 }` unique | API key lookup on every request |
| notifications | `{ tenantId: 1, createdAt: -1 }` | Dashboard list |
| notifications | `{ tenantId: 1, status: 1, createdAt: -1 }` | Stats counts, and the status-filtered list already sorted newest first (equality, sort, range order). A database that still has the older `{ tenantId: 1, status: 1 }` index needs it dropped once by hand: index creation never drops indexes |
| deliveryLogs | `{ notificationId: 1 }` | Attempts per notification |

---

## 5. API Contract

All controllers use the route prefix `api` (for example `[Route("api/auth")]`), because CloudFront forwards the full path `/api/...` to API Gateway unchanged. JSON uses **camelCase**. Timestamps are ISO 8601 UTC strings (for example `2026-11-12T08:15:30Z`). Status values are lowercase strings.

### 5.1 Response and request shapes

```
Tenant            { id, name, email, apiKeyPrefix, createdAt }

AuthResponse      { token, expiresAt, tenant }            // login
RegisterResponse  { token, expiresAt, tenant, apiKey }    // register: apiKey shown once

NotificationItem  { id, to, subject, status, attempts, createdAt, updatedAt }

NotificationDetail {
  id, to, subject, body, status, attempts, lastError,
  createdAt, updatedAt, deliveredAt,
  deliveryAttempts: [ { attempt, status, errorMessage, attemptedAt } ]   // oldest first
}

Page<T>           { items: T[], page, pageSize, total }   // page is 1-based

Stats             { queued, processing, delivered, failed }

SendRequest       { to, subject, body }
SendResponse      { id, status }                           // 202

RegenerateResponse { apiKey, apiKeyPrefix }

Error             { error: "message", fields?: { fieldName: ["message", ...] } }
```

**Error shape.** Every error response uses the `Error` shape. Validation failures return `400` with `error: "Validation failed"` and a `fields` object keyed by camelCase field name. Configure `ApiBehaviorOptions.InvalidModelStateResponseFactory` so that `[ApiController]` model validation produces this shape instead of the default ProblemDetails. An unhandled exception returns `500` with `{ error: "Something went wrong" }` through global exception-handling middleware, and the details go to the logs only.

How every error gets this shape (decided in B1.3):

| Error | Produced by |
| --- | --- |
| Validation `400` | `ApiBehaviorOptions.InvalidModelStateResponseFactory` (`Validation/ValidationErrorResponse.cs`) |
| Unhandled exception `500` | `Middleware/ExceptionHandlingMiddleware.cs`, registered first. If the client disconnected (`RequestAborted`), it logs and writes nothing. If the response already started, it rethrows |
| Bodiless `4xx`: `401`/`403` from the authentication handlers, unknown route `404`, `405`, a controller's `NotFound()` | `SuppressMapClientErrors = true` (so `[ApiController]` doesn't turn them into ProblemDetails) plus `app.UseStatusCodePages(...)` (`Validation/ErrorStatusCodePages.cs`) with fixed messages: "Unauthorized", "Forbidden", "Not found", "Method not allowed" |
| Errors with a specific message (`409` duplicate email, `401` "Incorrect email or password.", `403` sign-up closed, `429` send limit, `503` enqueue failure) | The controller returns `ErrorResponse` itself |

`fields` details:
- Keys are camelCase field names. DataAnnotations errors (keyed by property name, `Password`) and JSON errors (keyed by JSON path, `$.password`) are both normalised to `password`. A missing or unreadable body is reported under `body`.
- Raw JSON parser messages are not returned (`AllowInputFormatterExceptionMessages = false`), because they contain internal type names. A type mismatch or malformed JSON shows "The value is invalid." under the affected field. A query or route value of the wrong type (`?page=abc`) gets the same message, and the input is not echoed back (`ModelBindingMessageProvider` in `AddControllers`, added in B4.1).
- When the body is missing or unreadable, the extra "The request field is required." error for the action parameter is dropped.

### 5.2 Auth

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/auth/registration` | none | Returns `200 { enabled }`: whether public sign-up is open (`Registration__Enabled`). The dashboard shows the form or "Sign-up is closed" (B4.4) |
| POST | `/auth/register` | none | Body `{ name, email, password }`. Create tenant and API key. Returns `200 RegisterResponse`. **Sign-up closed** returns `403` with "Registration is closed. Contact the administrator to create an account.", checked before the duplicate-email check so a closed endpoint doesn't reveal which emails exist (body validation `400` still comes first, from `[ApiController]`). Duplicate email (case-insensitive) returns `409` with "An account with this email already exists." |
| POST | `/auth/login` | none | Body `{ email, password }` (both required). Returns `200 AuthResponse`. Wrong credentials return `401` with the message "Incorrect email or password." (same message for unknown email and wrong password) |
| GET | `/auth/me` | Bearer | Returns `Tenant`. A valid token whose tenant no longer exists returns `401` |

### 5.3 Tenant

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/tenants/keys` | Bearer | Regenerate the API key. Returns `200 RegenerateResponse` once. The old key stops working immediately: the API key handler looks the hash up on every request, with no cache. A valid token for a tenant that no longer exists returns `401` |

### 5.4 Dashboard

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/dashboard/stats` | Bearer | Returns `Stats` |
| GET | `/dashboard/notifications?status=&page=&pageSize=` | Bearer | Returns `Page<NotificationItem>`, newest first. `status` is optional |
| GET | `/dashboard/notifications/{id}` | Bearer | Returns `NotificationDetail`. Unknown id or another tenant's id returns `404` |
| POST | `/dashboard/test-email` | Bearer | Body `SendRequest`. Returns `202 SendResponse`. Sends as the logged-in tenant, through the same `NotificationService.CreateAsync` as the public `POST /notifications`, so it **counts towards the same send limits** (`429`) and has the same `503` message when it can't be queued |

### 5.5 Public API

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/notifications` | API key | Body `SendRequest`. Returns `202 SendResponse`. Over a send limit returns `429` (section 5.8). Saved but not queued returns `503` |
| GET | `/notifications?status=&page=&pageSize=` | API key | Returns `Page<NotificationItem>` for the key's tenant, newest first. Same query parameters and validation as the dashboard list (`status` optional) |
| GET | `/notifications/{id}` | API key | Returns `NotificationDetail`. Unknown id or another tenant's id returns `404` |

### 5.6 Other

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | none | Returns `200 { status: "ok" }`. Used for smoke tests. Doesn't check the database |

### 5.7 Validation rules

| Field | Rule |
| --- | --- |
| `name` | Required, at most 100 characters |
| `email` | Required, valid email address, at most 254 characters, stored lowercase |
| `password` | Required, at least 8 characters, at most 100 |
| `to` | Required, valid email address |
| `subject` | Required, at most 200 characters |
| `body` | Required, plain text, at most 10,000 characters |
| `status` (filter) | Optional, one of `queued`, `processing`, `delivered`, `failed` (lowercase, exact), otherwise `400`. Applies to both lists (dashboard and public); the query string of both is one model, `NotificationListQuery` |
| `page` | Default 1, minimum 1 (`0` or a non-number returns `400`). A page past the end returns an empty `items` list with the real `total` |
| `pageSize` | Default 10, minimum 1 (`400` below that). Larger values are capped at 100, not rejected, and the response's `pageSize` shows the value used |

Every notification query filters by the authenticated `tenantId`. A notification id belonging to another tenant returns `404`, not `403`. The tenant id always comes from the credential (`User.GetTenantId()`, the JWT claim or the API key lookup), never from the body, query or route. Delivery logs are read by `notificationId` only after the tenant-scoped notification lookup succeeded (a tenant filter on the logs query was considered and not added, B4.3).

### 5.8 Send limits (B4.5)

Each tenant may create at most **10 notifications per minute** and **100 per 24 hours** (`SendLimits__PerMinute`, `SendLimits__PerDay`). Both windows are rolling. Both send endpoints (`POST /notifications` and `POST /dashboard/test-email`) go through `NotificationService.CreateAsync`, which checks the limits **before** inserting:

1. Count the tenant's notifications with `createdAt >= now - 1 minute` (`INotificationDataAccess.CountCreatedSinceAsync`, covered by the `{ tenantId: 1, createdAt: -1 }` index). At or over the limit → `429` "Sending limit reached: 10 emails per minute. Try again later."
2. The same for `now - 24 hours` → `429` "Sending limit reached: 100 emails per 24 hours. Try again later."
3. A rejected request stores nothing and queues nothing.

`CreateAsync` returns `CreateNotificationResult(Outcome, Notification?, Error?)` with `CreateNotificationOutcome` = `Queued | LimitReached | EnqueueFailed`. One helper, `NotificationsController.ToSendResponse`, maps it to `202` / `429` / `503` for both controllers. No `Retry-After` header.

**Why the count lives in MongoDB:** the API runs as Lambda, with many instances and no shared memory, so an in-memory limiter (ASP.NET Core `RateLimiter`) would count per instance. Counting the tenant's own notifications gives one shared count with no new collection. **Known trade-off:** count-then-insert isn't atomic, so a burst of concurrent requests can go slightly over a limit. That's acceptable, because the goal is cost control, not exact metering. The infrastructure-level guard is API Gateway throttling (section 8.3).

---

## 6. Layer Responsibilities

### 6.1 Domain

Plain domain models `Tenant`, `Notification`, `DeliveryLog` in the `DomainModels/` folder (namespace `NotificationPlatform.Domain.DomainModels`), and string constants for statuses in `Constants/` (`NotificationStatus` also exposes an `All` list used by the status filter validation). No logic that needs external services.

### 6.2 Services

| Class | Responsibility |
| --- | --- |
| `AuthService` | Register (create tenant, hash password, generate API key), login (verify password, issue token), get current tenant. `RegisterAsync` returns `RegisteredTenant(Tenant, Token, ApiKey)` or null when the email is taken. `LoginAsync` returns `AuthSession(Tenant, Token)` or null for wrong credentials. `GetTenantAsync`. `RegenerateApiKeyAsync(tenantId)` generates a new key, saves its hash and prefix, and returns the `GeneratedApiKey` (shown once) or null when the tenant no longer exists |
| `TokenService` | Create and describe the JWT (`CreateToken`, `CreateValidationParameters`). Reads `JwtOptions` and `TimeProvider` |
| `ApiKeyService` | Generate a key, compute its SHA-256 hash and display prefix (`Generate`, `Hash`), check a key's shape (`HasValidFormat`), compare a key to a stored hash in constant time (`Matches`). Pure and stateless, no database: regeneration lives in `AuthService` |
| `NotificationService` | `CreateAsync(tenantId, to, subject, body)` saves a `queued` notification (`to` trimmed) and enqueues its id. It returns the notification, or null when it was saved but couldn't be enqueued (then marked `failed`, section 1.3; the controller returns `503`). The request token is passed to the insert only. The enqueue and the failure update use `CancellationToken.None`, so a notification is never left `queued` with nothing in the queue. `ListAsync(tenantId, status, page, pageSize)` returns a `PagedResult<Notification>` (newest first, `pageSize` capped at `MaxPageSize = 100`). `GetDetailsAsync(tenantId, id)` returns `NotificationDetails(Notification, Attempts)` or null; the tenant-scoped lookup runs first, so another tenant's delivery logs are never read. Both reads are shared by the dashboard (JWT, B4.1) and the public API (API key, B4.3) |
| `DashboardService` | Dashboard-only reads: `GetStatsAsync(tenantId)` returns `NotificationStats` from four `CountByStatusAsync` queries run in parallel (`Task.WhenAll`), each served by the `{ tenantId, status, createdAt }` index. The list and detail live in `NotificationService` because the public API needs them too |
| `DeliveryProcessor` | Delivers one notification (see 6.4) |

**Registrations and lifetimes.** `AddServices()` registers `TimeProvider.System` (with `TryAddSingleton`, so tests or hosts can replace it), `TokenService` and `ApiKeyService` as singletons (stateless, thread-safe), and `AuthService`, `NotificationService` and `DashboardService` as scoped (one per request). A separate `AddDelivery()` registers `DeliveryProcessor` as a singleton; only hosts that deliver email call it (the Worker, and the API in local mode). `AddDataAccess()` registers the data access classes as singletons (no state, and Mongo collections are thread-safe).

**Expected outcomes are return values, not exceptions.** A taken email or wrong credentials come back as `null`, and the controller maps them to `409` / `401`. Exceptions are for the unexpected, and become `500` in the middleware.

**Timestamps.** Stored timestamps come from `TimeProvider.GetUtcNow().UtcDateTime`, unrounded. MongoDB keeps milliseconds, so a value returned right after saving (e.g. `createdAt` in the register response, `…12.5831445Z`) can carry more digits than the same value read back later (`…12.583Z`). This is accepted: the dashboard formats dates for display, so the difference is never visible.

**Abstractions** (in `Services/Abstractions`):

| Interface | Methods (indicative) |
| --- | --- |
| `ITenantDataAccess` | `GetByIdAsync`, `GetByEmailAsync` (exact match on the normalised email), `GetByApiKeyHashAsync`, `InsertAsync` (returns `false` when the email is already registered: DataAccess translates the unique-index duplicate-key error, so the check is race-free and Services never sees a Mongo type), `UpdateApiKeyAsync` (returns `false` when no tenant has that id) |
| `INotificationDataAccess` | `InsertAsync`, `GetByIdAsync(tenantId, id)`, `TryClaimAsync(id, attempt)` (atomic claim for one delivery attempt, see 6.4; returns the updated notification or null), `UpdateStatusAsync(id, status, lastError, deliveredAt)` (sets all three plus `updatedAt`; a null `lastError` clears it), `ListAsync(tenantId, status, page, pageSize)` returning `(Items, Total)` newest first, `CountByStatusAsync(tenantId, status)` |
| `IDeliveryLogDataAccess` | `InsertAsync`, `GetByNotificationAsync(notificationId)` (oldest first) |
| `IEmailSender` | `SendAsync(to, subject, body, cancellationToken)` |
| `INotificationQueue` | `EnqueueAsync(notificationId, cancellationToken)` |

Every method is async and takes `CancellationToken cancellationToken = default` as its last parameter (always the full name, never `ct`), so cancellation (an aborted HTTP request, host shutdown) can flow from the controller or worker down to the MongoDB driver and AWS SDK. `InsertAsync` methods set the model's `Id`.

### 6.3 DataAccess and Integrations

- **DataAccess:**
  - `MongoOptions` (section `Mongo`, both values `[Required]`).
  - `MongoContext` (singleton) holds the one `MongoClient` and the database, created once and reused across requests and Lambda invocations. It has no property per collection: `GetCollection<T>()` resolves a collection from the model type, named **camelCase type name + "s"** (`Tenant` → `tenants`, `DeliveryLog` → `deliveryLogs`). Renaming a model class therefore renames its collection.
  - `MongoDataAccessBase<T>` (internal, abstract) is the base every Mongo data access class inherits, e.g. `TenantDataAccess : MongoDataAccessBase<Tenant>, ITenantDataAccess`. It provides `Collection` and `NewId()` (an ObjectId hex string). One class per interface. Ids are generated here.
  - `MongoMappings` registers BSON **conventions only** (no class maps, no attributes) for the `DomainModels` namespace: `CamelCaseElementNameConvention` and `IgnoreExtraElementsConvention(true)`. Ids rely on driver defaults: a property named `Id` maps to `_id`, and a `string` is stored as a BSON string. `DateTime` values are stored and read back as UTC. `MongoContext` registers the conventions in its constructor, once per process, before any collection is used.
  - `MongoIndexInitializer` creates the indexes (section 4).
  - `NotificationDataAccess` sets `updatedAt` itself from the injected `TimeProvider` (`AddDataAccess` also does `TryAddSingleton(TimeProvider.System)`, so it doesn't depend on `AddServices()` being called first). `ListAsync` sorts by `createdAt` descending and counts the total with the same filter. `DeliveryLogDataAccess.GetByNotificationAsync` sorts by `attempt` ascending.
  - The Services interfaces are the only thing Services sees, so moving to another database (SQL, DynamoDB) means new implementations of those interfaces and different registrations in `AddDataAccess`. Generics stay inside DataAccess. There is no generic repository interface in Services.
- **Integrations:** `SesEmailSender` uses the SES v2 API with a plain-text UTF-8 subject and body and the `Email__From` address. It doesn't catch SDK errors: the exception message (e.g. "Email address is not verified…") becomes the attempt's `errorMessage`. `SqsNotificationQueue` sends the notification id as the message body.
  - There is no single `AddIntegrations(config)`. Each adapter has its own registration method, so a host registers, and validates the settings of, only what it uses: `AddEmailSender(config)` (B3.2) and `AddSqsQueue(config)` (B5.1).
  - The SES client is a singleton `AmazonSimpleEmailServiceV2Client` using the default AWS credential chain and region: the local profile, or the IAM role in Lambda.
  - **`SqsNotificationQueue`** (B5.1, `Integrations/Queue/`) sends one message per notification with `MessageBody` = the notification id and nothing else. The database stays the source of truth, and no email content or addresses sit in the queue. It doesn't catch SDK errors: `NotificationService` marks the notification `failed` and the API returns `503` (section 1.3).
  - **`AddSqsQueue(config)`** binds `QueueOptions` (section `Queue`, `[Required, Url] Url`) with `ValidateOnStart`, so a malformed `Queue__Url` stops the API at startup. It registers a singleton `AmazonSQSClient` (default credential chain and region: the `notification-api-role` and `AWS_REGION` in Lambda) and `INotificationQueue` → `SqsNotificationQueue` as a singleton. The API calls it only when `Queue__Url` is set; then there is no email sender and no local worker in the API.

### 6.4 DeliveryProcessor

`DeliveryProcessor.ProcessAsync(notificationId, attempt, maxAttempts, cancellationToken)` returns a `DeliveryResult(Outcome, Error)` where `Outcome` is `DeliveryOutcome.Delivered`, `Retry` or `FailedFinal` (`Services/Delivery/`), instead of throwing, so it is easy to test and each host decides what to do. `DeliveryProcessor.MaxAttempts = 3` is the constant the hosts pass; it must match the queue's maximum receives (1.4).

1. **Claim** the notification atomically with `TryClaimAsync(id, attempt)`: one `FindOneAndUpdate` that matches only when `status` is `queued` or `processing` **and** `attempts < attempt`, and sets status `processing`, `attempts = attempt`, `updatedAt`. If it returns null, return `Delivered` (nothing to do: unknown id, already `delivered` or `failed`, or this attempt was already claimed). Why this filter:
   - Two copies of the same SQS message carry the same attempt number, so only one can claim it and only one email is sent.
   - An attempt that crashed after claiming leaves status `processing`. The next receive has a higher attempt number and can still claim it.
2. Call `IEmailSender.SendAsync`.
3. **Success:** insert a delivery log (`success`), then set status `delivered`, set `deliveredAt`, clear `lastError`.
4. **Failure:** insert a delivery log (`failed`, with the exception message), set `lastError`. If `attempt >= maxAttempts`, set status `failed` and return `FailedFinal`. Otherwise set status `queued` and return `Retry`.

**Cancellation:** the token is passed to the claim and to `IEmailSender.SendAsync`. The delivery-log insert and status update after the send (success or failure) use `CancellationToken.None`, so a cancellation can't leave an email sent with no record of it. A send that throws because the token was cancelled (host shutting down) is **not** recorded as a failed attempt: the exception propagates and SQS redelivers the message (`catch ... when (!cancellationToken.IsCancellationRequested)`).

**Registration:** singleton (all its dependencies are singletons, and `LocalDeliveryWorker` is a hosted singleton). It is registered in B3.2 together with `IEmailSender`, because the API validates the DI graph at startup in Development.

Callers:
- **Worker Lambda:** `attempt` comes from `ApproximateReceiveCount`. On `Retry` or `FailedFinal` it **throws**, so SQS retries the message or moves it to the DLQ.
- **LocalDeliveryWorker:** loops up to `maxAttempts` with a 5-second delay while the result is `Retry`. An unexpected exception (e.g. MongoDB down) is logged and the worker moves on to the next notification.

### 6.5 Api and Worker

- **Api `Program.cs`:** the composition root. Calls `AddServices()` and `AddDataAccess(config)`, configures both authentication schemes, the global exception middleware and the validation error shape, and chooses the queue. With `Queue__Url` empty (local), it calls `AddEmailSender(config)` and `AddDelivery()` and registers `LocalNotificationQueue` (also as `INotificationQueue`) and the `LocalDeliveryWorker` hosted service. Otherwise it calls `AddSqsQueue(config)` (B5.1). It also calls `AddAWSLambdaHosting(LambdaEventSource.HttpApi)`, and kicks off index creation. Pipeline order: `ExceptionHandlingMiddleware` → `UseStatusCodePages` → `UseAuthentication` (B2) → `UseAuthorization` → `MapControllers`. `AddAWSLambdaHosting` is wired from B1.3 (it has no effect under Kestrel). The local port is fixed at **5080** in `Properties/launchSettings.json`.
- **Worker `Function.cs`** (B5.2): builds the service provider once, in a `static readonly` field, so it is reused between invocations and the MongoDB and SES clients stay warm. It exposes `FunctionHandler(SQSEvent, ILambdaContext)`.
  - **Startup:**
    - configuration from environment variables only (`Mongo__ConnectionString`, `Mongo__Database`, `Email__From`; region and credentials from the Lambda environment);
    - `AddLogging(builder => builder.AddLambdaLogger())`;
    - `AddServices()`, `AddDataAccess(config)`, `AddEmailSender(config)`, `AddDelivery()`;
    - then `IStartupValidator.Validate()`, because `ValidateOnStart()` only runs by itself inside a Generic Host. A missing setting fails the cold start with an options error in CloudWatch instead of failing on the first message.
  - **Per record:** the body (trimmed) is the notification id. `ApproximateReceiveCount` is the attempt number; if it's missing or not a positive integer, the handler throws and the message is retried. The handler calls `DeliveryProcessor.ProcessAsync(id, attempt, MaxAttempts, token)`, where the token fires 2 seconds before the Lambda timeout (`context.RemainingTime`). A send cut off by the timeout is then cancelled, not recorded as a failed attempt, and SQS redelivers.
  - **Outcomes:**
    - `Delivered` (including "nothing to claim", e.g. a duplicate): return normally, and Lambda deletes the message.
    - `Retry`: log a warning, then throw.
    - `FailedFinal`: log an error, then throw, so SQS moves the message to the DLQ after the 3rd receive.
    - The thrown `InvalidOperationException` names the attempt and the id but not the SES error, which is already in the delivery log and the log line.
    - Unexpected errors (MongoDB down) are not caught, so the message is retried.
  - **Logging** uses `Amazon.Lambda.Logging.AspNetCore` (`AddLambdaLogger`, a plain `ILoggerProvider` despite its name), not `Microsoft.Extensions.Logging.Console`. The console logger writes on a background thread, and Lambda freezes the environment as soon as the handler returns, so buffered lines can be delayed or lost.

---

## 7. Local Development

0. **SDK:** the .NET 10 SDK. `BE/global.json` makes `dotnet` use it even when a newer SDK is installed.
1. **MongoDB:** `docker compose up -d` from the repo root (Docker Desktop must be running). The compose file contains only the official `mongo:8` image, published on `127.0.0.1:27017` only (the container has no authentication, so it must not be reachable from the network), with a named volume `mongo-data` for `/data/db`. The data lives in Docker's own storage, not in the repo folder (the repo is under OneDrive, which must not sync live database files). `docker compose stop` keeps the data. `docker compose down -v` deletes it. Inspect with `docker compose exec mongo mongosh notifications`. Alternatively, point `Mongo__ConnectionString` at your Atlas cluster and skip Docker.
2. **API:** `dotnet run --project src/NotificationPlatform.Api`. Keep local settings in `appsettings.Development.json` (git-ignored) or .NET user-secrets: `Mongo__ConnectionString=mongodb://localhost:27017`, `Mongo__Database`, `Jwt__Secret`, `Email__From`, and no `Queue__Url`. Use a fixed local port, for example 5080, that the frontend's dev proxy points to.
3. **Email locally uses real SES.** You need an AWS profile on your machine (`aws configure`, region `us-east-1`) for an IAM user that can call `ses:SendEmail`. The one used is `notification-local-dev`: no console access, an inline policy allowing only `ses:SendEmail` and `ses:SendRawEmail`, and an access key used only on this machine. While SES is in the sandbox, verify every recipient address you test with. No domain is needed: verify single email addresses (skip the domain step of the SES "Get started" wizard). Mail from a Gmail sender sent through SES may land in spam.

4. **Sign-up locally:** set `"Registration": { "Enabled": true }` in `appsettings.Development.json`, otherwise register returns `403`.

**Creating a tenant account in production (admin only, B4.4).** Production sign-up is closed (`Registration__Enabled` unset). To onboard a tenant, run the API locally with `Registration:Enabled=true` and `Mongo:ConnectionString` set to the **Atlas** connection string, and run the frontend dev server. Register the tenant at `http://localhost:4200/register` (or `POST /api/auth/register`). Then give the tenant their email and password, and the API key from the welcome screen (they can also regenerate it). The account lives in Atlas, so it works on the deployed site straight away: the deployed API only needs the same database, not the same JWT secret. Alternative: set `Registration__Enabled=true` on the Lambda briefly, then remove it.

**Local check:** register through the API (curl or Postman), send a notification with the API key to a verified address, and see it arrive with status `delivered`. To test failure handling, send to an unverified address: SES rejects it, and you should see 3 failed attempts and a final `failed` status.

---

## 8. Manual AWS Setup Runbook

Pick **one region** and use it for everything, including the Atlas cluster. Do the steps in this order.

### 8.1 One-time setup

1. **Budget alert.** In Billing, create a monthly budget of a few dollars with an email alert. Do this first.
2. **MongoDB Atlas.** Create an M0 cluster in your chosen AWS region. Create one database user with read/write on the `notifications` database. Under Network Access, allow `0.0.0.0/0` (M0 has no private networking and Lambda has no fixed IP). Copy the connection string.
3. **SES.** *(Done early, in B3.2, in us-east-1: sender verified as an email-address identity, no domain.)* Verify the sender email address (the `Email__From` value). A new account is in the sandbox, so each recipient address you test with must be verified too. Requesting production access is optional and only needed for real recipients.
4. **SQS.**
   - Create the DLQ `notification-email-dlq` (standard).
   - Create `notification-email-queue` (standard) with visibility timeout **180 seconds** (at least 6 times the worker timeout) and a dead-letter queue pointing at the DLQ with **Maximum receives = 3**.
   - Copy the main queue URL.
5. **IAM roles** (Lambda as the trusted service for both):
   - `notification-worker-role`: the AWS-managed `AWSLambdaSQSQueueExecutionRole` policy, plus an inline policy allowing `ses:SendEmail` and `ses:SendRawEmail`.
   - `notification-api-role`: the AWS-managed `AWSLambdaBasicExecutionRole` policy, plus an inline policy allowing `sqs:SendMessage` on the main queue only.

### 8.2 Lambda functions

Both functions: runtime **.NET 10**, architecture **x86_64**.

| Setting | Worker | API |
| --- | --- | --- |
| Name | `notification-worker` | `notification-api` |
| Role | `notification-worker-role` | `notification-api-role` |
| Handler | `NotificationPlatform.Worker::NotificationPlatform.Worker.Function::FunctionHandler` | `NotificationPlatform.Api` (the assembly name, for minimal hosting with `AddAWSLambdaHosting`) |
| Memory | 256 MB | 512 MB |
| Timeout | 30 s | 15 s |
| Environment | see section 3 | see section 3 |
| Trigger | SQS: `notification-email-queue`, **batch size 1** | none (API Gateway invokes it) |

### 8.3 API Gateway

Create an **HTTP API** using quick create with the `notification-api` Lambda integration. This creates a `$default` route and a `$default` stage with auto-deploy. Copy the invoke URL host (`xxxx.execute-api.<region>.amazonaws.com`).

**Throttling (added 2026-12-14, B4.5).** On the `$default` stage, set default route throttling to **rate 20 requests/second, burst 40**. This is the outer cost guard for every endpoint, including unauthenticated ones: requests over it get `429` from API Gateway before any Lambda runs. The per-tenant send limits (section 5.8) are the inner guard. Lambda reserved concurrency is not used: new accounts have a low concurrency quota and AWS requires keeping some of it unreserved.

### 8.4 S3 and CloudFront

The S3 bucket and the CloudFront distribution serve the frontend and route `/api/*` to the backend, so they are described in `FE-02-details.md`, section 10. The backend-specific requirement is the `/api/*` behavior: **all HTTP methods allowed**, cache policy **`CachingDisabled`**, origin request policy **`AllViewerExceptHostHeader`** (this forwards the `Authorization` and `X-API-Key` headers and query strings, while letting API Gateway see its own host).

### 8.5 Deploying code (repeat whenever code changes)

From `BE/`:

```
dotnet publish src/NotificationPlatform.Api    -c Release -r linux-x64 --self-contained false -o publish/api
dotnet publish src/NotificationPlatform.Worker -c Release -r linux-x64 --self-contained false -o publish/worker
```

Zip the **contents** of each publish folder (the DLLs must be at the root of the zip, not inside a subfolder). Upload each zip in the Lambda console under Code → Upload from → .zip file.

`appsettings.Development.json` (local JWT secret, sign-up on) is **never published**: the Api `.csproj` sets `CopyToPublishDirectory="Never"` on it (B5.1), so the zip only contains `appsettings.json`. Lambda runs as `Production`, so the file would be ignored anyway, but secrets shouldn't ship in a deployment artifact.

### 8.6 Smoke test

1. Open `https://<id>.cloudfront.net/api/health` and check for 200.
2. Open `/register` and confirm it says "Sign-up is closed". Create a tenant the admin way (section 7), then log in on the CloudFront site.
3. Send a test email to a **verified** SES address and confirm it arrives and shows `delivered`.
4. Call `POST /api/notifications` with the API key using curl or Postman.
5. Force a failure by sending to an unverified recipient. Confirm 3 failed attempts appear on the detail page, the status becomes `failed`, and the message lands in the DLQ (visible in the SQS console).

### 8.7 Free tier and costs

Lambda, SQS, CloudFront and CloudWatch fit inside the always-free allowances at this scale. API Gateway and SES are not on the always-free list, so they run on the signup credits and then cost very little (about $1 per million API requests, $0.10 per 1,000 emails). Accounts created after 15 July 2025 start on a Free plan that lasts up to 6 months or until credits run out. Upgrade to the Paid plan to keep the deployment running. Always-free services stay free within their limits on both plans.

Expect the first request after idle time to be slower (Lambda cold start).

---

## 9. Testing

Unit tests live in `NotificationPlatform.Services.Tests` and use mocks of the Services abstractions, so no database or AWS is needed.

| Area | Cases |
| --- | --- |
| `TokenService` | Token contains the expected claims and expiry. An expired or tampered token fails validation |
| `AuthService` | Register hashes the password and generates an API key. Duplicate email fails. Login with a wrong password fails. Regenerate saves the new key's hash and prefix and returns the key; a missing tenant returns null |
| `ApiKeyService` | Generated keys have the `np_` prefix. The hash is deterministic. Two keys differ. Format check accepts generated keys and rejects malformed ones. `Matches` is true only for the key's own hash |
| `NotificationService` | Creates a `queued` notification and enqueues its id. If enqueue fails, the notification is marked `failed` with the fixed message and `EnqueueFailed` is returned. Send limits: the rolling windows are `now - 1 min` and `now - 24 h`; at the per-minute or daily limit → `LimitReached` with the message, nothing inserted or enqueued; just under both → queued. A request cancelled after the insert still enqueues (non-cancellable token). List caps `pageSize` at 100 and passes the status filter. Details return the attempts; an id not found for the tenant returns null without reading logs |
| `DashboardService` | Stats count each status for the tenant |
| `DeliveryProcessor` | Success on first attempt. Failure then success. Final failure at the last attempt. Nothing to claim (already delivered, duplicate) is skipped without sending. Cancellation after a successful send still records it. Uses a hand-written `FakeEmailSender` |

End-to-end checks are the manual "done when" checks in the plan's milestones and the smoke test in section 8.6.

---

## 10. Change Log

Decisions made during the build that change or refine this specification. Each one is also applied in place above.

| Date | Milestone | Change | Sections |
| --- | --- | --- | --- |
| 2026-11-13 | B1 planning | Domain models live in `DomainModels/` (namespace `NotificationPlatform.Domain.DomainModels`), not `Entities/` | 6.1 |
| 2026-11-14 | B1.1 | .NET 10 SDK pinned with `BE/global.json` | 7 |
| 2026-11-15 | B1.2 | Options classes are added in the milestone that uses them. Only `MongoOptions` exists after B1 | 3 |
| 2026-11-15 | B1.2 | Index creation runs right after `Build()` in `Program.cs`, inside one try/catch that logs and continues | 4 |
| 2026-11-15 | B1.2 | `INotificationDataAccess` gains `MarkProcessingAsync(id, attempt)`. `UpdateStatusAsync` signature fixed as `(id, status, lastError, deliveredAt)`. `ListAsync` returns `(Items, Total)`. All abstraction methods take `CancellationToken cancellationToken = default` | 6.2, 6.4 |
| 2026-11-15 | B1.2 | `MongoContext.GetCollection<T>()` with collection name = camelCase type name + "s". Generic `MongoDataAccessBase<T>` base class for all Mongo DALs. BSON mapping by conventions only (camelCase, ignore extra elements), ids by driver defaults | 6.3 |
| 2026-11-15 | B1.2 | `DeliveryProcessor` doesn't pass the cancellation token to the bookkeeping writes after a successful send | 6.4 |
| 2026-11-15 | B1.2 | docker-compose: `mongo:8`, bound to `127.0.0.1` only, named volume `mongo-data` | 7 |
| 2026-11-15 | B1.3 | Keep the custom `{ error, fields }` shape (not ProblemDetails) and guarantee it for every error: validation factory, exception middleware, `SuppressMapClientErrors` + `UseStatusCodePages` for bodiless 4xx, explicit `ErrorResponse` for specific messages | 5.1 |
| 2026-11-15 | B1.3 | `fields` keys normalised to camelCase (`$.password`/`Password` → `password`, missing body → `body`). Raw JSON parser messages hidden. Parameter-level "required" noise dropped | 5.1 |
| 2026-11-15 | B1.3 | Exception middleware ignores client disconnects and rethrows if the response has started | 5.1 |
| 2026-11-15 | B1.3 | Health doesn't check the database. Pipeline order fixed. Lambda hosting wired now. Port 5080 | 5.6, 6.5 |
| 2026-11-16 | B2.1 | Issuer/audience constants on `JwtOptions`. Tokens built with `JsonWebTokenHandler`. `CreateValidationParameters()` shared by `AddJwtBearer` and tests, with HS256 pinned. Times from `TimeProvider`, truncated to whole seconds | 2.1, 6.2 |
| 2026-11-16 | B2.1 | `JwtOptions` bound and validated in the Api host only, because the Worker has no JWT secret | 2.1 |
| 2026-11-16 | B2.1 | `ApiKeyService.Generate()` returns `GeneratedApiKey(Key, Hash, Prefix)`. Hash is lowercase hex | 2.2 |
| 2026-11-16 | B2.2 | Naming rule: method parameters get full names (`cancellationToken`, not `ct`). Short lambda parameters (`n => n.TenantId`) are fine. Existing code and doc signatures updated | 6.2, 6.4 |
| 2026-11-16 | B2.2 | `ITenantDataAccess.InsertAsync` returns `bool` (false = email taken), decided by the unique index | 6.2 |
| 2026-11-16 | B2.2 | `AuthService` returns `RegisteredTenant` / `AuthSession` or null. BCrypt enhanced variant. Email trimmed and lowercased. Dummy-hash verify for unknown emails | 2.1, 6.2 |
| 2026-11-16 | B2.2 | Register returns 200. Error messages for 409 and 401 fixed. `/auth/me` returns 401 if the tenant no longer exists | 5.2 |
| 2026-11-16 | B2.2 | `User.GetTenantId()` created in B2.2. Bearer configured from `TokenService` through DI | 2.3 |
| 2026-11-16 | B2.2 | Lifetimes: data access singletons, `AuthService` scoped. Timestamps are not rounded to MongoDB's millisecond precision (a millisecond-rounding helper was judged overkill and removed) | 6.2 |
| 2026-11-16 | B2.3 | ApiKey handler steps fixed: `NoResult` for a missing header, format check before any database call, lookup by hash, `Matches` (fixed-time) as defence in depth, single `tenant_id` claim. `ApiKeyService` gains `HasValidFormat` and `Matches` | 2.3, 6.2, 9 |
| 2026-11-18 | B3.1 | Atomic claim: `TryClaimAsync(id, attempt)` (one `FindOneAndUpdate`, matches `queued`/`processing` with `attempts < attempt`) replaces `GetByIdForProcessingAsync` + `MarkProcessingAsync`, so duplicate SQS messages can't send twice and a crashed attempt is still retried. Matches interview guide §19 | 6.2, 6.4 |
| 2026-11-18 | B3.1 | Second notifications index is `{ tenantId: 1, status: 1, createdAt: -1 }` (ESR) instead of `{ tenantId: 1, status: 1 }`. Matches interview guide §19 | 4 |
| 2026-11-18 | B3.1 | `DeliveryResult(Outcome, Error)` with `DeliveryOutcome` enum, `DeliveryProcessor.MaxAttempts = 3`. Failure bookkeeping also uses `CancellationToken.None`; a cancelled send is not recorded as a failed attempt. Processor registered in B3.2. DALs take `updatedAt` from `TimeProvider` | 6.3, 6.4, 9 |
| 2026-11-21 | B3.2 | `AddIntegrations(config)` replaced by per-adapter `AddEmailSender(config)` (now) and `AddSqsQueue(config)` (B5.1), so the production API Lambda doesn't need `Email__From`. `EmailOptions` bound only where email is sent. New `AddDelivery()` registers `DeliveryProcessor`. Region us-east-1 | 3, 6.2, 6.3, 6.5 |
| 2026-11-21 | B3.2 | `NotificationService.CreateAsync` returns the notification or null (enqueue failed; replaced by `CreateNotificationResult` in B4.5). Request token only on the insert, `CancellationToken.None` for the enqueue and the failure update. `lastError` and the 503 use fixed messages, never exception details | 1.3, 6.2, 9 |
| 2026-11-21 | B3.2 | Local worker: 5-second retry delay, one notification at a time, unexpected errors logged without stopping the worker | 1.5, 6.4 |
| 2026-11-21 | B3.2 | SES set up early (B6.1 step 3): email-address identities, no domain. Local IAM user `notification-local-dev` limited to `ses:SendEmail`/`ses:SendRawEmail` | 7, 8.1 |
| 2026-11-26 | B4.1 | Read logic split: `NotificationService` gets `ListAsync` and `GetDetailsAsync` (shared with the public API in B4.3); `DashboardService` keeps only `GetStatsAsync` (four counts in parallel). New `PagedResult<T>`, `NotificationDetails`, `NotificationStats` | 6.2, 9 |
| 2026-11-26 | B4.1 | Query validation on the dashboard list: `status` via `[AllowedValues]` (null allowed), `page`/`pageSize` via `[Range]`, so bad values return `400` with `fields`. `pageSize` over 100 is capped and the used value is returned. Query/route type errors show "The value is invalid." without echoing the input | 5.1, 5.7 |
| 2026-11-26 | B4.2 | API key regeneration is `AuthService.RegenerateApiKeyAsync` (not `ApiKeyService`, which stays a pure crypto helper with no database). `ITenantDataAccess.UpdateApiKeyAsync` returns `bool` so a deleted tenant gives `401`. New `TenantsController` (`POST /api/tenants/keys`) | 5.3, 6.2, 9 |
| 2026-11-26 | B4.2 | `POST /api/dashboard/test-email` reuses `NotificationService.CreateAsync`; the 503 message is one shared constant (`NotificationsController.EnqueueFailedMessage`) | 5.4 |
| 2026-11-26 | B4.3 | Public `GET /notifications` also accepts the `status` filter (user decision). Both lists bind one validated query model, `NotificationListQuery` (record with defaults). Delivery-log reads stay by `notificationId` only, behind the tenant-checked lookup (user decision) | 5.5, 5.7 |
| 2026-11-26 | B4.3 | Two-tenant isolation verified on every endpoint (lists, details, stats, `me`): each tenant sees only its own data, the other's ids return `404` | 5.7 |
| 2026-12-14 | B4.4 | **Sign-up closed** (user decision, to stop strangers running up AWS costs): `RegistrationOptions.Enabled` (Api, default `false`). `POST /auth/register` → `403` when closed, checked before the duplicate-email check. New `GET /auth/registration` → `{ enabled }`. The admin creates accounts by running the API locally against Atlas | 3, 5.1, 5.2, 7 |
| 2026-12-14 | B4.5 | **Per-tenant send limits** (user decision): 10/min and 100/24 h, rolling, counted in MongoDB (`CountCreatedSinceAsync`) before the insert; `429` from both send endpoints. `CreateAsync` returns `CreateNotificationResult` (`Queued`/`LimitReached`/`EnqueueFailed`) instead of notification-or-null; `NotificationsController.ToSendResponse` maps it for both controllers. API Gateway stage throttling (20 rps, burst 40) added to the runbook as the outer guard. The ideal distributed design (token-bucket middleware + Redis) is in the interview guide only | 3, 5.4, 5.5, 5.8, 8.3, 9 |
| 2026-12-23 | B5.1 | `SqsNotificationQueue` (body = notification id only, SDK errors not caught → `503` via `NotificationService`) and `AddSqsQueue(config)`: `QueueOptions` `[Required, Url]` validated on start, singleton `AmazonSQSClient` on the default credential chain. `Program.cs` calls it when `Queue__Url` is set. Api `.csproj` excludes `appsettings.Development.json` from publish | 6.3, 6.5, 8.5 |
| 2026-12-23 | B5.2 | Worker `Function.cs`: provider built once (`static readonly`), environment-variable config, `IStartupValidator.Validate()` (ValidateOnStart needs it outside a host), `AddLambdaLogger` instead of the console logger, `ApproximateReceiveCount` as attempt (invalid → throw), timeout token at `RemainingTime - 2 s`, throw on `Retry`/`FailedFinal`. Batch size must stay 1 | 1.4, 6.5 |
