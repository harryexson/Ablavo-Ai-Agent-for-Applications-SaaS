# Database audit

34 tables (`packages/database/src/schema.ts`), two migrations (`packages/database/drizzle`). Migrations run at API start. They applied to embedded Postgres in tests and to the new Railway Postgres databases in staging and production at startup. No migration was added by this audit and no destructive statement was run.

## Coverage of the required structures
Present: organizations, memberships, applications, environments (with credentials), agents (published configuration is one snapshot plus a version number), customer tenants, end users, conversations, messages, knowledge sources, documents, chunks with embeddings, manifests (versioned), onboarding plans and progress, training lessons and sessions, actions and executions, usage records, subscriptions, billing events, audit logs.
Absent: a history of agent configuration versions (no rollback), previous knowledge document versions (no rollback), a separate entitlements table (derived from the plan in code).

## Integrity
- **22 tables have `org_id` with no foreign key**, and `app_id`, `end_user_id`, `session_id` or `agent_id` lack keys on `conversations`, `messages`, `agent_sessions`, `action_executions`, `analytics_events`, `customer_tenants` and others. This caused PRIV-02 (fixed in application code). Rows already orphaned remain.
- Useful unique constraints exist: membership, environment per application and kind, end user per environment, customer tenant per application, document per source and URI, manifest version, action key, onboarding progress per user and plan, usage idempotency key, billing event id.
- Transactions now cover organization creation, application creation, document re-indexing, manifest approval, email change, Stripe event processing and deletion.
- Check-then-write limits are not atomic (BIL-04).

## Indexes and performance
Tenant and foreign-key indexes exist on the main tables, with a GIN index for full-text search. **No approximate-nearest-neighbour index on embeddings**: vector search scans the tenant's chunks. Fine at small size; measure before large knowledge bases. Likely missing for growth: `messages(org_id, created_at)` for retention, `analytics_events` by application and time, `jobs(status, run_at)` should be verified. Query plans were not examined.

## Operations
Pool size via `DATABASE_POOL_SIZE` (default 10; 5 in hosting). Retention runs every 6 hours (see PRIV-01). **No backups are configured** for the Railway databases and no restore has been tested (OPS-03).

## Recommended migration (not applied)
1. Delete orphaned rows (inspect counts first).
2. Add cascading foreign keys with `NOT VALID`, then validate.
3. Add the indexes above after checking query plans.
Rehearse on a copy before production.
