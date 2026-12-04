# AI privacy blurring and sensitive-data redaction audit

Scope: section 28. Updated 2026-12-03: first implementation added. Code: `packages/redaction/src/index.ts`. Tests: `packages/redaction/src/redaction.test.ts` (10), plus the pixel check in `packages/video-pipeline/src/video-pipeline.test.ts`.

| Requirement | Status | Evidence |
|---|---|---|
| Detect emails, phones, national-ID-style numbers, payment cards (Luhn-checked), API keys, JWTs, bearer tokens, private keys, password assignments, IP addresses | PARTIAL | Pattern detection with confidence scores, tested on synthetic data only |
| Redact text; resolve overlaps; never re-match its own markers | VERIFIED | redaction.test.ts; a bug where the re-check flagged `[REDACTED:…]` markers was found by a test and fixed |
| Turn OCR word boxes into regions (multi-word matches such as a card printed in groups) | PARTIAL | `regionsFromOcr`, tested with synthetic OCR output. **No OCR engine is wired in**: nothing produces the words from real frames |
| Burn solid boxes into video, timed, clamped to the frame | VERIFIED (real ffmpeg) | Test redacts a real clip and measures the pixels: region brightness drops from over 25 to under 5. Solid fill is used because light blurs can be reversed |
| Registered sensitive elements / manual regions | PARTIAL | `Region` supports `manual` and `registered_element`; no review UI exists |
| Redact before sending to external AI | PARTIAL | Text redaction is available to call; it is not yet wired into the AI request path or the video-to-AI path |
| Manual review and correction tools | MISSING | No UI |
| Restricted access and configurable retention for original recordings | MISSING | No recording storage, table or route exists |
| Transcripts stored redacted | VERIFIED | `VoiceSession` keeps only redacted transcript text (voice.test.ts) |

**Limits:** pattern matching misses anything it has no pattern for (names, addresses, free-form account details, text inside images that OCR misreads). It is a first pass. Section 28 requires human review before anything is published outside the organization, and that review step does not exist yet. All tests use synthetic values; key-shaped test strings are assembled at run time so the repository holds no complete key-looking literal.

**Overall: PARTIAL.** The detection, region and burn-in logic is real and tested. Not built: OCR, computer vision, the review tool, storage with restricted access, and the connection into the AI and publishing paths.
