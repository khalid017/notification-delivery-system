# Frontend Tasks

Specs: `docs/FE-01-plan.md` (what, rules and order) and `docs/FE-02-details.md` (screens, patterns, deployment). The API contract is `docs/BE-02-details.md` section 5.

The project already exists in this folder (Angular 20, project name `portal`). Do not run `ng new`.

**How to work through this file**
- Take the first unchecked task. Enter plan mode first, then implement.
- A task is done only when `ng build` passes, its tests pass (where listed) and its "Done when" check works in the browser. Then tick it `[x]`.
- Stop after each task so it can be reviewed and committed. Do not start the next one.
- Follow the coding rules in FE-01 section 7. Use no experimental APIs and build nothing listed as out of scope (FE-01 section 3).
- Backend milestones B1 to B4 should be done first, so tasks can be checked against the real API.

---

## F1. Scaffold and main layout

- [x] **F1.1 Design system and config**
  Design tokens and global classes in `styles.css` (FE-02 section 1), Inter font, page title, `proxy.conf.json` wired into `angular.json`, and the default template removed from `app.html`.
  *Done when:* `npm start` runs and `/api/health` works through the proxy.

- [x] **F1.2 Main layout and routes**
  `app.config.ts` providers, lazy routes with placeholder pages (FE-02 section 5.7), the main layout with sidebar, header and user menu (FE-02 section 2).
  *Done when:* navigation between the placeholder pages works, "Notifications" stays highlighted on `/notifications/:id`, and the user menu opens and closes on outside click and Escape.

## F2. Auth

- [x] **F2.1 Auth core**
  Models, `jwt.util`, `AuthService`, `authInterceptor`, `authGuard`, `guestGuard`, `pendingKeyGuard` (FE-02 section 5.2). Tests listed in FE-02 section 8 for these.
  *Done when:* the tests pass, and a logged-out visit to `/overview` redirects to `/login?returnUrl=...`.

- [x] **F2.2 Login screen**
  The Login page with all states: validation, wrong credentials, server error, expired session banner, returnUrl handling (FE-02 section 3.1).
  *Done when:* you can log in against the real API, and an expired or invalid token returns you to login with the "session expired" message.

- [x] **F2.3 Register and API key reveal**
  The shared `api-key-reveal` component, the Register page with server error mapping, and the Welcome page (FE-02 sections 3.2 and 3.3). Test for `api-key-reveal`.
  *Done when:* you can register, see the key screen with Continue disabled until the box is ticked, land on `/overview`, log out and log back in. A refresh on `/welcome` redirects to `/overview`.

## F3. Overview

- [x] **F3.1 Shared display components**
  `status-badge`, `stat-card`, `time-ago` with `Clock`, and `pager` (FE-02 section 4). `banner` and `copy-button` already exist (built in F2.2 and F2.3). Tests for `status-badge` and `pager`.
  *Done when:* the tests pass and the components render correctly for every status.

- [x] **F3.2 Overview page**
  `DashboardService` and the Overview page: stat cards, recent notifications table, 5 second polling, skeleton, empty and error states (FE-02 sections 3.4 and 5.3).
  *Done when:* numbers and rows update on their own within 5 seconds of a status change, and stopping the backend shows the error banner and keeps the last data.

## F4. Notifications

- [x] **F4.1 Notifications list**
  Filter chips, table, pager, Refresh, skeleton, empty and error states (FE-02 sections 3.5 and 5.4).
  *Done when:* filtering and paging work, choosing a chip resets to page 1, and rows open the detail page.

- [x] **F4.2 Notification detail**
  Summary card, message body, delivery attempts timeline, polling while the status is `queued` or `processing`, and the not-found state (FE-02 sections 3.6 and 5.4).
  *Done when:* a failed notification shows 3 attempts with errors, and a `queued` one updates to its final status without a reload.

## F5. Send test email and API key

- [x] **F5.1 Send test email**
  Typed form, validation, success banner, and 400 and 503 handling (FE-02 section 3.7).
  *Done when:* sending queues an email, shows the banner linking to Notifications, and resets the form.

- [x] **F5.2 API key page**
  `TenantService`, `confirm-dialog` on the native `<dialog>`, the regenerate flow using `api-key-reveal`, masked key and quick start snippet (FE-02 sections 3.8 and 4).
  *Done when:* regenerating shows the new key once, the masked prefix updates after "Done", and the old key no longer works against the API.

- [x] **F5.3 Closed sign-up screen and limit messages**
  Added 2026-12-14 (with BE B4.4 and B4.5). Register checks `GET /api/auth/registration`: loading skeleton, then the form (open) or "Sign-up is closed. Contact the administrator to create an account." (closed, also after a `403`). Send test email shows the API's `429` message (FE-02 sections 3.2 and 3.7).
  *Done when:* with sign-up closed the register page shows the closed card and no form, with it open the form works, and a test email over the limit shows the limit message.

## F6. Deploy (manual, AWS console)

- [ ] **F6.1 S3 and CloudFront**
  `ng build`, private S3 bucket, the SPA rewrite function, and the CloudFront distribution with the `/api/*` behaviour (FE-02 section 10). Done together with BE task B6.3.
  *Done when:* the CloudFront URL serves the dashboard, a refresh on `/notifications` works, and the full flow (log in with an admin-created account, send, watch it reach `delivered`) works against the deployed API. `/register` shows "Sign-up is closed".

## F7. CI/CD

Built in BE tasks milestone **B8** (one pipeline for the whole repo; the S3 bucket and CloudFront are defined in Terraform in BE milestone B7): CI runs `npm ci`, `ng build` and `ng test` on every push and pull request; CD builds the dashboard, syncs it to S3 and invalidates CloudFront on every push to `main`.
