# Production readiness report

Updated 2026-12-03 after the second round of work and the first GitHub CI run.

## Scorecard (computed from the feature matrix)

| Category | Weight | Requirements | Initial | Final |
|---|---|---|---|---|
| Security and tenant isolation | 20% | 11 | 18% | 86% |
| AI agent and knowledge engine | 20% | 11 | 59% | 59% |
| SDK and API integration | 15% | 8 | 44% | 75% |
| Onboarding and interactive training | 15% | 9 | 56% | 78% |
| Commercial SaaS and billing | 10% | 6 | 25% | 67% |
| Developer and admin experience | 5% | 5 | 20% | 40% |
| Infrastructure and deployment | 5% | 6 | 17% | 25% |
| Testing and reliability | 5% | 6 | 17% | 67% |
| Documentation and developer experience | 5% | 4 | 38% | 88% |

**Weighted score: 37 → 70 out of 100** (previously 63).

The score describes the audit branch and pull request 1. What is deployed today is closer to the initial score. A score never overrides a blocked gate. The scoring rule is unchanged: VERIFIED 100%, PARTIAL 50%, anything else 0. Items now marked VERIFIED are supported by the passing GitHub run (204 tests); items with no browser or provider evidence stay PARTIAL.

## Mandatory launch gates

Any unverified gate is BLOCKED.

| Gate | Status | Why |
|---|---|---|
| 1 Security | BLOCKED | Fixes pass in CI on the branch only; deployed environments run old code. SEC-08 and one high dependency advisory (zod) are open; no independent penetration test. |
| 2 Platform foundation | BLOCKED | Works in tests and staging; the live site cannot verify new accounts (EXT-01). |
| 3 AI functionality | BLOCKED | No real provider (AI-01); unsupported-question threshold fails in CI (4/6 against 80%). |
| 4 Developer integration | BLOCKED | Independent SDK install passes in CI; documentation pages now exist; packages unpublished; React Native not verified. |
| 5 Core product experience | BLOCKED | Question, action, onboarding and highlight seen in a browser earlier; the browser tests have never passed and the new screens have never been viewed. |
| 6 Commercial operations | BLOCKED | Stripe never exercised (EXT-02). |
| 7 Operational readiness | BLOCKED | CI now runs and passes the verify job, but the AI evaluation job fails; no monitoring or tested backups (OPS-03). |
| 8 Release | BLOCKED | Nothing merged or deployed; database migration 0002 has not been applied to the hosted database. |

## Recommendation: STAGING READY

Fit for isolated staging verification. Not beta ready: customers cannot verify an account or pay on the live site, no language model is connected, and the offline engine fails the unsupported-question threshold.

## Modules named in the consolidated brief that are not built

Not built, so scored as missing and not partially complete: video documentation studio, Chrome extension, privacy redaction for recordings, voice agent beyond the browser speech features in the widget, React Native SDK verification, learning center, visual workflow builder, OAuth/SSO sign-in, version history. Building them unverified on this machine was declined.

## Order of next steps

1. Fix the Vercel `ablavo-preview` project setting or disconnect it from the repository.
2. Free disk space and memory on the development PC (about 5 GB free on C:).
3. Connect an AI provider key and rerun the evaluation; do not loosen thresholds.
4. Review pull request 1; merge only with approval. Apply migration 0002 deliberately to the hosted database before or with the API deploy, after a backup.
5. After deploying, check the users table for any platform_role you didn't grant, and review webhook endpoints and URL knowledge sources.
6. Email, then Stripe sandbox verification, then backups, monitoring and the Railway healthcheck switched to `/ready`.
7. Diagnose and pass the Playwright tests, add them to CI, and view the new screens.
