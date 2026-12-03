# Production readiness report

## Scorecard (computed from the feature matrix)

| Category | Weight | Requirements | Initial | Final |
|---|---|---|---|---|
| Security and tenant isolation | 20% | 11 | 18% | 82% |
| AI agent and knowledge engine | 20% | 11 | 59% | 55% |
| SDK and API integration | 15% | 8 | 44% | 69% |
| Onboarding and interactive training | 15% | 9 | 56% | 72% |
| Commercial SaaS and billing | 10% | 6 | 25% | 58% |
| Developer and admin experience | 5% | 5 | 20% | 30% |
| Infrastructure and deployment | 5% | 6 | 17% | 25% |
| Testing and reliability | 5% | 6 | 17% | 58% |
| Documentation and developer experience | 5% | 4 | 38% | 63% |

**Weighted score: 37 → 63 out of 100.**

The score describes the audit branch. What is deployed today is closer to the initial score, with the initial defects. A score never overrides a blocked gate.

## Mandatory launch gates

Any unverified gate is BLOCKED.

| Gate | Status | Why |
|---|---|---|
| 1 Security | BLOCKED | Fixes and isolation pass on the audit branch only. Deployed environments still run the old code. SEC-08, SEC-12 and one high dependency advisory are open. No independent penetration test. |
| 2 Platform foundation | BLOCKED | Works in tests and staging; the live site cannot verify new accounts (EXT-01). |
| 3 AI functionality | BLOCKED | No real provider (AI-01); unknown-question threshold failed (AI-02). |
| 4 Developer integration | BLOCKED | Independent install and identity handoff pass; developer documentation is missing (DOC-01); packages unpublished. |
| 5 Core product experience | BLOCKED | Question, action, onboarding and highlight seen in a browser; full training lesson, learn-by-doing and sign-out/resume not run there; no automated browser test. |
| 6 Commercial operations | BLOCKED | Stripe never exercised (EXT-02). |
| 7 Operational readiness | BLOCKED | No monitoring or tested backups (OPS-03); CI never run. |

## Recommendation: STAGING READY

The audit branch is fit for isolated staging verification. It is not beta ready: customers cannot verify an account or pay on the live site, no language model is connected, and the offline engine fails the unknown-question threshold.

## Order of next steps

1. Decide what to do with public staging (SEC-12).
2. Push the branch so CI runs, review it, then merge and deploy.
3. After deploying, check the users table for any platform_role you didn't grant, and review webhook endpoints and URL knowledge sources.
4. Email, then AI provider plus evaluation, then Stripe.
5. Backups, monitoring, and the Railway healthcheck switched to /ready.
