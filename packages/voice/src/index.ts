/**
 * Voice session core: a provider-neutral state machine, usage metering and transcript hygiene.
 *
 * No speech vendor is wired in. Providers implement the two small interfaces below, so a real STT/TTS
 * service can be connected later without touching this logic. Nothing here claims a provider works.
 */
import { redactText } from "../../redaction/src/index";

export interface SpeechToText {
  /** Resolves with final text for one utterance of audio. */
  transcribe(audio: Uint8Array, opts: { language?: string; signal?: AbortSignal }): Promise<{ text: string; seconds: number }>;
}

export interface TextToSpeech {
  synthesize(text: string, opts: { voice?: string; language?: string; signal?: AbortSignal }): Promise<{ audio: Uint8Array; seconds: number }>;
}

export type VoiceState = "idle" | "listening" | "thinking" | "speaking" | "reconnecting" | "text_only" | "ended";

const ALLOWED: Record<VoiceState, VoiceState[]> = {
  idle: ["listening", "text_only", "ended"],
  listening: ["thinking", "idle", "reconnecting", "text_only", "ended"],
  thinking: ["speaking", "listening", "reconnecting", "text_only", "ended"],
  speaking: ["listening", "idle", "reconnecting", "text_only", "ended"], // listening = the user interrupted
  reconnecting: ["listening", "text_only", "ended"],
  text_only: ["listening", "ended"],
  ended: [],
};

export interface UsageRecord {
  /** Deterministic so a retried request cannot be billed twice. */
  idempotencyKey: string;
  sessionId: string;
  kind: "speech_to_text" | "text_to_speech";
  seconds: number;
}

export interface VoiceEvents {
  state?: (s: VoiceState) => void;
  usage?: (u: UsageRecord) => void;
  /** The assistant's reply, ready to show as text and (unless text_only) speak. */
  reply?: (text: string, spoken: boolean) => void;
  error?: (message: string) => void;
}

export interface VoiceSessionOptions {
  sessionId: string;
  stt: SpeechToText;
  tts: TextToSpeech;
  /** The same agent pipeline the text chat uses: same knowledge, context, permissions, confirmations. */
  ask: (text: string, signal: AbortSignal) => Promise<string>;
  language?: string;
  voice?: string;
  maxReconnectAttempts?: number;
  /** Longest single utterance accepted, in bytes. Protects the provider bill. */
  maxAudioBytes?: number;
  events?: VoiceEvents;
}

export const VOICE_DISCLOSURE = "This conversation uses speech. Your audio is sent to a speech service to be transcribed, and replies may be read aloud. You can switch to typing at any time.";

export class VoiceSession {
  state: VoiceState = "idle";
  /** Transcripts stored for the session, already redacted. Raw text never lands here. */
  readonly transcript: { role: "user" | "assistant"; text: string }[] = [];
  private turn = 0;
  private reconnects = 0;
  private abort: AbortController | null = null;

  constructor(private readonly o: VoiceSessionOptions) {}

  /** Reads the state without TypeScript assuming it is unchanged since an earlier check. */
  private current(): VoiceState {
    return this.state;
  }

  private go(to: VoiceState) {
    if (this.state === to) return;
    if (!ALLOWED[this.state].includes(to)) throw new Error(`Voice session cannot move from ${this.state} to ${to}`);
    this.state = to;
    this.o.events?.state?.(to);
  }

  start() {
    this.go("listening");
  }

  /** User spoke over the assistant (or the assistant is thinking): cancel in-flight work and listen. */
  interrupt() {
    if (this.state === "speaking" || this.state === "thinking") {
      this.abort?.abort();
      this.abort = null;
      this.go("listening");
    }
  }

  /** The audio connection dropped. Retries are bounded; after that the session continues as text. */
  connectionLost(): "reconnecting" | "text_only" {
    this.abort?.abort();
    this.reconnects++;
    if (this.reconnects > (this.o.maxReconnectAttempts ?? 3)) {
      this.go("text_only");
      this.o.events?.error?.("Voice is unavailable. You can keep going by typing.");
      return "text_only";
    }
    this.go("reconnecting");
    return "reconnecting";
  }

  connectionRestored() {
    if (this.state === "reconnecting") {
      this.reconnects = 0;
      this.go("listening");
    }
  }

  /** Switch to typing, or back to voice. */
  useTextOnly() {
    this.abort?.abort();
    this.go("text_only");
  }

  end() {
    this.abort?.abort();
    this.go("ended");
  }

  private meter(kind: UsageRecord["kind"], seconds: number) {
    if (seconds <= 0) return;
    this.o.events?.usage?.({ idempotencyKey: `${this.o.sessionId}:${this.turn}:${kind}`, sessionId: this.o.sessionId, kind, seconds: Math.round(seconds * 100) / 100 });
  }

  /** Handle one spoken utterance: transcribe, ask the agent, speak the answer. Returns the reply text. */
  async handleAudio(audio: Uint8Array): Promise<string | null> {
    if (this.state !== "listening") return null;
    if (audio.byteLength > (this.o.maxAudioBytes ?? 5_000_000)) {
      this.o.events?.error?.("That recording is too long. Please say it in a shorter piece.");
      return null;
    }
    this.turn++;
    const turn = this.turn;
    const ac = new AbortController();
    this.abort = ac;
    this.go("thinking");
    try {
      const heard = await this.o.stt.transcribe(audio, { ...(this.o.language ? { language: this.o.language } : {}), signal: ac.signal });
      if (turn !== this.turn || ac.signal.aborted) return null;
      this.meter("speech_to_text", heard.seconds);
      const text = heard.text.trim();
      if (!text) {
        this.go("listening");
        this.o.events?.error?.("I didn't catch that. Could you say it again?");
        return null;
      }
      this.transcript.push({ role: "user", text: redactText(text) });
      // The agent gets the original words: redaction is for what is stored, not for what is understood.
      const answer = await this.o.ask(text, ac.signal);
      if (turn !== this.turn || ac.signal.aborted) return null;
      this.transcript.push({ role: "assistant", text: redactText(answer) });
      if (this.current() !== "thinking") return null;
      try {
        const spoken = await this.o.tts.synthesize(answer, { ...(this.o.voice ? { voice: this.o.voice } : {}), ...(this.o.language ? { language: this.o.language } : {}), signal: ac.signal });
        if (turn !== this.turn || ac.signal.aborted) return null;
        this.meter("text_to_speech", spoken.seconds);
        this.go("speaking");
        this.o.events?.reply?.(answer, true);
        return answer;
      } catch (err) {
        if (ac.signal.aborted) return null;
        // Speech synthesis failed but the answer is fine: deliver it as text and say why.
        this.o.events?.error?.("I couldn't read that aloud, so here it is as text.");
        this.o.events?.reply?.(answer, false);
        this.go("listening");
        return answer;
      }
    } catch (err) {
      if (ac.signal.aborted) return null;
      this.o.events?.error?.(err instanceof Error ? err.message : "Voice processing failed");
      if (this.current() === "thinking") this.go("listening");
      return null;
    } finally {
      if (this.abort === ac) this.abort = null;
    }
  }

  /** Called when playback of the spoken reply finishes. */
  playbackFinished() {
    if (this.state === "speaking") this.go("listening");
  }
}

/** Total metered seconds by kind, for plan limits and cost reporting. */
export function totalSeconds(records: UsageRecord[]): Record<UsageRecord["kind"], number> {
  const seen = new Set<string>();
  const t = { speech_to_text: 0, text_to_speech: 0 };
  for (const r of records) {
    if (seen.has(r.idempotencyKey)) continue; // a retried event must not be counted twice
    seen.add(r.idempotencyKey);
    t[r.kind] += r.seconds;
  }
  return t;
}
