# Environment variables

Inventory from a scan of `process.env` and config reads, plus the S3 and Stripe settings read through the config object. Placeholders are in `.env.example`. "Production" refers to the hosted API as last seen (variable names only; values were not read).

## API (secrets live only in the host's variable store)

| Variable | Class | Production |
|---|---|---|
| NODE_ENV | Required (`production`) | Set |
| DATABASE_URL | Required, secret | Set (reference to the Railway database) |
| ENCRYPTION_KEY | Required, secret. Changing it makes stored secrets unreadable | Set |
| PUBLIC_API_URL, MARKETING_URL, PORTAL_URL, CORS_ORIGINS | Required in hosting | Set |
| PORT, HOST | Optional | PORT set |
| DATABASE_POOL_SIZE, LOG_LEVEL, LOCAL_STORAGE_DIR | Optional | Set |
| RESEND_API_KEY, EMAIL_FROM | Needed for sign-up to work; secret | **Missing** |
| STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | Provider-specific, secret | Placeholders (treated as unset) |
| STRIPE_PORTAL_CONFIGURATION | Optional | Not set |
| ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY | Provider-specific, secret | **Missing** |
| EMBEDDING_PROVIDER, MODEL_PRICING_JSON | Optional (pricing is needed for cost reporting) | Not set |
| S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION | Optional | Not set |
| REDIS_URL, PROCESS_ROLE | Optional | Not set |
| SUPERADMIN_EMAILS | Optional | Not set |
| COOKIE_DOMAIN, SESSION_TTL_HOURS, AGENT_SESSION_TTL_MINUTES, ADMIN_URL | Optional | Not set |
| DEMO_APP_ID | Optional (landing-page demo) | Not set |
| APP_ENV | **Staging only.** Startup fails if set on a host name without "staging" | Must not be set |
| ALLOW_PRIVATE_FETCH | Development only; ignored in production | Not set |
| PRODUCT_NAME, KEY_PREFIX, SUPPORT_EMAIL, SALES_EMAIL | Optional branding | Not set |

## Web apps (build time)

`API_URL` and `CONSOLE_URL` are server-side rewrite targets. `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MARKETING_URL` and `NEXT_PUBLIC_PRODUCT_NAME` are **shipped to browsers**. No secret uses a `NEXT_PUBLIC_` prefix.

## Local seed and sample app only

`SEED_EMAIL`, `SEED_ADMIN_EMAIL`, `SEED_PASSWORD`, `SEED_CREDENTIALS_FILE`, `SEED_ENV_DIR`, `DEMO_APP_URL`, `DEMO_SECRET_KEY`, `DEMO_SIGNING_SECRET`.

`AGENT_SECRET_KEY` and `AGENT_SIGNING_SECRET` appear only in code samples shown to developers.

Staging note: its `ENCRYPTION_KEY` references the staging database password. Never copy that arrangement to production. No deprecated variables were identified.
