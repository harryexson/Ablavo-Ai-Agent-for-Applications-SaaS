# SDK and API audit

## API
Versioned under `/v1`; consistent `{ error: { code, message, details } }`; zod validation on bodies; list pagination capped at 100 on paginated routes (several list routes return everything); global and per-route rate limits (see SEC-08); idempotency for usage, action calls and Stripe events, but no `Idempotency-Key` support for clients creating resources. Dashboard routes accept only configured origins; runtime routes accept any origin and rely on bearer tokens plus each environment's allow-list (an empty list allows all, and requests without an Origin header are not restricted).

**OpenAPI (DOC-01):** 115 literal routes found in the API source, 65 entries in `apps/api/src/openapi.ts`, 54 code routes not listed (some may be internal or admin). Four listed paths are generated in a loop or by pattern in code, so the script cannot match them. `/ready` is not listed. No contract tests compare responses with the document.

## SDKs
| Package | State |
|---|---|
| @ablavo/sdk | Builds; installs into an empty project; types compile under NodeNext strict; a request and its auth header checked in plain Node |
| @ablavo/react | Installs; server-side render works. Hooks, hydration, route changes and unmounting not exercised in a browser |
| @ablavo/widget | Installs; `dist/widget.js` drop-in built; used in a browser through the sample app |
| @ablavo/react-native | Preview: excluded from type checking, never run (SDK-02) |

Verify with `pnpm sdk:verify`. Nothing was published. Before publishing: choose the npm scope, add licence and README files, a release workflow, and check size budgets. Package size and tree shaking were not measured. The verification packs tarballs locally, so registry installation is untested.

**Breaking change:** `client.execute(key, input)` no longer takes `confirmed`. For actions that need confirmation it throws `confirmation_required` with `details.executionId`; then call `confirmAction` or `cancelAction`. Result status can now be `unknown`.

## Widget in a host app (browser run, sample app)
Seen working: launcher and panel, grounded answer with sources, action card with editable fields, confirm, real change in the host, guide checklist, walkthrough highlight with step card.
Defects (UX-01): history lost on page load; confirm buttons need scrolling.
Not checked: keyboard and screen reader use, mobile layouts, dark theme, modals, logout cleanup, repeated mounting, style leakage, voice.
