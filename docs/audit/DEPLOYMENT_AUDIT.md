# Deployment audit

State as observed during this session (updated 2026-12-03). **Nothing from this audit is deployed.** The staging API is switched off (idle start command, no healthcheck) to close SEC-12; restoring it means clearing that start command and setting the healthcheck back to `/health`.

| Piece | Production | Staging |
|---|---|---|
| Landing and console | Vercel `ablavo-web`, `ablavo-console` | Vercel `ablavo-web-staging`, `ablavo-console-staging` |
| API | Railway project `ablavo-api`, commit f4e829c | Railway project `ablavo-staging`, commit e455cb4 |
| Database | Railway Postgres (5 GB volume) | Railway Postgres |
| Files | Railway volume | Railway volume |

- Vercel projects deploy on pushes to `main`. The staging API is connected to `main`. The production API did **not** redeploy after the last push; confirm its auto-deploy setting. Merging this branch would therefore update some pieces and maybe not others.
- An older `ablavo-preview` Vercel project is linked to the repository and its builds fail. The unused Neon project `ablavo-platform` remains.
- Worker: runs inside the API process (`PROCESS_ROLE=all`). Redis is not used.
- Health check: Railway uses `/health` (liveness). Switch to `/ready` after deploying it.
- Dockerfile: installs everything including development dependencies and runs as root. Not built locally (Docker unavailable). The frozen-lockfile install it relies on succeeded locally before the last code changes, which did not touch dependencies.
- Local builds: all three web apps build one at a time with `NODE_OPTIONS=--use-system-ca` (this computer needs the Windows certificate store to fetch Google Fonts). The parallel Turborepo build crashed on this 7.6 GB machine, as did one parallel test run.
- CI: `.github/workflows/ci.yml` runs on GitHub. The `verify` job passes (204 tests, builds, SDK install, critical dependency audit); the `ai-evaluation` job fails until a real AI provider is connected.
- Vercel project `ablavo-preview` fails every build with "framework is set to services, but no services are declared". Fix its framework setting or disconnect it; it does not affect the other Vercel projects.
- Not configured: custom domain, email, AI provider, Stripe, object storage, monitoring, alerting, backups.

## Release checklist
1. Push the branch; confirm CI passes on GitHub.
2. Deploy to staging; rerun the account flow; observe client IP headers for SEC-08.
3. Back up the production database.
4. Merge; confirm the Railway API deployed the merged commit; check `/ready`.
5. Check for unexpected `platform_role` values, webhook URLs and crawl sources; count orphaned rows (DATABASE_AUDIT.md).
6. Confirm the live site no longer shows the removed claims.

**Database migration:** this branch adds `packages/database/drizzle/0002_high_moondragon.sql` (four nullable two-factor columns added to `users`; nothing dropped or rewritten). Merging does not apply it to the hosted database. Back up first, then apply it deliberately when deploying the API; the new API code expects the columns.

Rollback: redeploy the previous Railway deployment and Vercel deployment. The added columns are nullable, so the older code should keep working with them in place (not tested).
