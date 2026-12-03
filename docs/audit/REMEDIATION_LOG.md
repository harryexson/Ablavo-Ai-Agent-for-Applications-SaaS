# Remediation log

Branch `audit/standalone-ai-saas-remediation`, from e455cb4, in order of work. Details and verification per ID are in MASTER_AUDIT_REPORT.md.

| # | Change | Main files | Tests added | Result |
|---|---|---|---|---|
| 1 | Baseline run | | | 59 tests pass, 45 lint errors, 21 advisories |
| 2 | Reproduced suspected defects | tests/integration/security.test.ts | 29 | 24 failed as predicted |
| 3 | SEC-01 SSRF | knowledge-engine/fetch.ts, services/context.ts, services/webhooks.ts | rebinding case | Pass |
| 4 | SEC-02, SEC-03, SEC-04, BIL-03 | routes/auth.ts, account.ts, organizations.ts, services/usage.ts | in suite | Pass |
| 5 | SEC-05, SEC-06, SEC-07 | routes/runtime.ts, action-engine, javascript-sdk, widget, console actions page | in suite | Pass |
| 6 | BIL-01, BIL-02 | routes/billing.ts | in suite; one existing test made realistic | Pass |
| 7 | WF-01, OPS-01, OPS-02, PRIV-01 | shared/schemas.ts, app.ts, services/jobs.ts, worker.ts | WF-01 and OPS-01 only | Pass; OPS-02 and PRIV-01 untested |
| 8 | SEC-11 upgrades | package.json files, lockfile | pdf.test.ts | 21 advisories down to 1 |
| 9 | Isolation sweep | tests/integration/isolation.test.ts | 82 | Passed first time |
| 10 | EVAL-01 evaluation | tests/evals/run-evals.ts | 33 cases | Exposed AI-02, left open |
| 11 | SDK-01 builds | scripts/build-sdks.mjs and three SDK packages | sdk:verify | Passes after fixing the import-extension failure the check found |
| 12 | MKT-01 claims, CI-01 | apps/marketing, packages/billing, .github/workflows/ci.yml | | Marketing builds; CI not run |
| 13 | Browser run: ONB-02, DX-01 | apps/demo-app, scripts/seed-demo.ts | | Re-run passed |
| 14 | PRIV-02 deletion | services/purge.ts and three routes | deletion.test.ts (2) | Failed before, pass after |
| 15 | Completed .env.example; reports | .env.example, docs/audit | | |
| 16 | Missing features: end-user export and deletion (PRIV-01), operator dashboard (ADM-01), TOTP two-factor (SEC-09), docs pages and OpenAPI schemas (DOC-01), coverage report, trusted-only completion (ONB-01) | services/{mfa,purge}.ts, packages/auth/src/totp.ts, apps/marketing docs pages, knowledge-engine/coverage.ts, migration 0002 | mfa, end-users, operator, openapi, coverage, totp tests | Pass on GitHub CI (204 tests); new screens not viewed in a browser |
| 17 | Browser tests | tests/e2e/demo.spec.ts, playwright.config.ts | 1 spec | Never passed; first run failed, not diagnosed; not in CI |
| 18 | GitHub CI run; dependency fix | package.json overrides, pnpm-lock.yaml | | First run failed on a critical cross-spawn advisory; pinned ^7.1.0; verify job now passes |
| 19 | SEC-12: staging taken offline | Railway staging service settings | | Idle start command; not a code change |

## Behaviour changes to review before merging

- SDK `execute()` no longer accepts `confirmed`.
- Medium-risk actions now always require confirmation.
- Timeouts and 5xx action results are `unknown`, sent to webhooks as `action.failed` with a `status` field.
- Production sessions return 402 when the plan lacks production access, or is canceled or unpaid.
- The platform-admin role is granted at email verification. An existing unverified admin gets it when they verify.
- Account deletion now removes workspaces with no other members. Application and workspace deletion also remove conversations and analytics.
- Retention now clears question text from analytics, and action inputs and outputs.
- Pricing and marketing text changed.
