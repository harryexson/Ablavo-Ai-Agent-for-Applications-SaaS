# Video processing pipeline audit

Scope: section 27. Updated 2026-12-03: first implementation added. Code: `packages/video-pipeline/src/index.ts`. Tests: `packages/video-pipeline/src/video-pipeline.test.ts` (16), which run real ffmpeg and ffprobe on generated clips.

| Requirement | Status | Evidence |
|---|---|---|
| MP4 (H.264/AAC) transcode, resolution cap | VERIFIED | Real encode probed back: codec h264, height capped, audio aac |
| Trim | VERIFIED | Real 1-second window from a 3-second clip, duration checked |
| Thumbnail, mono 16 kHz audio extraction | VERIFIED | Real files produced and probed |
| Soft subtitle track (WebVTT) and chapter markers | VERIFIED | Real output probed: 1 subtitle track, 2 chapters |
| Redaction boxes burned in | VERIFIED | Pixel measurement on real output (see PRIVACY_REDACTION_AUDIT.md) |
| WebM ingest | PARTIAL | ffmpeg reads WebM, but only an MP4 source was tested |
| Job states uploaded/queued/processing/completed/failed/cancelled, legal transitions only | VERIFIED | State machine tests |
| Retry with exponential backoff and attempt limit | VERIFIED (logic) | Jobs re-queue while attempts remain, then fail; delay function tested. No scheduler actually waits and re-runs them |
| Timeout and cancellation kill the process | VERIFIED | Real long-running job aborted at 0.7 s and timed out at 0.8 s |
| Progress reporting | PARTIAL | Parsed from ffmpeg progress output; exercised implicitly, not asserted |
| Idempotency | PARTIAL | A completed job is returned untouched; there is no store that looks up a job by idempotency key |
| Output validation before `completed` | VERIFIED | A job completes only after ffprobe checks stream, size and duration; a corrupt input fails without producing a completed job |
| Cleanup of partial output on failure | VERIFIED | Cleanup callback invoked on failure |
| Commands built as argument arrays, never a shell string | VERIFIED | Test plus `spawn` without a shell |
| Captions generation, narration insertion, composition | PARTIAL | WebVTT generation exists (recorder package); narration audio is not mixed in |

**Not built:** the worker process that pulls jobs from a durable queue (Redis/BullMQ is not wired; see WORKFLOW_ENGINE_AUDIT.md), the database tables and API routes for video jobs, object storage for inputs and outputs, resource limits and worker isolation, bandwidth and storage metering, and a way to run it away from the API process. Today it is a tested library, not a running service.

**CI:** the workflow now installs ffmpeg, and the test file throws in CI if ffmpeg is missing so the real-encode tests cannot be skipped there silently. On a machine without ffmpeg locally they are skipped.

**Test-environment note:** two early test cases used `-preset veryslow` and crashed instantly on this low-memory PC; they were rewritten to use a real-time source, which exercises cancel and timeout without heavy memory use. This was a test-design fix, not a change to the pipeline.

**Overall: PARTIAL.** The processing core is real and verified end to end on real files; the service around it (queue, storage, API, database) is not built.
