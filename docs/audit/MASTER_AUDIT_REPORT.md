# Master audit report

## Executive summary

| | |
|---|---|
| Repository | harryexson/Ablavo-Ai-Agent-for-Applications-SaaS |
| Branch | audit/standalone-ai-saas-remediation, pushed; pull request 1 open against main, not merged |
| Base commit | e455cb4 |
| Initial condition | 59 tests passing, but critical security and billing defects they did not cover |
| Final condition on the branch | GitHub Actions at 648cd6d: 204 tests in 16 files pass, type check, SDK install, builds and critical dependency audit pass; AI evaluation fails (unsupported-question refusal 4/6). Playwright tests never passed and are not in CI. |
| Deployed environments | Unchanged: production runs pre-audit code (commit f4e829c); the staging API is switched off |
| Readiness score | 37 → 70 / 100 (see PRODUCTION_READINESS_REPORT.md) |
| Status update 2026-12-03 | Since the first version of this report: end-user export and deletion, operator dashboard, TOTP two-factor, developer documentation pages and OpenAPI response schemas, coverage report and trusted-only completion toggles were added. Register entries below that describe these as open (DOC-01, ADM-01, ONB-01, PRIV-01, BIL-05, SEC-09) are superseded by the matrix. SEC-12 is mitigated by taking staging offline. Migration 0002 is new. |
| Recommendation | **STAGING READY** (the audit branch is suitable for isolated staging verification). Not ready for customers. |

This was a single-pass review by one automated reviewer. It is not a penetration test or a compliance assessment. Sections of the brief not covered in depth are listed under "Limits of this audit".

## Findings summary

Total: **43**. Remediated on the branch: **22** (includes fixes marked untested or not yet run). Remaining: **21**.

| Severity | Found | Remediated |
|---|---|---|
| P0 | 4 | 4 |
| P1 | 16 | 9 |
| P2 | 18 | 8 |
| P3 | 5 | 1 |
| P4 | 0 | 0 |

External blockers: AI-01, EXT-01, EXT-02, OPS-03 accounts, SDK publication and deployment approval.

## Register

### SEC-01 · P0 · Outbound requests (SSRF)

- **Initial status:** INSECURE  ·  **Remediation:** FIXED
- **Evidence:** 8 IPv6 spellings of private addresses and 2 reserved IPv4 ranges passed the guard (tests failed on e455cb4). Webhook delivery also followed redirects (code review).
- **Location:** packages/knowledge-engine/src/fetch.ts:11,50; apps/api/src/services/webhooks.ts:39
- **Root cause:** Prefix string matching on IPv6; DNS checked separately from the connection.
- **Business impact:** A verified developer could make the API request loopback, private-network or cloud-metadata addresses.
- **Remediation:** net.BlockList; IPv6 limited to public unicast; address checked at connect time; redirects refused; response size capped while downloading.
- **Verification:** tests/integration/security.test.ts SEC-01 (15 cases incl. rebinding); manual run against real hosts
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Not deployed

### SEC-02 · P0 · Email verification

- **Initial status:** INSECURE  ·  **Remediation:** FIXED
- **Evidence:** A link issued to address A verified the account after its email was changed to B.
- **Location:** apps/api/src/routes/account.ts:64
- **Root cause:** Verification tokens were not tied to an address and survived an email change.
- **Business impact:** Anyone could mark an address they don't own as verified, and then accept invitations sent to it.
- **Remediation:** All email tokens are deleted when the address changes.
- **Verification:** tests/integration/security.test.ts SEC-02
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Not deployed

### SEC-03 · P0 · Platform administration

- **Initial status:** INSECURE  ·  **Remediation:** FIXED
- **Evidence:** Registered a configured admin address, changed to another address, verified it and received 200 from /v1/admin/overview.
- **Location:** apps/api/src/routes/auth.ts:87; apps/api/src/routes/account.ts:64
- **Root cause:** Admin role was stored at sign-up, before ownership was proven, and was kept after an email change.
- **Business impact:** Takeover of the platform admin console wherever SUPERADMIN_EMAILS names an unregistered address.
- **Remediation:** Role granted only on verification of a configured address; removed on email change.
- **Verification:** tests/integration/security.test.ts SEC-03 (2 cases)
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Production does not set SUPERADMIN_EMAILS today; check for stray platform_role values after deploying.

### SEC-04 · P1 · Team roles

- **Initial status:** INSECURE  ·  **Remediation:** FIXED
- **Evidence:** An admin demoted an owner (200).
- **Location:** apps/api/src/routes/organizations.ts:168
- **Root cause:** Only the granting of ownership was restricted.
- **Business impact:** An admin could strip or remove owners.
- **Remediation:** Only owners may change or remove another owner. Seat limit also re-checked on invitation acceptance (code review).
- **Verification:** tests/integration/security.test.ts SEC-04. The seat re-check has no dedicated test.
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Not deployed

### SEC-05 · P1 · Entitlements

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** Production sessions still issued (201) after the plan returned to Free.
- **Location:** apps/api/src/routes/runtime.ts:105
- **Root cause:** Plan checked only when publishing.
- **Business impact:** Cancelled customers kept production service.
- **Remediation:** Checked on every production session and message; past_due is a grace period.
- **Verification:** tests/integration/security.test.ts SEC-05
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Not deployed

### SEC-06 · P1 · Action confirmation

- **Initial status:** INSECURE  ·  **Remediation:** FIXED
- **Evidence:** confirmed:true ran a high-risk action in one request; pending confirmations never expired; medium-risk actions could skip confirmation.
- **Location:** apps/api/src/routes/runtime.ts:209; packages/action-engine/src/index.ts:67
- **Root cause:** Client-asserted confirmation flag and no expiry.
- **Business impact:** Sensitive changes without a separate confirmation step.
- **Remediation:** Flag removed; confirmation is a second request against the stored input, expires after 10 minutes; only low-risk actions may opt out. BREAKING: SDK execute() lost its third argument.
- **Verification:** tests/integration/security.test.ts SEC-06; browser run of the confirm card
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** The confirming token is the end user's browser token, so script running in the host page can still confirm. See SECURITY_AUDIT.md.

### SEC-07 · P2 · Action outcome

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** A timed-out call was recorded as failed.
- **Location:** apps/api/src/routes/runtime.ts:251; packages/action-engine/src/index.ts
- **Root cause:** No state for an unknown outcome.
- **Business impact:** Users might retry work that had already happened.
- **Remediation:** New unknown state for timeouts, 5xx and unreadable 2xx responses; shown distinctly in the widget.
- **Verification:** tests/integration/security.test.ts SEC-07
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Widget wording not seen in a browser

### SEC-08 · P2 · Rate limiting

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** trustProxy:true takes the client-supplied left-most X-Forwarded-For value (the test suite uses this to reset limits).
- **Location:** apps/api/src/app.ts:37
- **Root cause:** Trusted proxy hop count not configured.
- **Business impact:** Per-IP limits (global and sign-up) can probably be bypassed. Behind the Vercel rewrite, real users may also share an address.
- **Remediation:** Set the exact trusted hop count after observing headers through Vercel and Railway on staging.
- **Verification:** Needs a staging observation
- **Test results:** No automated test
- **Remaining blockers:** Behaviour of the live proxy chain not measured

### SEC-09 · P2 · Authentication

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** Login limit is keyed only by email; no multi-factor authentication or OAuth; sign-up reveals whether an address exists.
- **Location:** apps/api/src/routes/auth.ts:47
- **Root cause:** Design.
- **Business impact:** Password spraying across accounts; deliberate lockout of one account.
- **Remediation:** Add an IP+email limit once SEC-08 is fixed; add MFA.
- **Verification:** Code review
- **Test results:** No automated test
- **Remaining blockers:** None recorded

### SEC-10 · P2 · API keys

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** A development (sk_test_) key can register actions, manifests and knowledge that production also uses.
- **Location:** apps/api/src/routes/content.ts:51
- **Root cause:** Content is scoped to the application, not the environment.
- **Business impact:** A leaked test key can change production behaviour.
- **Remediation:** Require a live key for content writes, or version content per environment.
- **Verification:** Code review
- **Test results:** No automated test
- **Remaining blockers:** Product decision

### SEC-11 · P1 · Dependencies

- **Initial status:** INSECURE  ·  **Remediation:** FIXED (20 of 21)
- **Evidence:** pnpm audit: 21 advisories (1 critical, 12 high), incl. node-tar through unpdf > canvas.
- **Location:** pnpm-lock.yaml
- **Root cause:** Outdated packages.
- **Business impact:** Known vulnerabilities in the API image.
- **Remediation:** unpdf 2.x, @fastify/swagger-ui 6, postcss override.
- **Verification:** pnpm audit --prod; pdf.test.ts
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** zod: patched only in 4.x (major migration)

### SEC-12 · P1 · Staging

- **Initial status:** INSECURE  ·  **Remediation:** OPEN
- **Evidence:** Public staging shows verification and password-reset links to the requester.
- **Location:** apps/api/src/config.ts (showEmailLinks)
- **Root cause:** Staging has no email provider.
- **Business impact:** Anyone who finds staging can verify any address or reset any staging account. Staging currently runs the pre-fix code, so SEC-01 is reachable there by a self-registered user.
- **Remediation:** Deploy these fixes to staging or stop the staging API; add access protection or an email provider.
- **Verification:** Observed during the staging flow test
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Needs your decision

### BIL-01 · P0 · Billing webhooks

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** An event that failed while being applied stayed recorded; Stripe's retry was ignored as a duplicate.
- **Location:** apps/api/src/routes/billing.ts:140
- **Root cause:** Event stored before, and outside, its processing.
- **Business impact:** Permanent loss of subscription changes.
- **Remediation:** One transaction for record and apply.
- **Verification:** tests/integration/security.test.ts BIL-01
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Not run against Stripe

### BIL-02 · P1 · Billing webhooks

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** An older 'updated' event restored a deleted subscription; invoice events could revive cancelled plans.
- **Location:** apps/api/src/routes/billing.ts:156
- **Root cause:** No ordering check.
- **Business impact:** Wrong entitlements.
- **Remediation:** Skip older subscription snapshots; invoice events only move a live subscription. Period end also read from subscription items.
- **Verification:** tests/integration/security.test.ts BIL-02; platform.test.ts (setup made realistic: the failed-invoice event now has a subscription)
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Events sharing one timestamp are applied in arrival order

### BIL-03 · P1 · Deletion

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** Workspaces with past_due or trialing Stripe subscriptions could be deleted; deleting an account orphaned its workspace.
- **Location:** apps/api/src/services/usage.ts:6
- **Root cause:** Only status 'active' was checked.
- **Business impact:** Customers billed for deleted workspaces; data left behind.
- **Remediation:** Block while Stripe can still bill; delete sole-member workspaces with the account.
- **Verification:** tests/integration/security.test.ts BIL-03. Removal of the orphaned workspace has no dedicated assertion.
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Not deployed

### BIL-04 · P2 · Limits under concurrency

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** Usage and count limits are check-then-write.
- **Location:** apps/api/src/services/usage.ts:50; apps/api/src/routes/applications.ts:65
- **Root cause:** No lock or atomic counter.
- **Business impact:** Parallel requests can exceed a plan limit or spending cap slightly.
- **Remediation:** Atomic counters or per-organization advisory locks.
- **Verification:** Code review
- **Test results:** No automated test
- **Remaining blockers:** None recorded

### BIL-05 · P2 · Commercial reporting

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** AI cost reads 0 without MODEL_PRICING_JSON; no margin or per-customer cost report; embedding and voice usage not metered; no budget alerts.
- **Location:** packages/model-gateway/src/gateway.ts:35
- **Root cause:** Not built.
- **Business impact:** Margin can't be calculated.
- **Remediation:** Configure pricing; add cost reporting and alerts.
- **Verification:** Code review
- **Test results:** No automated test
- **Remaining blockers:** None recorded

### AI-01 · P1 · Model provider

- **Initial status:** BLOCKED  ·  **Remediation:** OPEN
- **Evidence:** Production has no provider key: every answer comes from the offline extractive engine, and the gateway silently falls back to it when a chosen provider is not configured.
- **Location:** packages/model-gateway/src/gateway.ts:54
- **Root cause:** No credentials.
- **Business impact:** The live product is not backed by a language model.
- **Remediation:** Add a provider key, run pnpm eval with EVAL_PROVIDER, show the active engine in the console.
- **Verification:** /health lists providers: only local
- **Test results:** No automated test
- **Remaining blockers:** Provider account and key

### AI-02 · P1 · Grounded answers

- **Initial status:** BROKEN  ·  **Remediation:** OPEN
- **Evidence:** Evaluation: 4 of 6 unsupported questions refused (66.7%, threshold 80%); it quoted unrelated sentences as grounded answers. 1 of 2 page-context cases passed.
- **Location:** packages/model-gateway/src/providers/local.ts:90
- **Root cause:** Keyword overlap treated as relevance.
- **Business impact:** Confident wrong answers on the engine now live.
- **Remediation:** Evaluate a real model. Don't tune the matcher to the evaluation questions.
- **Verification:** tests/evals/run-evals.ts; docs/audit/eval-local.json
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** AI-01

### AI-03 · P3 · Streaming

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** Only the OpenAI adapter streams tokens; Anthropic and Gemini return one block. No adapter has been run against a real provider.
- **Location:** packages/model-gateway/src/providers/remote.ts:102
- **Root cause:** Not implemented.
- **Business impact:** Slower perceived replies.
- **Remediation:** Implement provider streaming and verify with keys.
- **Verification:** Code review
- **Test results:** No automated test
- **Remaining blockers:** Keys

### EVAL-01 · P2 · AI evaluation

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** pnpm eval pointed to a missing file.
- **Location:** package.json
- **Root cause:** Never written.
- **Business impact:** No quality measurement.
- **Remediation:** Added 33-case evaluation with thresholds fixed in advance.
- **Verification:** pnpm eval runs and fails on AI-02
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** None recorded

### KNW-01 · P2 · Knowledge ingestion

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** Storage limit is not applied to crawled sites; no rollback to an earlier document version; interrupted sync leaves status 'syncing' until retried. URL crawl and scheduled sync have no end-to-end test.
- **Location:** apps/api/src/services/knowledge.ts:80; apps/api/src/routes/content.ts:62
- **Root cause:** Not built.
- **Business impact:** Plan limit bypass by crawling.
- **Remediation:** Enforce the limit inside sync; add crawl tests with a local fixture site.
- **Verification:** Code review
- **Test results:** No automated test
- **Remaining blockers:** None recorded

### ONB-01 · P2 · Completion verification

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** Browser-reported events can complete event-based steps for the reporting user.
- **Location:** apps/api/src/routes/runtime.ts:696
- **Root cause:** One criterion type for client and server events.
- **Business impact:** A user can mark their own steps complete without doing them.
- **Remediation:** Let a step require a server-reported event.
- **Verification:** Code review
- **Test results:** No automated test
- **Remaining blockers:** None recorded

### ONB-02 · P2 · Sample integration

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** In a browser, creating a project through the assistant did not complete 'Create your first project', although the step says to ask the assistant.
- **Location:** apps/demo-app/src/server.ts
- **Root cause:** The sample reported the event only from its form.
- **Business impact:** The reference integration showed the wrong pattern.
- **Remediation:** The sample now reports the event from its server after the action.
- **Verification:** Browser re-run: step ticked
- **Test results:** No automated test
- **Remaining blockers:** No automated browser test

### WF-01 · P2 · Workflow validation

- **Initial status:** MISSING  ·  **Remediation:** FIXED
- **Evidence:** Plans with duplicate ids, unknown prerequisites or cycles were accepted.
- **Location:** packages/shared/src/schemas.ts:127
- **Root cause:** No cross-step validation.
- **Business impact:** Permanently locked steps.
- **Remediation:** Validated on save; invalid stored plans are skipped at runtime.
- **Verification:** tests/integration/security.test.ts WF-01. The runtime skip has no dedicated test.
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Skipped plans are not yet surfaced to the developer

### SDK-01 · P1 · SDK distribution

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** Packages exported raw TypeScript; the first build also failed in plain Node (imports without extensions).
- **Location:** scripts/build-sdks.mjs
- **Root cause:** No build step.
- **Business impact:** Outside developers could not install the SDKs.
- **Remediation:** ESM and type declarations via publishConfig; verification installs tarballs into an empty project.
- **Verification:** pnpm sdk:verify
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Not published to a registry (needs authorization)

### SDK-02 · P2 · React Native SDK

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** Excluded from type checking; never run on a device or simulator.
- **Location:** tsconfig.json; packages/react-native-sdk
- **Root cause:** No native test environment.
- **Business impact:** Unknown whether it works.
- **Remediation:** Test in Expo; until then labelled preview.
- **Verification:** None
- **Test results:** No automated test
- **Remaining blockers:** Native environment

### UX-01 · P2 · Widget

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** In a browser: chat history disappears on a full page load; the confirm buttons start below the visible area.
- **Location:** packages/widget/src/index.ts:233
- **Root cause:** Conversation id not restored; no scroll to the new card.
- **Business impact:** Users lose context.
- **Remediation:** Restore the conversation through the existing endpoint; scroll new cards into view.
- **Verification:** Browser run
- **Test results:** No automated test
- **Remaining blockers:** None recorded

### OPS-01 · P2 · Health checks

- **Initial status:** PARTIAL  ·  **Remediation:** FIXED
- **Evidence:** /health returned ok without touching the database.
- **Location:** apps/api/src/app.ts:89
- **Root cause:** No readiness endpoint.
- **Business impact:** Broken instances look healthy.
- **Remediation:** Added /ready.
- **Verification:** tests/integration/security.test.ts OPS-01 (success path only)
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Railway healthcheck still points to /health; add /ready to the OpenAPI list

### OPS-02 · P2 · Background jobs

- **Initial status:** BROKEN  ·  **Remediation:** FIXED (not tested)
- **Evidence:** Jobs left running by a stopped process were never picked up.
- **Location:** apps/api/src/services/jobs.ts:53
- **Root cause:** No lease timeout.
- **Business impact:** Silently lost syncs and webhooks.
- **Remediation:** Requeue after 15 minutes.
- **Verification:** Code review only
- **Test results:** No automated test
- **Remaining blockers:** Needs a test against real Postgres

### OPS-03 · P1 · Monitoring and recovery

- **Initial status:** MISSING  ·  **Remediation:** OPEN
- **Evidence:** No error monitoring, alerting, tracing or tested backups; the new Railway database has no backup schedule.
- **Location:** apps/api/src/app.ts
- **Root cause:** Not set up.
- **Business impact:** Outages and data loss go unnoticed or unrecoverable.
- **Remediation:** Enable backups and test a restore; add error monitoring and uptime alerts.
- **Verification:** Configuration review
- **Test results:** No automated test
- **Remaining blockers:** Accounts and cost approval

### PRIV-01 · P2 · Retention

- **Initial status:** PARTIAL  ·  **Remediation:** FIXED (not tested)
- **Evidence:** Retention deleted messages but kept question text in analytics and action inputs and outputs.
- **Location:** apps/api/src/worker.ts:33
- **Root cause:** Derived copies overlooked.
- **Business impact:** Data kept beyond the stated period.
- **Remediation:** Those copies are now cleared on the same schedule.
- **Verification:** Code review only
- **Test results:** No automated test
- **Remaining blockers:** Audit-log metadata, end-user records and stored upload files are still not covered; no end-user deletion API; deleted sources leave their upload in storage

### PRIV-02 · P1 · Deletion of customer data

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** After deleting an application or a workspace, conversations, messages, agent sessions, customer tenants and analytics events remained in the database (test failed before the fix).
- **Location:** apps/api/src/services/purge.ts
- **Root cause:** No foreign key from these tables to the application or organization, so cascades never reached them.
- **Business impact:** End users' conversation data kept after the developer deleted it.
- **Remediation:** Delete the unlinked tables explicitly in one transaction for application, workspace and sole-member account deletion. No schema change.
- **Verification:** tests/integration/deletion.test.ts (2 tests)
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** Rows already orphaned in a deployed database are not cleaned up. Usage, billing and audit records are kept by design.

### MKT-01 · P1 · Product claims

- **Initial status:** MOCK  ·  **Remediation:** FIXED on branch
- **Evidence:** SSO, custom AI providers, data residency, 'remove branding' and advanced analytics were advertised without implementation; security page claimed tests on every change (there was no CI).
- **Location:** apps/marketing/app; packages/billing/src/index.ts
- **Root cause:** Marketing ahead of the build.
- **Business impact:** Misrepresentation to buyers.
- **Remediation:** Claims removed or qualified; React Native labelled preview.
- **Verification:** Text review; marketing build
- **Test results:** No automated test
- **Remaining blockers:** Live site still shows the old claims; internal plan feature flags still list them

### ADM-01 · P2 · Operator dashboard

- **Initial status:** MISSING  ·  **Remediation:** OPEN
- **Evidence:** Admin APIs exist; apps/admin-portal has no pages.
- **Location:** apps/admin-portal/app
- **Root cause:** Not built.
- **Business impact:** Operations need direct API calls.
- **Remediation:** Build the pages.
- **Verification:** Directory listing; build shows only /404
- **Test results:** No automated test
- **Remaining blockers:** None recorded

### DOC-01 · P1 · Developer documentation

- **Initial status:** MISSING  ·  **Remediation:** OPEN
- **Evidence:** apps/documentation is empty; 54 of 115 literal API routes are absent from the hand-written OpenAPI list, and request schemas are partial.
- **Location:** apps/documentation; apps/api/src/openapi.ts
- **Root cause:** Not built.
- **Business impact:** Developers can't integrate unaided.
- **Remediation:** Generate OpenAPI from route schemas; write integration docs.
- **Verification:** Route inventory script
- **Test results:** No automated test
- **Remaining blockers:** None recorded

### CI-01 · P2 · Continuous integration

- **Initial status:** MISSING  ·  **Remediation:** FIXED (never run)
- **Evidence:** .github/workflows was empty.
- **Location:** .github/workflows/ci.yml
- **Root cause:** Not built.
- **Business impact:** Regressions ship unnoticed.
- **Remediation:** Added type check, tests, SDK verification, builds, audit and a non-blocking evaluation.
- **Verification:** Not pushed, so it has not executed
- **Test results:** No automated test
- **Remaining blockers:** Push the branch

### QA-01 · P3 · Lint, browser tests, load tests

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** 46 lint errors (45 before); no Playwright tests; no load, accessibility or performance testing.
- **Location:** biome.json; package.json (test:e2e has no tests)
- **Root cause:** Not done.
- **Business impact:** Unknown behaviour under load and for assistive technology.
- **Remediation:** Fix lint; add browser tests; load test staging.
- **Verification:** pnpm lint
- **Test results:** See TEST_RESULTS.md
- **Remaining blockers:** None recorded

### DEP-01 · P3 · File storage

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** Uploads are on a single Railway volume (S3 adapter exists, unused and untested).
- **Location:** apps/api/src/services/storage.ts:12
- **Root cause:** No object storage configured.
- **Business impact:** No redundancy; single replica only.
- **Remediation:** Configure S3/R2 and test.
- **Verification:** Configuration review
- **Test results:** No automated test
- **Remaining blockers:** Account

### DEP-02 · P3 · Container and deploys

- **Initial status:** PARTIAL  ·  **Remediation:** OPEN
- **Evidence:** API container runs as root; the live API did not redeploy after the last push to main.
- **Location:** apps/api/Dockerfile:9
- **Root cause:** No USER; auto-deploy not confirmed.
- **Business impact:** Larger blast radius; stale production.
- **Remediation:** Run as a non-root user after checking volume permissions; check Railway auto-deploy.
- **Verification:** Deployment history
- **Test results:** No automated test
- **Remaining blockers:** Docker not available locally

### EXT-01 · P1 · Email

- **Initial status:** BLOCKED  ·  **Remediation:** OPEN
- **Evidence:** No RESEND_API_KEY: production users can't verify or reset passwords, so they can't create a workspace.
- **Location:** apps/api/src/services/email.ts:18
- **Root cause:** No email provider.
- **Business impact:** Self-service sign-up does not work on the live site.
- **Remediation:** Add Resend with a verified domain.
- **Verification:** Variable list
- **Test results:** No automated test
- **Remaining blockers:** Account, DNS, key

### EXT-02 · P1 · Stripe

- **Initial status:** BLOCKED  ·  **Remediation:** OPEN
- **Evidence:** Placeholder keys; webhook not registered; meter not created; checkout never run.
- **Location:** docs/BILLING.md
- **Root cause:** Keys not supplied.
- **Business impact:** Nobody can pay.
- **Remediation:** Add sandbox keys, run pnpm stripe:setup, register the webhook, test the lifecycle.
- **Verification:** 503 provider_unavailable on staging
- **Test results:** No automated test
- **Remaining blockers:** Keys

### DX-01 · P3 · Local seed

- **Initial status:** BROKEN  ·  **Remediation:** FIXED
- **Evidence:** A mistyped pattern meant the seed never reused its saved password.
- **Location:** scripts/seed-demo.ts:29
- **Root cause:** \\S written as S.
- **Business impact:** Re-seeding failed.
- **Remediation:** Pattern fixed; throwaway-database options added.
- **Verification:** Seed ran twice on a scratch database (fresh each time, so reuse itself was not exercised)
- **Test results:** No automated test
- **Remaining blockers:** None recorded

## Per-module audit documents

Added for the consolidated brief (section 62). Modules with no code are documented as MISSING with the reason they were not built unverified on this machine.

- [REQUIREMENTS_TRACEABILITY_MATRIX.md](REQUIREMENTS_TRACEABILITY_MATRIX.md) — every brief section mapped to evidence
- [ACTION_ENGINE_AUDIT.md](ACTION_ENGINE_AUDIT.md) — PARTIAL, strong core
- [WORKFLOW_ENGINE_AUDIT.md](WORKFLOW_ENGINE_AUDIT.md) — PARTIAL
- [APPLICATION_DISCOVERY_AUDIT.md](APPLICATION_DISCOVERY_AUDIT.md) — PARTIAL
- [IMPLEMENTATION_ENGINE_AUDIT.md](IMPLEMENTATION_ENGINE_AUDIT.md) — MISSING as a distinct engine
- [TRAINING_ENGINE_AUDIT.md](TRAINING_ENGINE_AUDIT.md) — PARTIAL
- [VOICE_AI_AUDIT.md](VOICE_AI_AUDIT.md) — PARTIAL (browser only)
- [INTEGRATIONS_AUDIT.md](INTEGRATIONS_AUDIT.md) — PARTIAL/MISSING
- [VIDEO_DOCUMENTATION_AUDIT.md](VIDEO_DOCUMENTATION_AUDIT.md) — MISSING
- [BROWSER_EXTENSION_AUDIT.md](BROWSER_EXTENSION_AUDIT.md) — MISSING
- [VIDEO_PROCESSING_AUDIT.md](VIDEO_PROCESSING_AUDIT.md) — MISSING
- [PRIVACY_REDACTION_AUDIT.md](PRIVACY_REDACTION_AUDIT.md) — MISSING
- Agent/API/onboarding under existing names: [AI_AGENT_AUDIT.md](AI_AGENT_AUDIT.md), [API_AND_SDK_AUDIT.md](API_AND_SDK_AUDIT.md), [ONBOARDING_ENGINE_AUDIT.md](ONBOARDING_ENGINE_AUDIT.md)

## Test results

See [TEST_RESULTS.md](TEST_RESULTS.md).

## Feature completeness

See [FEATURE_COMPLETENESS_MATRIX.md](FEATURE_COMPLETENESS_MATRIX.md).

## External dependencies

| Needed | How to resolve |
|---|---|
| Email provider | Create a Resend account, verify a sending domain (DNS records), then set RESEND_API_KEY and EMAIL_FROM in the Railway api service. |
| AI provider key | Set ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY in Railway; run EVAL_PROVIDER=<id> EVAL_MODEL=<model> pnpm eval first. Consider EMBEDDING_PROVIDER for semantic search (re-sync knowledge afterwards). |
| Model pricing | Set MODEL_PRICING_JSON with current provider prices so cost is recorded. |
| Stripe sandbox | Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Railway, run pnpm stripe:setup, register /v1/billing/stripe/webhook, then test checkout, upgrade, cancel and a failed payment. |
| Backups and monitoring | Enable backups on the Railway Postgres service and rehearse a restore; choose error monitoring and uptime alerting (may add cost). |
| Legal review | Have the privacy policy and terms reviewed before taking customers. |
| Deployment approval | Approve pushing the branch (runs CI), then merging to main. Merging redeploys the Vercel sites and any Railway service that auto-deploys from main. |

Enter secrets only in the provider's own settings screens. Never paste them into chats, logs or the repository.

## Remaining work

**Critical launch blockers:** deploy the security, deletion and billing fixes (SEC-01 to SEC-07, PRIV-02, BIL-01 to BIL-03); secure or stop public staging (SEC-12); email (EXT-01); a real model that passes the evaluation (AI-01, AI-02); Stripe verification (EXT-02); backups and monitoring (OPS-03).

**Required commercial features:** developer documentation and accurate OpenAPI (DOC-01); operator dashboard (ADM-01); cost reporting (BIL-05); proxy-aware rate limiting (SEC-08); end-user data deletion (PRIV-01).

**Recommended improvements:** BIL-04, SEC-09, SEC-10, ONB-01, KNW-01, UX-01, OPS-02 test, QA-01, DEP-01, DEP-02, zod 4.

**Later:** React Native verification, provider streaming, MFA and SSO.

## Limits of this audit

- Register entries were not individually rewritten after the second round of work; the status update at the top and the feature matrix are current, the entries are not. The modules named in the consolidated brief (video documentation studio, Chrome extension, privacy redaction, voice agent, learning center, visual workflow builder, OAuth/SSO, version history) are not built.
- Not run: load, performance, accessibility, mobile-layout, SEO or voice tests; Docker image build; migrations against a separate Postgres instance (production and staging did apply them at startup); backup restore.
- Reviewed only lightly or not at all: developer console UI behaviour, React Native source, manifest discovery quality, visual builders, circular package dependencies, database query plans.
- The brief asks for safe migrations where schema drifts; no schema change was needed, so none was made. Drift between schema.ts and the migration files was not separately checked.
- Several fixes have no dedicated automated test; each is marked in the register.
