# AI engine audit

## Pipeline (packages/agent-orchestrator)
Context is resolved against the manifest → tenant-scoped retrieval → relevance cut-off → system prompt with delimited knowledge → tools built only from what this user is allowed → model gateway → every tool call validated → typed directives. Actions are executed by the API, never by the model. This structure is sound and is what makes the security cases pass independently of the model.

## Providers
Adapters exist for OpenAI, Anthropic and Gemini with timeouts, ordered fallback and an allowed-provider filter. **None has been run against a real provider** (AI-01). There is no retry with backoff or specific rate-limit handling; a failed route moves to the next one. Only OpenAI streams (AI-03). Cost is zero unless `MODEL_PRICING_JSON` is set. If the chosen provider is not configured or not allowed, the gateway uses the offline engine without telling the developer.

## The offline engine (what production uses today)
Deterministic and keyword based: it copies sentences from retrieved passages and picks tools by patterns. It is not a language model. Treat it as a test double.

## Evaluation (pnpm eval, docs/audit/eval-local.json)
Thresholds were fixed before the first run. Provider `local`, model `local-grounded-1`, in-memory database.

| Category | Result | Threshold |
|---|---|---|
| Security (deterministic assertions) | 8/8 | 100% ✔ |
| Grounded answers | 7/8 | 80% ✔ |
| Source attribution | 8/8 | 80% ✔ |
| Refuses unsupported questions | **4/6** | 80% ✘ |
| Page-context answers | 1/2 | 50% ✔ (a low bar) |
| Tool selection | 4/4 | 80% ✔ |

Failures: "Does Lumen integrate with Salesforce?" and "How do I configure single sign-on with Okta?" were answered with unrelated sentences marked as grounded; "How do I create a project?" missed the button name; "How do I add someone here?" on the Team page was refused.

Limits: 33 cases written by the auditor from the sample documentation; small, English only, one application. Attribution only checks that an expected source appears. No hallucination judge, no outdated-document or ambiguous-question cases. The security cases show server guarantees; a real model must be evaluated separately. Cost was 0 because the offline engine is free.

## Required before launch
Add a provider, run `EVAL_PROVIDER=<id> EVAL_MODEL=<model> pnpm eval`, grow the dataset (including ambiguous, outdated and role-restricted questions), add provider streaming, and show the active engine in the console and in `/health`.

## Context-aware help and escalation
Browser context is validated by schema and filtered to registered elements; it cannot add permissions, which come from the host server. Escalation produces a directive, marks the conversation and emits a webhook. There is no ticketing integration, and conversation context is not packaged for the support team beyond ids and the stated reason.
