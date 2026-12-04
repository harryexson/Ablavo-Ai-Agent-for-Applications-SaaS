# Chrome browser extension and workflow recorder audit

Scope: sections 25, 26. Updated 2026-12-03: first implementation added. Code: `apps/extension/` (manifest and `src/`), `packages/recorder/src/index.ts`, `scripts/build-extension.mjs`. Tests: `packages/recorder/src/recorder.test.ts` (13), `tests/integration/extension.test.ts` (8).

**Never loaded in Chrome.** Everything below marked VERIFIED was checked by tests that read the manifest and built files or run the sanitizer in Node. Recording a real tab, the offscreen document, the popup and tab capture have **not** been run in a browser.

| Requirement | Status | Evidence |
|---|---|---|
| Manifest V3, module service worker | VERIFIED | extension.test.ts |
| Minimum permissions; no host access; no content scripts declared | VERIFIED | Permissions are exactly activeTab, scripting, storage, tabCapture, offscreen, downloads; `host_permissions` empty; nothing runs until the user presses Start |
| No remote code, eval, or network calls in extension code | VERIFIED | CSP is `script-src 'self'`; test scans built files for fetch, XHR, WebSocket, eval, remote scripts |
| Explicit user initiation; visible recording indicator | PARTIAL | Start requires a popup click; a red page badge and the toolbar "REC" badge are coded. Not seen in a browser |
| Start / stop | PARTIAL | Implemented in popup and service worker; not run. Pause and resume are **not** implemented |
| Tab capture and optional microphone | PARTIAL | `tabCapture` plus an offscreen `MediaRecorder`, microphone only if the box is ticked. Not run |
| Content script never reads typed values | VERIFIED (static) | Test confirms no `.value`, `.checked`, `.files`, keystroke listeners in the code |
| Values dropped; sensitive controls withheld; query strings stripped; non-http URLs and blocked hosts skipped; sensitive text redacted | VERIFIED | recorder.test.ts, and the same checks run against the built bundle |
| Export refused if anything sensitive remains | VERIFIED (static) | `assertNoSensitiveData` is called before export; the refusal path is present in the built file; not run in a browser |
| Workflow event format and automatic step detection, with drafts for human review | VERIFIED (logic) | Steps merge repeated edits, fold click-then-navigate, attach screenshots and notes; every step is `draft`. Evaluated on a hand-written event list, **not on real recordings**, which section 26 requires |
| Screenshot capture, UI element identification, step annotation, recording preview | PARTIAL | Event types exist for screenshots and annotations; the extension does not capture screenshots yet; there is no preview or annotation UI |
| Secure upload, organization/application/project association | MISSING | The extension saves files locally (download) and sends nothing. There is no recordings API, table or storage to receive them |
| Token storage and extension messaging security | PARTIAL | No token exists (no upload). Messages are accepted only from the recorded tab and the popup/offscreen pages; not reviewed by a second person |
| Not published | N/A | `private`; not submitted to the Chrome Web Store, per the authorization limits |

**Build:** `node scripts/build-extension.mjs` writes `apps/extension/dist`, which can be loaded with Chrome's "Load unpacked". Redaction and recorder code are transpiled from the same TypeScript the tests cover.

**Overall: PARTIAL.** A coherent, minimal-permission recorder exists and its privacy-critical logic is tested. It has not been run in a browser, has no upload path, and its step detection is unproven on real recordings.
