# AI video documentation studio audit

Scope: sections 24, 29, 30, 31. Updated 2026-12-03.

**Status: MOSTLY MISSING.** The studio itself (editor, library, publication, player) is not built. Several building blocks now exist and are tested; they are listed first so the gap is not overstated or understated.

## Building blocks that now exist

| Piece | Status | Where |
|---|---|---|
| Written guide generated from reviewed steps | VERIFIED (logic) | `stepsToMarkdown`, recorder.test.ts |
| WebVTT captions generated from steps | VERIFIED (logic) | `stepsToWebVtt`; embedded as a subtitle track in a real encode |
| Chapter markers embedded in video | VERIFIED | video-pipeline.test.ts (real file probed) |
| Transcode, trim, thumbnail, audio extract | VERIFIED | VIDEO_PROCESSING_AUDIT.md |
| Redacted output | VERIFIED (burn-in) | PRIVACY_REDACTION_AUDIT.md |
| Recording and event capture | PARTIAL, never run in Chrome | BROWSER_EXTENSION_AUDIT.md |

## Still missing

| Requirement | Status |
|---|---|
| Database tables and API routes for recordings, video projects, assets, scripts, documentation projects | MISSING (no migration written) |
| Object storage for recordings and outputs; signed asset URLs; tenant-isolated access | MISSING |
| AI-generated narration script and text-to-speech narration mixed into the video | MISSING (voice package has interfaces only) |
| Content editor: titles, clips, callouts, translations, branding | MISSING |
| Draft / review / publish / version / rollback for tutorials | MISSING |
| Multi-format publication, flagging assets when the source workflow changes | MISSING |
| Video player and embed SDK, playback analytics, progress tracking | MISSING |
| In-app contextual video recommendations | MISSING |
| Access control for public / organization / application-user content | MISSING |

**Overall: MISSING as a product, PARTIAL as components.** A person cannot yet record a workflow and publish a tutorial. The next steps are the database schema and storage (which need the database-backed test suite and a reviewed migration), then the API, then the editor. Gate 6 (video documentation) remains BLOCKED, and the module must not be advertised as available.
