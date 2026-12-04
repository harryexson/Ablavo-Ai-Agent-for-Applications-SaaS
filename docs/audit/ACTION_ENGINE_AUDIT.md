# Authorized action execution engine audit

Scope: section 35 of the consolidated brief. Code: `packages/action-engine/src/index.ts` (140 lines), `packages/workflow-engine/src/index.ts` (authorization helpers), `apps/api/src/routes/runtime.ts`. Tests: `tests/integration/security.test.ts` (SEC-05, SEC-06, SEC-07).

| Requirement | Status | Evidence |
|---|---|---|
| Action registry with input/output schema, permissions, entitlements, risk, confirmation, endpoint, timeout, idempotency | VERIFIED | `ActionDefinition` in `@ablavo/shared`; AJV validation (`validateInput`, `validateSchema`) |
| Risk classifications | PARTIAL | `riskLevel` with a `low` opt-out of confirmation; the five named tiers (read-only, low, sensitive, external, financial, destructive) are not all modelled as distinct levels |
| Server-side authorization, permissions never from the browser | VERIFIED | `authorize()`; SEC-05 test. Permissions come from the host-verified session |
| Confirmation bound to action, params, user, tenant, expiry; model cannot lower it | VERIFIED | `requiresConfirmation()` (model output can never lower risk); SEC-06 test |
| Re-validate permissions at execution time | VERIFIED | Authorization runs in the runtime route before `executeAction` |
| Signed execution to host adapter; secret stays server-side | VERIFIED | `executeAction` signs with the environment secret via `signPayload`; `redirect: "error"` |
| Verify the actual result; never report unknown as success | VERIFIED | Output-schema check; timeouts and 5xx return `unknown: true`, reported as `action.failed` (SEC-07) |
| Audit event recorded | PARTIAL | `services/audit.ts` records executions; end-to-end audit-trail assertions are thin |

**Not built:** autonomous browser automation of actions (correctly absent; the brief forbids unrestricted automation). No general adapter catalogue beyond the signed-HTTP host endpoint.

**Overall: PARTIAL, strong core.** The security-critical path (authorize → confirm → sign → execute → verify) is implemented and tested. Gaps are the full risk taxonomy and richer audit assertions.
