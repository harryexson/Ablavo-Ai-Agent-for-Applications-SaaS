# Security audit

Method: code review of the API, engines and SDKs; regression tests written and run **against the unfixed code first** (24 of 29 failed, the other 5 were controls); `pnpm audit --prod`. This is not a penetration test and no compliance claim follows from it. Finding details are in [MASTER_AUDIT_REPORT.md](MASTER_AUDIT_REPORT.md).

## Fixed on the audit branch (not deployed)

| ID | Issue |
|---|---|
| SEC-01 | SSRF guard bypass through IPv6 spellings; DNS rebinding window; webhook redirects; unbounded downloads |
| SEC-02 | Email verification could be transferred to another address |
| SEC-03 | Platform-admin takeover through sign-up then email change |
| SEC-04 | Admins could demote or remove owners |
| SEC-05 | Production access survived downgrade |
| SEC-06, SEC-07 | One-call self-confirmation, no expiry, unknown outcomes reported as failure |
| PRIV-02 | Deletion left end-user conversations behind |
| SEC-11 | 20 of 21 dependency advisories, including the critical one |

## Open

- **SEC-12 (act on this first):** public staging hands verification and reset links to whoever asks, and runs the pre-fix code. A stranger can register there, verify, and reach SEC-01. Deploy the fixes there or stop the staging API.
- **SEC-08:** `trustProxy: true` lets a client choose the IP used for rate limiting, unless the proxy chain overwrites the header. Not measured on the live chain.
- **SEC-09:** email-only login limit, account enumeration at sign-up, no MFA or OAuth.
- **SEC-10:** test keys can change content used by production.
- **Dependency:** zod below 4.x, denial of service on oversized constrained collections. Request bodies are capped at 3 MB.

## What action confirmation does and does not protect against

The assistant (the model) can only *propose* an action: it holds no token, and the server re-authorizes every execution. Confirmation is a separate request, tied to the stored execution, its end user and a 10-minute window. The user may edit the fields on the confirmation card; the values submitted with Confirm are validated and executed in that same request.

It does **not** protect against hostile script running in the host application's page, which holds the same session token as the user. Hosts must treat their own action endpoint as the final authority: verify the signature, re-check permission and honour the idempotency key. For destructive or financial actions, require the host's own step-up confirmation. The action schema has three risk levels (low, medium, high), not the six categories in the brief.

## Reviewed with no defect found

Scrypt password hashing with timing-safe comparison; opaque session and API tokens stored as SHA-256 hashes; httpOnly, SameSite=Lax cookies, Secure in production; origin check on state-changing dashboard requests; AES-256-GCM for signing and webhook secrets; HMAC signatures with a 5-minute window; Stripe signature verification on the raw body; parameterized SQL through Drizzle in the reviewed queries; model tool calls validated against registered metadata; retrieved text escaped and delimited as data; widget builds DOM with text nodes inside a shadow root (the one innerHTML use is a static icon).

## Not tested

Cross-site scripting by dynamic testing, malicious PDF or oversized-archive handling, log scrubbing beyond the configured header redaction, secret scanning of git history, infrastructure access controls.
