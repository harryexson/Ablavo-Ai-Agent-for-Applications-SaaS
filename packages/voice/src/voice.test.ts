import { describe, expect, it } from "vitest";
import { VOICE_DISCLOSURE, VoiceSession, totalSeconds, type SpeechToText, type TextToSpeech, type UsageRecord, type VoiceState } from "./index";

// All providers here are in-memory fakes. These tests prove the session logic; they say nothing about
// any real speech service.
const audio = new Uint8Array(100);
const stt = (text: string, seconds = 2): SpeechToText => ({ transcribe: async () => ({ text, seconds }) });
const tts = (seconds = 3, fail = false): TextToSpeech => ({
  synthesize: async () => {
    if (fail) throw new Error("tts down");
    return { audio: new Uint8Array(10), seconds };
  },
});
const make = (over: Partial<ConstructorParameters<typeof VoiceSession>[0]> = {}) => {
  const states: VoiceState[] = [];
  const usage: UsageRecord[] = [];
  const replies: { text: string; spoken: boolean }[] = [];
  const errors: string[] = [];
  const s = new VoiceSession({
    sessionId: "s1",
    stt: stt("How do I invite a teammate?"),
    tts: tts(),
    ask: async (q) => `Answer to: ${q}`,
    events: { state: (x) => states.push(x), usage: (u) => usage.push(u), reply: (text, spoken) => replies.push({ text, spoken }), error: (e) => errors.push(e) },
    ...over,
  });
  return { s, states, usage, replies, errors };
};

describe("VoiceSession", () => {
  it("runs a turn: listen, transcribe, ask the agent, speak, listen again", async () => {
    const { s, states, replies, usage } = make();
    s.start();
    expect(await s.handleAudio(audio)).toBe("Answer to: How do I invite a teammate?");
    expect(states).toEqual(["listening", "thinking", "speaking"]);
    expect(replies).toEqual([{ text: "Answer to: How do I invite a teammate?", spoken: true }]);
    expect(usage.map((u) => [u.kind, u.seconds])).toEqual([["speech_to_text", 2], ["text_to_speech", 3]]);
    s.playbackFinished();
    expect(s.state).toBe("listening");
  });

  it("stores redacted transcripts but gives the agent the original words", async () => {
    const asked: string[] = [];
    const { s } = make({ stt: stt("my email is jane@example.com"), ask: async (q) => (asked.push(q), "ok") });
    s.start();
    await s.handleAudio(audio);
    expect(asked).toEqual(["my email is jane@example.com"]);
    expect(JSON.stringify(s.transcript)).not.toContain("jane@example.com");
    expect(s.transcript[0]!.text).toContain("[REDACTED:email]");
  });

  it("an interruption cancels the reply that was being produced", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { s, replies } = make({ ask: async () => (await gate, "late answer") });
    s.start();
    const pending = s.handleAudio(audio);
    await Promise.resolve();
    await Promise.resolve();
    s.interrupt();
    release();
    expect(await pending).toBeNull();
    expect(replies).toEqual([]);
    expect(s.state).toBe("listening");
  });

  it("falls back to text when speech output fails, still delivering the answer", async () => {
    const { s, replies, errors } = make({ tts: tts(1, true) });
    s.start();
    expect(await s.handleAudio(audio)).toContain("Answer to");
    expect(replies).toEqual([{ text: "Answer to: How do I invite a teammate?", spoken: false }]);
    expect(errors[0]).toMatch(/as text/);
    expect(s.state).toBe("listening");
  });

  it("reconnects a bounded number of times, then continues as text-only", () => {
    const { s, errors } = make({ maxReconnectAttempts: 2 });
    s.start();
    expect(s.connectionLost()).toBe("reconnecting");
    s.connectionRestored();
    expect(s.state).toBe("listening");
    s.connectionLost();
    s.connectionLost(); // never restored: counter keeps growing
    expect(s.state).toBe("reconnecting");
    expect(s.connectionLost()).toBe("text_only");
    expect(errors.at(-1)).toMatch(/typing/);
    expect(s.state).toBe("text_only");
  });

  it("ignores audio when not listening and rejects oversized audio before calling the provider", async () => {
    let calls = 0;
    const { s, errors } = make({ stt: { transcribe: async () => (calls++, { text: "x", seconds: 1 }) }, maxAudioBytes: 50 });
    expect(await s.handleAudio(audio)).toBeNull(); // idle
    s.start();
    expect(await s.handleAudio(audio)).toBeNull(); // 100 > 50 bytes
    expect(calls).toBe(0);
    expect(errors[0]).toMatch(/too long/);
  });

  it("asks the user to repeat when nothing was heard and does not call the agent", async () => {
    let asked = 0;
    const { s, errors } = make({ stt: stt("   "), ask: async () => (asked++, "x") });
    s.start();
    expect(await s.handleAudio(audio)).toBeNull();
    expect(asked).toBe(0);
    expect(errors[0]).toMatch(/say it again/);
    expect(s.state).toBe("listening");
  });

  it("refuses impossible transitions", () => {
    const { s } = make();
    s.end();
    expect(() => s.start()).toThrow(/cannot move/);
  });

  it("exposes a plain-language recording disclosure", () => {
    expect(VOICE_DISCLOSURE).toMatch(/audio is sent/);
  });
});

describe("totalSeconds", () => {
  it("does not count a retried usage event twice", () => {
    const rec: UsageRecord = { idempotencyKey: "s1:1:speech_to_text", sessionId: "s1", kind: "speech_to_text", seconds: 4 };
    expect(totalSeconds([rec, rec, { ...rec, idempotencyKey: "s1:2:speech_to_text", seconds: 1.5 }, { idempotencyKey: "s1:2:text_to_speech", sessionId: "s1", kind: "text_to_speech", seconds: 2 }])).toEqual({ speech_to_text: 5.5, text_to_speech: 2 });
  });
});
