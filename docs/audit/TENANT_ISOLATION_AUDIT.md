# Tenant isolation audit

Hierarchy: platform → organization → application → environment → customer tenant → end user. Scope comes from the session cookie, secret key or agent session token on the server; ids in URLs are checked against it (`apps/api/src/lib/guards.ts`, `requireOrg`, `requireApp`, `requireAgent`, `requireSecretKey`, `requireAgentSession`).

## Test: tests/integration/isolation.test.ts (82 checks, all pass)

Two organizations, each with an application, knowledge, manifest, onboarding plan, lesson, action, webhook, support grant, conversation, pending action and training session. Both use the same external user id and customer-tenant id.

| Attacker credential | Covered | Result |
|---|---|---|
| Tenant B dashboard cookie | 63 id-addressed dashboard routes against A, a mixed B-app/A-environment path, and A's webhook and grant ids under B's workspace | 403/404, A unchanged |
| Tenant B secret key | A's knowledge, sync, manifests, actions, agent | Refused |
| Tenant B end-user token | A's conversation, feedback, action confirm and cancel, onboarding, training | 404 |
| Retrieval | Direct request for A's phrase, and a forced A source filter inside B's scope | Nothing returned; positive control passes |

The test passed on its first run: no isolation defect was found by it.

## Also covered elsewhere
Platform admins are refused tenant data without an active support grant, can only read with one, and each access is audited (`platform.test.ts`).

## Not covered
- Background job payload tampering (jobs are created only by server code).
- Object storage keys are prefixed by organization and application and are never accepted from a client; no download route exists. Not tested separately.
- Outbound webhooks are selected by organization id; cross-delivery not tested end to end.
- Caches: the only tenant-adjacent caches are compiled JSON-schema validators and Stripe price lookups.
- **No database row-level security.** Isolation depends on application code. A future query that omits the scope would not be stopped by the database, so keep this suite current and consider Postgres RLS.
- Customer tenants within one application are not isolated from each other by the platform beyond per-end-user ownership of conversations, progress and actions. They are shared across the development and production environments.
