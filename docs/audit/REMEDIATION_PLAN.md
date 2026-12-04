# Remediation plan

Stages follow the brief (A security and data integrity → G hardening). Done items are on the audit branch only.

## P0

| ID | Subsystem | State | Action |
|---|---|---|---|
| SEC-01 | Outbound requests (SSRF) | FIXED | net.BlockList; IPv6 limited to public unicast; address checked at connect time; redirects refused; response size capped while downloading. |
| SEC-02 | Email verification | FIXED | All email tokens are deleted when the address changes. |
| SEC-03 | Platform administration | FIXED | Role granted only on verification of a configured address; removed on email change. |
| BIL-01 | Billing webhooks | FIXED | One transaction for record and apply. |

## P1

| ID | Subsystem | State | Action |
|---|---|---|---|
| SEC-04 | Team roles | FIXED | Only owners may change or remove another owner. Seat limit also re-checked on invitation acceptance (code review). |
| SEC-05 | Entitlements | FIXED | Checked on every production session and message; past_due is a grace period. |
| SEC-06 | Action confirmation | FIXED | Flag removed; confirmation is a second request against the stored input, expires after 10 minutes; only low-risk actions may opt out. BREAKING: SDK execute() lost its third argument. |
| SEC-11 | Dependencies | FIXED (20 of 21) | unpdf 2.x, @fastify/swagger-ui 6, postcss override. |
| SEC-12 | Staging | OPEN | Deploy these fixes to staging or stop the staging API; add access protection or an email provider. |
| BIL-02 | Billing webhooks | FIXED | Skip older subscription snapshots; invoice events only move a live subscription. Period end also read from subscription items. |
| BIL-03 | Deletion | FIXED | Block while Stripe can still bill; delete sole-member workspaces with the account. |
| AI-01 | Model provider | OPEN | Add a provider key, run pnpm eval with EVAL_PROVIDER, show the active engine in the console. |
| AI-02 | Grounded answers | OPEN | Evaluate a real model. Don't tune the matcher to the evaluation questions. |
| SDK-01 | SDK distribution | FIXED | ESM and type declarations via publishConfig; verification installs tarballs into an empty project. |
| OPS-03 | Monitoring and recovery | OPEN | Enable backups and test a restore; add error monitoring and uptime alerts. |
| PRIV-02 | Deletion of customer data | FIXED | Delete the unlinked tables explicitly in one transaction for application, workspace and sole-member account deletion. No schema change. |
| MKT-01 | Product claims | FIXED on branch | Claims removed or qualified; React Native labelled preview. |
| DOC-01 | Developer documentation | OPEN | Generate OpenAPI from route schemas; write integration docs. |
| EXT-01 | Email | OPEN | Add Resend with a verified domain. |
| EXT-02 | Stripe | OPEN | Add sandbox keys, run pnpm stripe:setup, register the webhook, test the lifecycle. |

## P2

| ID | Subsystem | State | Action |
|---|---|---|---|
| SEC-07 | Action outcome | FIXED | New unknown state for timeouts, 5xx and unreadable 2xx responses; shown distinctly in the widget. |
| SEC-08 | Rate limiting | OPEN | Set the exact trusted hop count after observing headers through Vercel and Railway on staging. |
| SEC-09 | Authentication | OPEN | Add an IP+email limit once SEC-08 is fixed; add MFA. |
| SEC-10 | API keys | OPEN | Require a live key for content writes, or version content per environment. |
| BIL-04 | Limits under concurrency | OPEN | Atomic counters or per-organization advisory locks. |
| BIL-05 | Commercial reporting | OPEN | Configure pricing; add cost reporting and alerts. |
| EVAL-01 | AI evaluation | FIXED | Added 33-case evaluation with thresholds fixed in advance. |
| KNW-01 | Knowledge ingestion | OPEN | Enforce the limit inside sync; add crawl tests with a local fixture site. |
| ONB-01 | Completion verification | OPEN | Let a step require a server-reported event. |
| ONB-02 | Sample integration | FIXED | The sample now reports the event from its server after the action. |
| WF-01 | Workflow validation | FIXED | Validated on save; invalid stored plans are skipped at runtime. |
| SDK-02 | React Native SDK | OPEN | Test in Expo; until then labelled preview. |
| UX-01 | Widget | OPEN | Restore the conversation through the existing endpoint; scroll new cards into view. |
| OPS-01 | Health checks | FIXED | Added /ready. |
| OPS-02 | Background jobs | FIXED (not tested) | Requeue after 15 minutes. |
| PRIV-01 | Retention | FIXED (not tested) | Those copies are now cleared on the same schedule. |
| ADM-01 | Operator dashboard | OPEN | Build the pages. |
| CI-01 | Continuous integration | FIXED (never run) | Added type check, tests, SDK verification, builds, audit and a non-blocking evaluation. |

## P3

| ID | Subsystem | State | Action |
|---|---|---|---|
| AI-03 | Streaming | OPEN | Implement provider streaming and verify with keys. |
| QA-01 | Lint, browser tests, load tests | OPEN | Fix lint; add browser tests; load test staging. |
| DEP-01 | File storage | OPEN | Configure S3/R2 and test. |
| DEP-02 | Container and deploys | OPEN | Run as a non-root user after checking volume permissions; check Railway auto-deploy. |
| DX-01 | Local seed | FIXED | Pattern fixed; throwaway-database options added. |
