# Durable workflow and task engine audit

Scope: section 36. Code: `packages/workflow-engine/src/index.ts` (54 lines: conditions, completion-signal matching, route matching), `apps/api/src/services/jobs.ts`, `apps/api/src/worker.ts`. Tests: `tests/integration` (WF-01), `engines.test.ts`.

| Requirement | Status | Evidence |
|---|---|---|
| Completion criteria matched against host-reported signals (manual, event, action, route) | VERIFIED | `signalCompletes()`, `routeMatches()` |
| Server-only completion (trusted evidence) | VERIFIED | `serverOnly` flag on event criteria; requires `fromServer === true` (ONB-01) |
| Workflow validation (cycles, unreachable steps, bad conditions) | VERIFIED | WF-01 |
| Persistent state, pause, resume | PARTIAL | Onboarding/training progress persists (platform.test.ts); a general durable workflow state machine with checkpoints is not implemented |
| Durable queues and workers, retry, backoff, dead-letter, idempotency after restart | PARTIAL | `jobs.ts` runs jobs in the API process (`PROCESS_ROLE=all`); Redis/BullMQ is not wired (OPS-02 untested). No crash-recovery test |
| Approval checkpoints, execution budgets, notifications | MISSING | Not implemented |
| No duplicate sensitive actions after restart | PARTIAL | Action idempotency keys exist; not exercised across a worker restart (Test L not run) |

**Overall: PARTIAL.** The completion-signal logic is solid and tested; durable multi-step orchestration with Redis-backed recovery is not there. Section 36's "resume a multi-step implementation after a worker restart" (Test L) has not been run.
