# Interactive training engine audit

Scope: sections 22–23, 32. Code: `packages/training-engine/src/index.ts` (85 lines), `packages/widget/src/overlay.ts` (UI guidance). Tests: `engines.test.ts`, browser run of the demo.

| Training mode (section 22) | Status | Evidence |
|---|---|---|
| Guided walkthrough | PARTIAL | Overlay highlights and tooltips exist; first step seen in the browser demo; a full lesson has not been run in a browser |
| Learn by doing (observe real completion) | PARTIAL | Completion signals from events/actions exist (workflow-engine); not exercised end to end in a browser |
| Demonstration mode | MISSING | No sandbox demonstration playback |
| Conversational training | VERIFIED | Agent answers training questions from knowledge (platform.test.ts) |
| Video-based training | MISSING | No video studio or player (see VIDEO_DOCUMENTATION_AUDIT.md) |
| Assessment mode | PARTIAL | Engine supports lessons/steps; assessments and certificates are not built |

| UI guidance (section 23) | Status | Evidence |
|---|---|---|
| Navigate, highlight, tooltip, focus, wait, verify, advance | PARTIAL | `widget/src/overlay.ts`; stable developer-defined element IDs; graceful fallback when an element is missing |
| No arbitrary JS / unrestricted DOM | VERIFIED | Guidance is a constrained command set, not script execution (SEC-05 area) |

**Learning management center (section 32):** MISSING — no courses, learning paths, assignments, completion records or certificates.

**Overall: PARTIAL.** Conversational training and constrained UI guidance work; interactive walkthroughs are built but unverified in a browser; video, assessments, demonstration mode and the learning center are absent. No automated browser test passes (QA-01).
