# Billing and entitlements audit

**Stripe has never been exercised by the application.** Keys are placeholders (EXT-02). Products and prices exist in a Stripe sandbox; the overage meter and its prices do not. Webhook logic is tested only with locally signed events.

## Fixed
SEC-05 (production access after downgrade), BIL-01 (lost events), BIL-02 (out-of-order and reviving events), BIL-03 (deleting billed workspaces). Existing sessions are also re-checked on each message.

## Enforced on the server
Applications, agents per application, seats (invite and accept), knowledge storage for uploads and inline content, monthly messages, agent sessions, training sessions, action executions, publishing, scheduled sync, assessments, certificates, voice enablement, client workspaces, retention above 90 days.

## Not enforced or not metered
Storage for crawled content; "remove branding" and advanced analytics (claims removed); voice minutes (never recorded); embedding usage; budget alerts. Paid plans have unlimited overage on every metric, but only AI messages are reported to Stripe and covered by the spending cap. Annual plans have no metered overage item, and no true-up process exists although the code comment mentions one. **Decide this before selling annual plans.**

## Lifecycle not yet verified
Checkout, plan change in the portal, cancel and resume, failed payment and recovery, trials, invoices, enterprise setup. A checkout redirect is not treated as proof of payment: state changes come from signed webhooks. There is no reconciliation job against Stripe.

## Commercial viability
Token counts, provider and latency are stored per message. Cost is zero until `MODEL_PRICING_JSON` is set. There is no revenue, cost or margin per customer, per conversation or per training session (BIL-05). The admin revenue endpoint sums received `invoice.paid` webhooks only. No financial figures are reported here because none can be measured yet. Pricing assumptions are in `docs/BILLING.md` and are estimates.

## Concurrency
BIL-04: simultaneous requests can pass the same limit check.
