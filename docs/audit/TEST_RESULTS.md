# Test results

Machine: Windows 11, Node 22, 7.6 GB RAM. All results are from the audit branch unless stated.

| Command or check | Result |
|---|---|
| `pnpm vitest run` at e455cb4 | 59 passed |
| New security tests against the unfixed code | 24 failed, 5 passed (controls) |
| New deletion tests before the fix | 2 failed |
| `pnpm vitest run --poolOptions.forks.maxForks=2 --poolOptions.forks.minForks=1` (final code) | **175 passed, 0 failed, 0 skipped** (10 files) |
| `pnpm vitest run` with default parallelism | One run crashed natively with about 1.2 GB memory free and skipped the account suite, which passes 8/8 alone |
| `pnpm typecheck` | Passed before the deletion fix; root `tsc --noEmit` passed after it. React Native is excluded |
| `pnpm sdk:verify` | Passed: independent install, types, ESM import, request signing, server render |
| `pnpm eval` | **Failed:** unsupported-question refusal 66.7% against 80%; the other thresholds were met |
| `next build` for marketing, developer-portal, admin-portal | Passed one at a time with `NODE_OPTIONS=--use-system-ca` (run before the deletion fix, which is API only) |
| `pnpm build` (parallel) | **Failed** on this machine: first on a local certificate error, then a native crash |
| `pnpm audit --prod` | 1 high (zod); before: 21 including 1 critical |
| `pnpm lint` | **Failed:** 46 errors, 2 warnings (45 errors before) |
| `pnpm install --frozen-lockfile` | Passed |
| Browser run of the sample app | Question, action with confirmation, host data changed, onboarding step ticked, highlight shown. One defect fixed (ONB-02), two noted (UX-01). One refused-connection console error around a server restart; cause not confirmed |
| Pinned fetch against real hosts | Public HTTPS allowed; size cap and mapped loopback blocked. The public rebinding test name did not resolve here, so connect-time blocking is covered by a unit test |
| Staging account and workspace flow (earlier the same day, pre-audit code) | Passed |

**Changed test:** in `platform.test.ts`, "processes signed Stripe webhooks idempotently" now gives the workspace a subscription before sending `invoice.payment_failed`. Its assertions are unchanged. No test was deleted or skipped.

**Not run:** Playwright (no tests exist), load, performance, accessibility, Docker build, real AI providers, real Stripe, real email, React Native, CI on GitHub.

Reproduce with `pnpm install` and the commands above.
