# Knowledge engine audit

| Source or feature | State | Evidence |
|---|---|---|
| Markdown, FAQ | Works end to end (ingest → retrieve → cite) | evaluation, platform.test.ts |
| Text, HTML, OpenAPI, release notes | Parsers exist, partly unit tested; not all exercised end to end | knowledge.test.ts |
| PDF | Extraction tested with a real PDF after the library upgrade (there was no test before); upload route not tested | pdf.test.ts |
| Website crawl | Same-origin, path prefix, robots.txt, 200-page maximum, authorization attestation. Not tested against a live site | fetch.ts |
| Help centres | Only through the crawler |  |
| Application manifest | Draft → approve; production uses approved only | content.ts |
| Discovery from OpenAPI, routes and UI elements | Endpoint exists; quality not assessed | discovery.ts |
| Repository analysis, SDK metadata registration | Missing | |
| Completeness report (documented vs missing features) | Missing | |
| Chunking, hashing, incremental re-index, removal of deleted documents | Implemented; unchanged-document skip tested | platform.test.ts |
| Manual sync | Works | tests |
| Scheduled and webhook sync | Implemented, untested | worker.ts, content.ts |
| Version rollback | Missing (a version number only) | |
| Sync logs and errors | Stored per run | knowledge_sync_runs |

## Processing
Embeddings default to a local feature-hashing function, which is lexical, not semantic. `EMBEDDING_PROVIDER` can select OpenAI; existing content must then be re-synced.

## Security
Fixed: SSRF and rebinding, size cap enforced while downloading (SEC-01). Instruction-like text in documents is replaced and flagged, and retrieved text is quoted as data. Pattern matching is a hint, not a boundary: the real protections are that the model cannot execute anything and the server authorizes every action. Upload limit 20 MB; inline limit 2 MB. Malformed and hostile files were not fuzzed.

## Gaps (KNW-01)
Storage limit not applied to crawls; a crashed sync leaves a source "syncing"; deleting a source leaves its uploaded file in storage; duplicate content across sources is not detected; behaviour with an unavailable embedding provider and unsupported formats is not tested.
