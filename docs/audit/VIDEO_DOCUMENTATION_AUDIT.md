# AI video documentation studio audit

Scope: sections 24, 29, 30, 31.

**Status: MISSING.** No code exists for a video documentation studio. There is no package, route, or table for video projects, assets, narration scripts, documentation projects, or multi-format publication. Searches for the relevant libraries (`ffmpeg`) and concepts returned nothing in application code.

| Requirement | Status |
|---|---|
| Create guides/scripts/narration/captions/chapters from recordings | MISSING |
| One workflow into multiple reusable formats | MISSING |
| AI-generated narration via text-to-speech | MISSING |
| Content editor (titles, clips, callouts, translations) | MISSING |
| Draft/review/publish/version/rollback for tutorials | MISSING |
| Multi-format publication (in-app, written, video, help-center, lesson) | MISSING |
| Video delivery/embedding SDK, signed URLs, playback analytics | MISSING |

**Why not built here:** the studio depends on the video processing pipeline (FFmpeg), the browser extension recorder, and redaction — none of which can be built and verified on this machine (the existing test suite already cannot run locally). Building it unverified would violate the brief's rule against fabricating completed implementations. It is a Gate 6 module and must not be advertised as production-ready. Recommended to build in an environment that can run FFmpeg and the test suite.
