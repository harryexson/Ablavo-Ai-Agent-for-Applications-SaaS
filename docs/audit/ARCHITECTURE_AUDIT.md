# Architecture audit

pnpm and Turborepo monorepo in strict TypeScript. Fastify API (`apps/api`), three Next.js apps, a sample host app, and packages for engines, SDKs, database, auth and billing. Postgres with pgvector through Drizzle (embedded PGlite for local work and tests), a Postgres job queue with an optional BullMQ adapter, local or S3-compatible storage, and a provider-independent model gateway.

## Independence
No dependency on Engage Hub, MioBot, Receitra or ReachChurchMS was found in package manifests. The product has its own authentication, database, API, SDKs, console and billing. The sample app is self-contained. Branding is configurable (`packages/shared/src/brand.ts`), though package names and Stripe lookup keys use "ablavo".

The stack differs from the preferred one in authentication (custom scrypt and session cookies instead of Better Auth). It works and was not replaced; custom authentication carries the review burden that produced SEC-02 and SEC-03.

## Strengths
Engines are small pure functions with narrow interfaces; model output passes through one validation point; the whole platform runs offline, which made this audit reproducible.

## Weaknesses
- `apps/api/src/routes/runtime.ts` (about 700 lines) mixes sessions, turns, actions, onboarding, training and events. Split it into services before adding features.
- Route files hold business logic and query the database directly, so tenant scoping is a convention (see TENANT_ISOLATION_AUDIT.md).
- Internal packages export TypeScript source and the API runs through `tsx` in production. Only the three web SDKs now have a real build.
- `apps/admin-portal` and `apps/documentation` are empty shells.
- The OpenAPI document is maintained by hand and has drifted.

## Decisions made in this audit
- Added `undici` to validate addresses at connection time.
- Deletion of tables without foreign keys is handled in `services/purge.ts` rather than by migration, because deployed databases may already hold orphaned rows that would make adding constraints fail. Clean them first, then add the keys.
- SDK builds use plain `tsc` with `publishConfig`; the monorepo still resolves to source.

Not assessed: circular dependencies, dead-code analysis, bundle-size budgets.
