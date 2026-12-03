# Test results

Two sources. **GitHub Actions** (Ubuntu, Node 22) is the authoritative run: workflow `CI`, run 47042011999 on pull request 1, commit 648cd6d. **The local Windows machine** (7.6 GB RAM, C: nearly full) could not run the full suite reliably after the later features were added, so its results are older and partial.

## GitHub Actions, commit 648cd6d

| Job / check | Result |
|---|---|
| `verify`: install with frozen lockfile | Passed |
| `verify`: type check | Passed |
| `verify`: tests | **204 passed in 16 files, 0 failed** (includes isolation, security, deletion, billing, MFA, operator, end-user, OpenAPI tests) |
| `verify`: SDK install into an independent project | Passed |
| `verify`: production builds | Passed |
| `verify`: `pnpm audit --prod --audit-level=critical` | Passed after pinning cross-spawn (the first run failed on a critical advisory in React Native tooling) |
| `ai-evaluation`: `pnpm eval` | **Failed, as expected with the offline stand-in model.** security 8/8, grounded 7/8, attribution 8/8, unsupported-question refusal 4/6 (threshold 80%), context 1/2, tool selection 4/4. Failing cases: `known:create-project`, `unknown:2`, `unknown:6`, `context:team-page`. Thresholds were not loosened. |
| Vercel check `ablavo-preview` | **Failed:** "Project framework is set to services, but no services are declared." This is a setting on that Vercel project, not a code defect. Not changed. |

## Earlier local results (before the later features; kept for history)

| Command or check | Result |
|---|---|
| `pnpm vitest run` at e455cb4 | 59 passed |
| New security tests against the unfixed code | 24 failed, 5 passed (controls) |
| New deletion tests before the fix | 2 failed |
| `pnpm vitest run` with limited forks (audit code) | 175 passed, 0 failed (10 files) |
| `pnpm sdk:verify` | Passed |
| `next build` for marketing, developer-portal, admin-portal | Passed one at a time with `NODE_OPTIONS=--use-system-ca` |
| `pnpm lint` | Failed: 46 errors, 2 warnings (not rerun) |
| Browser run of the sample app | Question, action with confirmation, host data changed, onboarding step ticked, highlight shown |

## Local problems found while verifying

- Database-backed tests use PGlite (WebAssembly Postgres). On this machine they crash ("RuntimeError: unreachable" or heap out of memory) once memory and disk are low. Small non-database tests run fine one file at a time. GitHub Actions ran the database-backed tests successfully, so this is the machine, not the code.
- The Playwright browser tests (`tests/e2e/demo.spec.ts`) were written but **have never passed**: the first run failed because the assistant input did not appear after "Ask Lumi", and the cause was not diagnosed. They are not in CI.

**Changed test:** in `platform.test.ts`, "processes signed Stripe webhooks idempotently" now gives the workspace a subscription before sending `invoice.payment_failed`. Its assertions are unchanged. No test was deleted or skipped.

**Not run:** passing Playwright, load, performance, accessibility, Docker build, real AI providers, real Stripe, real email, React Native build, any viewing of the new screens in a browser.
