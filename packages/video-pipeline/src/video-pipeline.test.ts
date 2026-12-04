import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ffmpegRedactionFilter } from "../../redaction/src/index";
import {
  audioExtractPlan,
  chaptersMetadata,
  checkOutput,
  ffmpegAvailable,
  newJob,
  probe,
  processJob,
  retryDelayMs,
  run,
  thumbnailPlan,
  transcodePlan,
  transition,
  InvalidTransition,
} from "./index";

describe("job state machine", () => {
  it("allows the normal path and a retry, and refuses anything else", () => {
    let j = newJob("j1", "k1");
    j = transition(j, "queued");
    j = transition(j, "processing");
    j = transition(j, "queued", { error: "boom" }); // retry
    j = transition(j, "processing");
    j = transition(j, "completed");
    expect(j.progress).toBe(100);
    expect(() => transition(j, "processing")).toThrow(InvalidTransition);
    expect(() => transition(newJob("j2", "k2"), "completed")).toThrow(InvalidTransition);
  });

  it("backs off exponentially with a cap", () => {
    expect([1, 2, 3, 4].map((n) => retryDelayMs(n, 1000, 5000))).toEqual([1000, 2000, 4000, 5000]);
  });
});

describe("plans and validation (no ffmpeg needed)", () => {
  it("builds argument arrays, never a shell string", () => {
    const a = transcodePlan("in.webm", "out.mp4", { trim: { start: 1, end: 4 }, videoFilter: "drawbox=x=0:y=0:w=10:h=10:color=black@1:t=fill", maxHeight: 480 });
    expect(Array.isArray(a)).toBe(true);
    expect(a.join(" ")).toContain("-ss 1 -to 4");
    expect(a.join(" ")).toContain("drawbox=x=0:y=0:w=10:h=10");
    expect(a.join(" ")).toContain("min(480,ih)");
    expect(a.at(-1)).toBe("out.mp4");
    expect(thumbnailPlan("in.mp4", "t.jpg", 2)).toContain("t.jpg");
    expect(audioExtractPlan("in.mp4", "a.wav")).toContain("-vn");
  });

  it("escapes chapter titles", () => {
    expect(chaptersMetadata([{ title: "A=B; C", start: 0, end: 1.5 }])).toContain("title=A\\=B\\; C");
  });

  it("checkOutput reports every way a file can be wrong", () => {
    expect(checkOutput({ durationSeconds: 3, bytes: 100, video: { codec: "h264", width: 100, height: 100 }, subtitleTracks: 0, chapters: 0 }, { expectedDurationSeconds: 3 })).toEqual([]);
    expect(checkOutput({ durationSeconds: 0, bytes: 0, subtitleTracks: 0, chapters: 0 }, {})).toEqual(["no video stream", "file is empty", "duration 0s is too short"]);
    expect(checkOutput({ durationSeconds: 9, bytes: 10, video: { codec: "h264", width: 1, height: 2000 }, subtitleTracks: 0, chapters: 0 }, { expectedDurationSeconds: 3, maxHeight: 720 })).toHaveLength(2);
  });

  it("reports a missing binary as a spawn failure rather than hanging", async () => {
    await expect(run(["-version"], { binary: "definitely-not-a-real-binary", timeoutMs: 5000 })).rejects.toMatchObject({ code: "spawn" });
  });
});

// Real ffmpeg. In CI the binary is installed by the workflow and these must run; on a machine without
// it they are skipped and the skip is visible in the report.
const hasFfmpeg = await ffmpegAvailable();
if (process.env.CI && !hasFfmpeg) throw new Error("ffmpeg must be installed in CI so the video tests run");

describe.skipIf(!hasFfmpeg)("ffmpeg end to end (real files)", () => {
  const dir = join(process.cwd(), ".data", `video-test-${process.pid}`);
  const src = join(dir, "source.mp4");
  const W = 160;
  const H = 120;

  beforeAll(async () => {
    await mkdir(dir, { recursive: true });
    await run(["-hide_banner", "-y", "-f", "lavfi", "-i", `testsrc=size=${W}x${H}:rate=10:duration=3`, "-f", "lavfi", "-i", "sine=frequency=440:duration=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", src], { timeoutMs: 60_000 });
  }, 90_000);
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Runs for ten minutes of wall clock using almost no CPU or memory (`-re` reads at real time). */
  const slowJob = (out: string) => ["-hide_banner", "-y", "-re", "-f", "lavfi", "-i", "testsrc=size=160x120:rate=10:duration=600", "-c:v", "libx264", "-preset", "ultrafast", out];

  /** Mean brightness of a rectangle in the first frame, via a raw grayscale dump. */
  const meanBrightness = async (file: string, x: number, y: number, w: number, h: number): Promise<number> => {
    const raw = join(dir, `frame-${Math.random().toString(36).slice(2)}.gray`);
    await run(["-hide_banner", "-y", "-i", file, "-frames:v", "1", "-pix_fmt", "gray", "-f", "rawvideo", raw], { timeoutMs: 30_000 });
    const buf = await readFile(raw);
    let sum = 0;
    for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) sum += buf[row * W + col]!;
    return sum / (w * h);
  };

  it("transcodes, probes and validates a real output", async () => {
    const out = join(dir, "out.mp4");
    const job = await processJob({ job: newJob("t1", "t1"), args: transcodePlan(src, out, { maxHeight: 96 }), outputPath: out, expect: { expectedDurationSeconds: 3, durationToleranceSeconds: 0.6, maxHeight: 96 }, timeoutMs: 60_000, durationSeconds: 3 });
    expect(job.state).toBe("completed");
    expect(job.output!.durationSeconds).toBeGreaterThan(2.4);
    const info = await probe(out);
    expect(info.video).toMatchObject({ codec: "h264", height: 96 });
    expect(info.audio?.codec).toBe("aac");
  }, 90_000);

  it("trims to the requested window", async () => {
    const out = join(dir, "trim.mp4");
    const job = await processJob({ job: newJob("t2", "t2"), args: transcodePlan(src, out, { trim: { start: 1, end: 2 } }), outputPath: out, expect: { expectedDurationSeconds: 1, durationToleranceSeconds: 0.4 }, timeoutMs: 60_000 });
    expect(job.state).toBe("completed");
  }, 90_000);

  it("burns solid redaction boxes into the pixels", async () => {
    const region = { x: 10, y: 10, width: 60, height: 40, reason: "email" as const };
    const filter = ffmpegRedactionFilter([region], W, H)!;
    const out = join(dir, "redacted.mp4");
    const job = await processJob({ job: newJob("t3", "t3"), args: transcodePlan(src, out, { videoFilter: filter }), outputPath: out, expect: { expectedDurationSeconds: 3, durationToleranceSeconds: 0.6 }, timeoutMs: 60_000 });
    expect(job.state).toBe("completed");
    const before = await meanBrightness(src, 10, 10, 60, 40);
    const after = await meanBrightness(out, 12, 12, 56, 36); // stay inside the box, away from codec edge bleed
    expect(before).toBeGreaterThan(25); // the source really has content there
    expect(after).toBeLessThan(5); // and the output does not
  }, 90_000);

  it("extracts a thumbnail and mono audio", async () => {
    const thumb = join(dir, "thumb.jpg");
    await run(thumbnailPlan(src, thumb, 1), { timeoutMs: 30_000 });
    expect((await readFile(thumb)).length).toBeGreaterThan(200);
    const wav = join(dir, "a.wav");
    await run(audioExtractPlan(src, wav), { timeoutMs: 30_000 });
    expect((await probe(wav)).audio?.codec).toBe("pcm_s16le");
  }, 60_000);

  it("embeds a subtitle track and chapters", async () => {
    const vtt = join(dir, "c.vtt");
    await writeFile(vtt, "WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\nOpen Projects\n\n");
    const meta = join(dir, "chapters.txt");
    await writeFile(meta, chaptersMetadata([{ title: "Intro", start: 0, end: 1.5 }, { title: "Create", start: 1.5, end: 3 }]));
    const out = join(dir, "full.mp4");
    const job = await processJob({ job: newJob("t4", "t4"), args: transcodePlan(src, out, { subtitles: { path: vtt }, chaptersPath: meta }), outputPath: out, expect: { expectedDurationSeconds: 3, durationToleranceSeconds: 0.6 }, timeoutMs: 60_000 });
    expect(job.state).toBe("completed");
    const info = await probe(out);
    expect(info.subtitleTracks).toBe(1);
    expect(info.chapters).toBe(2);
  }, 90_000);

  it("marks a corrupt input failed after exhausting retries and cleans up", async () => {
    const bad = join(dir, "bad.mp4");
    await writeFile(bad, "this is not a video");
    const out = join(dir, "bad-out.mp4");
    const cleaned: string[] = [];
    const states: string[] = [];
    const job = await processJob({
      job: newJob("t5", "t5", 1),
      args: transcodePlan(bad, out),
      outputPath: out,
      expect: {},
      timeoutMs: 30_000,
      cleanup: async (p) => void cleaned.push(p),
      onUpdate: (j) => void states.push(j.state),
    });
    expect(job.state).toBe("failed");
    expect(job.error).toMatch(/exited/);
    expect(cleaned).toEqual([out]);
    expect(states).toEqual(["queued", "processing", "failed"]);
  }, 60_000);

  it("re-queues while attempts remain", async () => {
    const bad = join(dir, "bad2.mp4");
    await writeFile(bad, "nope");
    const job = await processJob({ job: newJob("t6", "t6", 3), args: transcodePlan(bad, join(dir, "x.mp4")), outputPath: join(dir, "x.mp4"), expect: {}, timeoutMs: 30_000 });
    expect(job.state).toBe("queued");
    expect(job.attempts).toBe(1);
  }, 60_000);

  it("cancels a running job", async () => {
    const ac = new AbortController();
    const out = join(dir, "cancel.mp4");
    const p = processJob({ job: newJob("t7", "t7"), args: slowJob(out), outputPath: out, expect: {}, timeoutMs: 120_000, signal: ac.signal });
    setTimeout(() => ac.abort(), 700);
    const job = await p;
    expect(job.state).toBe("cancelled");
  }, 60_000);

  it("kills a job that exceeds its timeout", async () => {
    const out = join(dir, "slow.mp4");
    const job = await processJob({ job: newJob("t8", "t8", 1), args: slowJob(out), outputPath: out, expect: {}, timeoutMs: 800 });
    expect(job.state).toBe("failed");
    expect(job.error).toMatch(/Timed out/);
  }, 60_000);

  it("returns a completed job untouched (idempotent)", async () => {
    const done = { ...newJob("t9", "t9"), state: "completed" as const, progress: 100 };
    expect(await processJob({ job: done, args: ["-version"], outputPath: "none", expect: {}, timeoutMs: 1000 })).toBe(done);
  });
});
