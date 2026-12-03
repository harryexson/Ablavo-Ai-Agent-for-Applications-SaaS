# Voice AI assistant audit

Scope: sections 33, 34. Code: `packages/widget/src/index.ts` (lines 207, 495–525, 602).

| Requirement | Status | Evidence |
|---|---|---|
| Text-to-speech | PARTIAL | Browser `speechSynthesis` with the agent's language (widget line 207, 495) — gated on `agent.capabilities.voice` |
| Speech-to-text | PARTIAL | Browser `SpeechRecognition` / `webkitSpeechRecognition` (widget line 512) — gated on the voice capability |
| Interruptions | PARTIAL | `speechSynthesis.cancel()` on new input (line 525) |
| Text fallback | VERIFIED | Voice is additive; the text path is unchanged and used when the browser lacks the APIs |
| Server STT/TTS providers, streaming voice, voice selection | MISSING | No provider-side speech in the model gateway |
| Voice usage metering | MISSING | Voice minutes are not metered (noted in the feature matrix) |
| Recording disclosures | MISSING | No explicit disclosure UI |
| Same knowledge/context/permissions/confirmation as text | VERIFIED (inherited) | Voice uses the same widget message path, so it inherits context and action confirmation |
| Tested on physical devices | MISSING | Not tested; per section 33 it cannot be called native-voice-ready without device testing |

**Multilingual (section 34):** PARTIAL — the agent has a configurable language and the widget passes it to speech; `packages/widget/src/i18n.ts` localizes the widget chrome. Translated training instructions, captions and narration are not built.

**Overall: PARTIAL (browser-only).** Usable browser speech exists behind a capability flag; server-side voice, metering, disclosures and device verification do not.
