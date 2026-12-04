# Feature completeness matrix

Scoring: VERIFIED 100%, PARTIAL 50%, everything else 0. VERIFIED means a named test, script or browser run supports it; it describes the audit branch, not what is deployed. "Initial" is commit e455cb4 re-assessed with what this audit found. No requirement is excluded as not applicable. Voice, data retention and performance requirements are not scored separately; see the findings.

## Security and tenant isolation (20%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Cross-tenant isolation (dashboard, secret key, end-user token, retrieval) | PARTIAL | VERIFIED | isolation.test.ts: 82 checks |
| Passwords, sessions, cookies, recovery | VERIFIED | VERIFIED | auth.test.ts, account.test.ts |
| Email verification integrity | INSECURE | VERIFIED | SEC-02 |
| Role-based authorization | INSECURE | VERIFIED | SEC-04, account.test.ts |
| Platform admin protection and audited support access | INSECURE | VERIFIED | SEC-03, platform.test.ts |
| Outbound request (SSRF) protection | INSECURE | VERIFIED | SEC-01 |
| Action authorization and confirmation | INSECURE | VERIFIED | SEC-06 |
| Rate limiting | PARTIAL | PARTIAL | SEC-08, SEC-09 |
| Dependencies free of known critical/high issues | INSECURE | PARTIAL | SEC-11: one high remains |
| Deleting data removes customer content | BROKEN | VERIFIED | PRIV-02: deletion.test.ts |
| Multi-factor authentication / OAuth | MISSING | PARTIAL | SEC-09: TOTP two-factor with recovery codes tested (mfa.test.ts, totp.test.ts); OAuth/SSO not built; UI not viewed in a browser |

## AI agent and knowledge engine (20%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Ingest text, Markdown, HTML, FAQ, OpenAPI | PARTIAL | PARTIAL | Markdown and FAQ exercised end to end; parsers unit tested |
| PDF ingestion | PARTIAL | PARTIAL | Parser tested with a real PDF; upload-to-retrieval not tested |
| Website crawl and scheduled/webhook sync | PARTIAL | PARTIAL | KNW-01 |
| Hybrid retrieval with citations | VERIFIED | VERIFIED | platform.test.ts, evaluation attribution 8/8 |
| Document prompt-injection handling | VERIFIED | VERIFIED | knowledge.test.ts, evaluation |
| Refuses unsupported questions | PARTIAL | BROKEN | AI-02: below threshold once measured |
| Page-aware answers | PARTIAL | PARTIAL | Evaluation context 1/2 |
| Real model provider | BLOCKED | BLOCKED | AI-01 |
| Provider authorization and fallback | PARTIAL | PARTIAL | Unit tested with the offline provider; AI-01 silent fallback |
| Application manifest with approval | PARTIAL | VERIFIED | Approval flow plus coverage report (coverage.test.ts); report card UI not viewed |
| Knowledge-gap detection | VERIFIED | VERIFIED | platform.test.ts analytics |

## SDK and API integration (15%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Server-to-server identity handoff | VERIFIED | VERIFIED | platform.test.ts, browser demo |
| JavaScript SDK installable elsewhere | BROKEN | VERIFIED | sdk:verify |
| React SDK installable, server-render safe | BROKEN | VERIFIED | sdk:verify (hooks not exercised in a browser) |
| Embeddable widget in a host app | PARTIAL | PARTIAL | Browser demo; UX-01 |
| React Native SDK | PARTIAL | PARTIAL | SDK-02 |
| Versioned REST API with consistent errors | PARTIAL | PARTIAL | No contract tests |
| Accurate OpenAPI document | PARTIAL | VERIFIED | DOC-01: response schemas added; openapi.test.ts |
| Signed outbound webhooks | PARTIAL | PARTIAL | Signing unit tested; delivery not tested end to end |

## Onboarding and interactive training (15%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Role-aware plans with prerequisites | VERIFIED | VERIFIED | engines.test.ts, platform.test.ts |
| Progress persists across sessions | VERIFIED | VERIFIED | platform.test.ts, browser demo |
| Completion from real actions and events | PARTIAL | VERIFIED | ONB-02: browser demo and platform.test.ts |
| Trusted-only completion option | MISSING | PARTIAL | ONB-01: server-only toggles built; UI not viewed in a browser |
| Workflow validation | MISSING | VERIFIED | WF-01 |
| Walkthrough overlay on real controls | PARTIAL | PARTIAL | First step seen in a browser; full lesson not run |
| Learn-by-doing and assessments | PARTIAL | PARTIAL | Engine tests; not run in a browser |
| Authorized actions end to end | VERIFIED | VERIFIED | platform.test.ts, browser demo |
| Human escalation | PARTIAL | PARTIAL | Directive and webhook; no ticket integration |

## Commercial SaaS and billing (10%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Plans and server-side entitlements | INSECURE | VERIFIED | SEC-05, platform.test.ts |
| Idempotent usage metering | VERIFIED | VERIFIED | UsageService unique key; platform.test.ts |
| Webhook processing integrity | BROKEN | VERIFIED | BIL-01, BIL-02 with signed test events |
| Checkout, portal, lifecycle against Stripe | BLOCKED | BLOCKED | EXT-02 |
| Spending caps | PARTIAL | PARTIAL | Code only; BIL-04 |
| Cost and margin reporting | MISSING | PARTIAL | BIL-05: operator view of usage and cost (operator.test.ts); needs real model pricing and real traffic |

## Developer and admin experience (5%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Self-service sign-up to published agent (production) | BLOCKED | BLOCKED | EXT-01 |
| Same flow on staging through the API | PARTIAL | PARTIAL | Sign-up, workspace, app verified on staging; publish needs a paid plan |
| Developer console pages | PARTIAL | PARTIAL | Build passes; not exercised in a browser in this audit |
| Operator dashboard | MISSING | PARTIAL | ADM-01: API and page built, tested (operator.test.ts); page not viewed in a browser |
| Honest public website | MOCK | PARTIAL | MKT-01: fixed on branch, not deployed; legal pages unreviewed |

## Infrastructure and deployment (5%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Hosted deployment with database | PARTIAL | PARTIAL | Live on Vercel and Railway; running pre-audit code |
| Readiness checks | MISSING | PARTIAL | OPS-01: not yet the platform healthcheck |
| Durable background jobs | PARTIAL | PARTIAL | OPS-02 untested |
| Monitoring and alerting | MISSING | MISSING | OPS-03 |
| Backups and tested restore | MISSING | MISSING | OPS-03 |
| Transactional email | BLOCKED | BLOCKED | EXT-01 |

## Testing and reliability (5%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Unit and integration tests | VERIFIED | VERIFIED | 204 passing in 16 files on GitHub Actions |
| Security regression tests | MISSING | VERIFIED | security.test.ts, isolation.test.ts |
| AI evaluation | BROKEN | VERIFIED | EVAL-01 (the harness runs; its result is AI-02) |
| Automated browser end-to-end tests | MISSING | MISSING | QA-01 |
| CI | MISSING | VERIFIED | CI-01: runs on GitHub; verify job passes; the evaluation job fails on AI-02 |
| Load and accessibility testing | MISSING | MISSING | QA-01 |

## Documentation and developer experience (5%)

| Requirement | Initial | Final | Evidence |
|---|---|---|---|
| Developer documentation site | MISSING | PARTIAL | DOC-01: marketing docs pages build in CI; not viewed in a browser |
| Environment variable inventory | PARTIAL | VERIFIED | ENVIRONMENT_VARIABLES.md, .env.example |
| API reference | PARTIAL | VERIFIED | DOC-01: openapi.test.ts |
| Local setup with demo | PARTIAL | VERIFIED | Demo seeded and run during this audit |

## Not assessed or absent

- Voice: browser speech recognition and read-aloud exist in the widget (packages/widget/src/index.ts:512). Not tested; voice minutes are not metered.
- Performance: no load test was run. The only latency figures are from the offline evaluation (p50 21 ms, p95 30 ms, in-memory database), which say nothing about production.
