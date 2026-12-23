# Backend Tasks

Specs: `docs/BE-01-plan.md` (what and order) and `docs/BE-02-details.md` (how). Section numbers below refer to those files.

**How to work through this file**
- Take the first unchecked task. Enter plan mode first, then implement.
- A task is done only when `dotnet build` passes, its tests pass (where listed) and its "Done when" check works. Then tick it `[x]`.
- Stop after each task so it can be reviewed and committed. Do not start the next one.
- Follow the dependency rules in BE-01 section 6.3. Do not build anything listed as out of scope (BE-01 section 3).

---

## B1. Foundation

- [x] **B1.1 Solution and projects**
  Create `BE/NotificationPlatform.sln`, the six `src` projects and `tests/NotificationPlatform.Services.Tests`, with NuGet packages and project references exactly as in BE-01 sections 4 and 6.
  *Done when:* `dotnet build` passes and no project references violate the rules in 6.3.

- [x] **B1.2 Domain, abstractions and data layer**
  Domain entities and status constants. The five interfaces in `Services/Abstractions`. In DataAccess: `MongoContext`, `MongoIndexInitializer` (indexes from BE-02 section 4), `AddDataAccess(config)`. Root `docker-compose.yml` with MongoDB only.
  *Done when:* `docker compose up` starts Mongo and the indexes are created on API startup.

- [x] **B1.3 API host skeleton**
  `Program.cs` composition root with options classes validated at startup, global exception middleware, the `Error` response shape for validation failures, camelCase JSON, `api` route prefix, and the Health controller. Fixed local port 5080.
  *Done when:* `GET /api/health` returns `200 { status: "ok" }` locally.

## B2. Auth

- [x] **B2.1 Token and API key services**
  `TokenService` (HS256, claims `sub`, `tenant_id`, `email`, `name`, `exp`), `JwtOptions`, `ApiKeyService` (`np_` key, SHA-256 hash, display prefix). Unit tests per BE-02 section 9.
  *Done when:* the `TokenService` and `ApiKeyService` tests pass.

- [x] **B2.2 Auth service and endpoints**
  `AuthService` with BCrypt, `TenantDataAccess`, and the Auth controller (`register`, `login`, `me`). JWT bearer scheme with 30 second clock skew and `MapInboundClaims = false`. Validation rules from BE-02 section 5.7. Unit tests for `AuthService`.
  *Done when:* register returns a token and an API key, `/auth/me` works with the token and returns 401 without it, a wrong password returns 401, a short password returns 400 with field errors, and a duplicate email returns 409.

- [x] **B2.3 API key authentication**
  `ApiKeyAuthenticationHandler` (scheme `ApiKey`, fixed-time hash comparison) and the `User.GetTenantId()` extension.
  *Done when:* a temporary protected endpoint accepts a valid `X-API-Key` and returns 401 for a missing or wrong key.

## B3. Sending

- [x] **B3.1 Delivery processor**
  `NotificationDataAccess`, `DeliveryLogDataAccess` and `DeliveryProcessor` (BE-02 section 6.4). Unit tests with a fake `IEmailSender`.
  *Done when:* tests pass for success, retry then success, final failure and the already-delivered skip.

- [x] **B3.2 Notifications service and send endpoint**
  `SesEmailSender`, `NotificationService` (create, enqueue, handle enqueue failure), `LocalNotificationQueue` with `LocalDeliveryWorker` (3 attempts), and `POST /api/notifications` with API key auth. Unit tests for `NotificationService`.
  *Done when:* sending to a verified address delivers a real email and the status becomes `delivered`. Sending to an unverified address ends as `failed` with 3 delivery logs.

## B4. Dashboard API (the frontend can start after this milestone)

- [x] **B4.1 Dashboard read endpoints**
  `DashboardService` and the Dashboard controller: `stats`, `notifications` list with status filter and paging, and `notifications/{id}` with delivery attempts.
  *Done when:* each endpoint matches the contract in BE-02 section 5, and an unknown or another tenant's id returns 404.

- [x] **B4.2 Test email and key regeneration**
  `POST /api/dashboard/test-email` and `POST /api/tenants/keys`.
  *Done when:* a test email is sent as the logged-in tenant, and after regenerating, the old key returns 401 and the new key works.

- [x] **B4.3 Public read endpoints and isolation check**
  `GET /api/notifications` and `GET /api/notifications/{id}` for API key callers.
  *Done when:* with two tenants registered, each only ever sees its own data on every endpoint, and every response matches the contract in section 5.

- [x] **B4.4 Closed sign-up**
  Added 2026-12-14 (user decision: no public account creation before deploying). `RegistrationOptions` (`Registration__Enabled`, default off), `403` on register when closed, `GET /api/auth/registration`. Admin onboarding in BE-02 section 7.
  *Done when:* with the flag off, `GET /api/auth/registration` returns `{ enabled: false }` and register returns `403`; with it on, register works.

- [x] **B4.5 Per-tenant send limits**
  Added 2026-12-14 (user decision). 10 per minute and 100 per 24 hours per tenant, counted in MongoDB before the insert, `429` from both send endpoints (BE-02 section 5.8). Unit tests for `NotificationService`.
  *Done when:* the 11th send within a minute returns `429` and stores nothing, a test email over the limit also gets `429`, and a lowered daily limit returns the daily message.

## B5. AWS pieces

- [x] **B5.1 SQS queue**
  `SqsNotificationQueue` and the `Program.cs` switch: SQS when `Queue__Url` is set, otherwise the local queue.
  *Done when:* it builds and local mode still works. Real behaviour is verified in B6.

- [x] **B5.2 Worker Lambda**
  `Worker/Function.cs`: service provider built once, reads `ApproximateReceiveCount` as the attempt number, calls `DeliveryProcessor`, throws on `Retry` or `FailedFinal`.
  *Done when:* it builds. Real behaviour is verified in B6.

## B6. Deploy (manual, AWS console)

Done by hand on purpose, to learn each resource (user decision 2026-12-13). B7 then rebuilds the same stack with Terraform and this manual setup is torn down.

- [ ] **B6.1 One-time AWS setup**
  Budget alert, Atlas M0 cluster, SES sender verification, SQS queue and DLQ (visibility timeout 180 s, max receives 3), IAM roles (BE-02 section 8.1).
  *Done when:* a test message can be sent to the queue in the console and the sender address shows as verified.

- [ ] **B6.2 Lambdas and API Gateway**
  Publish and zip both projects, create the two Lambdas with environment variables (leave `Registration__Enabled` unset), the SQS trigger (batch size 1) and the HTTP API with stage throttling (BE-02 sections 8.2, 8.3, 8.5).
  *Done when:* the API Gateway URL returns 200 on `/api/health`.

- [ ] **B6.3 CloudFront and smoke test**
  Done together with FE task F6.1 (the `/api/*` behaviour is described in BE-02 section 8.4). Then run the smoke test in section 8.6.
  *Done when:* all five smoke-test checks pass, including 3 failed attempts and a message in the DLQ.

## B7. Infrastructure as code (Terraform)

Added 2026-12-13 (user decision). Everything B6 created by hand, rebuilt from code in `infra/` at the repo root. Kept outside Terraform: MongoDB Atlas (a separate service) and the SES email identities (already verified; can be imported later). Secrets (JWT secret, Mongo connection string) are sensitive Terraform variables, never committed.

- [ ] **B7.1 Terraform foundation**
  `infra/` with the AWS provider pinned, an S3 remote state backend with native state locking (`use_lockfile`), variables and outputs, a git-ignored `*.tfvars` for secrets. The state bucket is created once by hand (it can't store its own state).
  *Done when:* `terraform init`, `fmt -check`, `validate` and `plan` run cleanly.

- [ ] **B7.2 Backend resources**
  SQS queue + DLQ (redrive, visibility timeout 180 s, max receives 3), the two IAM roles with least-privilege policies, both Lambdas (settings from BE-02 section 8.2; environment variables from variables; `ignore_changes` on code so deploys stay with the pipeline), the SQS event source mapping (batch size 1), the HTTP API with its route, stage (with throttling) and invoke permission, and the budget alert.
  *Done when:* `terraform plan` shows exactly these resources and `terraform validate` passes.

- [ ] **B7.3 Frontend and edge resources**
  Private S3 bucket with Origin Access Control and bucket policy, the CloudFront SPA rewrite function, and the distribution with the default and `/api/*` behaviours (FE-02 section 10). Outputs: CloudFront domain, bucket name, distribution id, function names.
  *Done when:* `terraform plan` shows these resources with the same settings as the manual setup.

- [ ] **B7.4 Switch over to Terraform**
  Tear down the manual B6/F6 resources, `terraform apply`, deploy the code once, and re-run the B6.3 smoke test.
  *Done when:* the whole stack exists from code, the smoke test passes, and a second `terraform plan` reports no changes.

## B8. CI/CD (GitHub Actions)

Added 2026-12-13 (user decision): built last, after the Terraform stack (B7), so the pipeline has real targets and can read the Terraform outputs. Covers `BE/`, `FE/` and `infra/`. Whether the pipeline also runs `terraform apply` (which needs a broader role) is decided when B8 is planned.

- [ ] **B8.1 CI workflow**
  `.github/workflows/ci.yml`: on every push and pull request, restore, build and test the backend (`dotnet test`) and the frontend (`npm ci`, `ng build`, `ng test` in headless Chrome), as parallel jobs with dependency caching, plus `terraform fmt -check` and `terraform validate` for `infra/`.
  *Done when:* a push shows both jobs green on GitHub, and a deliberately failing test turns the run red.

- [ ] **B8.2 AWS access for GitHub (OIDC)**
  IAM OIDC identity provider for `token.actions.githubusercontent.com` and a `github-deploy-role`, both defined in Terraform, trusted only for this repo's `main` branch, with least-privilege permissions: update code of the two Lambdas, sync the S3 bucket, invalidate the CloudFront distribution. No AWS keys stored in GitHub.
  *Done when:* a workflow on `main` can run `aws sts get-caller-identity` as the role, and the same workflow from another branch is refused.

- [ ] **B8.3 CD workflow**
  On push to `main`, after CI passes: publish and zip the API and Worker and `aws lambda update-function-code` both; `ng build`, `aws s3 sync --delete`, CloudFront invalidation of `/*`; then a smoke test on `https://<cloudfront>/api/health`. Replaces the manual steps in BE-02 section 8.5 and FE-02 section 10.6.
  *Done when:* a commit to `main` reaches production with no manual step, and the smoke test passes in the run.
