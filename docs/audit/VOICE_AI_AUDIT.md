# Voice AI assistant audit

Scope: sections 33, 34. Code: `packages/widget/src/index.ts` (browser speech, lines 207, 495–525, 602) and, added 2026-12-03, `packages/voice/src/index.ts`. Tests: `packages/voice/src/voice.test.ts` (10).

| Requirement | Status | Evidence |
|---|---|---|
| Browser text-to-speech and speech-to-text in the widget | PARTIAL | `speechSynthesis` / `SpeechRecognition` behind `agent.capabilities.voice`; not tested on devices |
| Session state machine: listening, thinking, speaking, reconnecting, text-only, ended | VERIFIED | voice.test.ts |
| Interruption cancels the in-flight reply | VERIFIED | Test aborts a pending answer and confirms nothing is delivered |
| Reconnection with a bound, then text-only fallback | VERIFIED | Test |
| Text fallback when speech output fails (answer still delivered) | VERIFIED | Test |
| Same agent pipeline as text (knowledge, context, permissions, confirmations) | VERIFIED (by design) | The session calls one injected `ask` function; wiring it to the real agent endpoint is not done |
| Usage metering without double counting | VERIFIED | Deterministic idempotency keys; `totalSeconds` ignores repeats. Not connected to the usage service or plan limits |
| Transcripts stored redacted; agent receives the original words | VERIFIED | Test |
| Oversized audio rejected before the provider is called | VERIFIED | Test |
| Recording disclosure text | PARTIAL | `VOICE_DISCLOSURE` exists; no UI shows it |
| Server speech-to-text / text-to-speech providers, streaming audio, voice selection | **MISSING** | Only the `SpeechToText` and `TextToSpeech` interfaces exist. **No provider adapter is written and none has been connected to a real service.** The tests use in-memory fakes and prove session logic only |
| Tested on physical devices | MISSING | Not tested |

**Multilingual (section 34):** PARTIAL, unchanged — language setting passed to speech, widget chrome localized (`packages/widget/src/i18n.ts`); translated training, captions and narration are not built.

**Overall: PARTIAL.** The conversation logic around voice is now real and tested. No speech vendor is connected, so no voice request has ever reached a real recognizer or synthesizer from the server side.
