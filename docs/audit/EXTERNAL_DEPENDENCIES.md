# External dependencies and blockers

| Needed | How to resolve |
|---|---|
| Email provider | Create a Resend account, verify a sending domain (DNS records), then set RESEND_API_KEY and EMAIL_FROM in the Railway api service. |
| AI provider key | Set ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY in Railway; run EVAL_PROVIDER=<id> EVAL_MODEL=<model> pnpm eval first. Consider EMBEDDING_PROVIDER for semantic search (re-sync knowledge afterwards). |
| Model pricing | Set MODEL_PRICING_JSON with current provider prices so cost is recorded. |
| Stripe sandbox | Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Railway, run pnpm stripe:setup, register /v1/billing/stripe/webhook, then test checkout, upgrade, cancel and a failed payment. |
| Backups and monitoring | Enable backups on the Railway Postgres service and rehearse a restore; choose error monitoring and uptime alerting (may add cost). |
| Legal review | Have the privacy policy and terms reviewed before taking customers. |
| Deployment approval | Approve pushing the branch (runs CI), then merging to main. Merging redeploys the Vercel sites and any Railway service that auto-deploys from main. |

Enter secrets only in the provider's own settings screens. Never paste them into chats, logs or the repository.
