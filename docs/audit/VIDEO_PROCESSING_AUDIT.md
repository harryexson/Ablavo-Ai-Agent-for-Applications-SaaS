# Video processing pipeline audit

Scope: section 27.

**Status: MISSING.** No FFmpeg or equivalent is present, and there is no job model for video (uploaded/queued/processing/completed/failed/cancelled). The background job service (`apps/api/src/services/jobs.ts`) runs knowledge and retention jobs only.

| Requirement | Status |
|---|---|
| WebM ingest, MP4 conversion, trim, clip, thumbnail, compress | MISSING |
| Audio extraction, narration insertion, captions, subtitles, chapters | MISSING |
| Durable async jobs with states, retry, timeout, cancellation, progress | MISSING |
| Idempotency, storage cleanup, resource limits, worker isolation | MISSING |
| Output file validation | MISSING |

**Why not built here:** FFmpeg-based processing needs a worker environment and real output validation; it cannot be verified on this machine. Section 27 requires that jobs not be marked complete merely for being queued and that output files be validated — neither can be demonstrated here. Build in a worker environment with FFmpeg installed.
