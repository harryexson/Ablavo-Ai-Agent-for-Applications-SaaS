# Automatic application discovery engine audit

Scope: sections 14–16. Code: `packages/knowledge-engine/src/discovery.ts` (119 lines), `packages/knowledge-engine/src/coverage.ts` (42 lines). Tests: `tests/integration/coverage.test.ts`.

| Requirement | Status | Evidence |
|---|---|---|
| Discover from OpenAPI, routes, documentation titles, UI elements | PARTIAL | `discoverManifest()` parses OpenAPI operations, routes and UI elements into a draft manifest |
| Build an application model (features, routes, navigation, controls) | PARTIAL | Produces features, routes, navigation, UI elements; roles/permissions are never inferred (declared only) |
| Generate proposed feature maps, onboarding, actions, FAQs, knowledge-gap reports | PARTIAL | Proposes actions (non-GET operations) and onboarding steps; FAQs not generated |
| Require developer review before publishing | VERIFIED (by design) | Everything returned is a draft with confidence scores; the docstring states it never claims completeness |
| Distinguish verified, inferred, outdated, missing | PARTIAL | `confidence`, `missing[]` and `notes[]` are returned; "outdated" is not tracked here |
| Knowledge completeness dashboard (section 16) | PARTIAL | `coverage.ts` computes documented/undocumented features and gaps; the dashboard page is not viewed in a browser |

**Discovery from approved repositories, captured recordings or structured events: MISSING** — those inputs do not exist (no recorder, no repo crawler).

**Overall: PARTIAL.** Developer-assisted discovery from structured inputs works and is honest about its limits. The broader "automatic" discovery from recordings and repositories is not built.
