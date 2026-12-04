/**
 * Video processing: a job state machine, ffmpeg command plans, a runner with timeout and
 * cancellation, and output validation through ffprobe.
 *
 * A job is only `completed` after its output file has been probed and checked. Being queued, or the
 * process exiting zero, is not enough.
 */
import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";

// ---------------------------------------------------------------------------------------------
// Job state machine
// ---------------------------------------------------------------------------------------------

export type JobState = "uploaded" | "queued" | "processing" | "completed" | "failed" | "cancelled";

const TRANSITIONS: Record<JobState, JobState[]> = {
  uploaded: ["queued", "cancelled"],
  queued: ["processing", "cancelled"],
  processing: ["completed", "failed", "cancelled", "queued"], // queued again = retry
  completed: [],
  failed: ["queued"], // manual retry
  cancelled: [],
};

export const isTerminal = (s: JobState) => s === "completed" || s === "cancelled";

export interface VideoJob {
  id: string;
  /** Same key, same work: submitting twice must not process twice. */
  idempotencyKey: string;
  state: JobState;
  attempts: number;
  maxAttempts: number;
  /** 0..100. */
  progress: number;
  error?: string;
  output?: { path: string; durationSeconds: number; bytes: number };
}

export class InvalidTransition extends Error {
  constructor(from: JobState, to: JobState) {
    super(`Cannot move a video job from ${from} to ${to}`);
  }
}

export function transition(job: VideoJob, to: JobState, patch: Partial<VideoJob> = {}): VideoJob {
  if (!TRANSITIONS[job.state].includes(to)) throw new InvalidTransition(job.state, to);
  return { ...job, ...patch, state: to, ...(to === "completed" ? { progress: 100 } : {}) };
}

export const newJob = (id: string, idempotencyKey: string, maxAttempts = 3): VideoJob => ({ id, idempotencyKey, state: "uploaded", attempts: 0, maxAttempts, progress: 0 });

/** Exponential backoff with a cap. Jitter is left to the caller so this stays deterministic. */
export function retryDelayMs(attempt: number, baseMs = 2_000, capMs = 60_000): number {
  return Math.min(capMs, baseMs * 2 ** Math.max(0, attempt - 1));
}

// ---------------------------------------------------------------------------------------------
// ffmpeg plans (pure: they return argument arrays and never touch a shell)
// ---------------------------------------------------------------------------------------------

export interface TranscodeOptions {
  maxHeight?: number;
  /** Constant rate factor, 18 (best) to 35. */
  crf?: number;
  trim?: { start: number; end: number };
  /** Filter chain applied before scaling, for example redaction boxes. */
  videoFilter?: string | null;
  /** Soft subtitle track (WebVTT). */
  subtitles?: { path: string; language?: string };
  /** Chapter metadata file (ffmetadata). */
  chaptersPath?: string;
}

const common = ["-hide_banner", "-nostdin", "-y", "-progress", "pipe:1", "-nostats"];

export function transcodePlan(input: string, output: string, o: TranscodeOptions = {}): string[] {
  const args = [...common];
  if (o.trim) args.push("-ss", String(o.trim.start), "-to", String(o.trim.end));
  args.push("-i", input);
  if (o.subtitles) args.push("-i", o.subtitles.path);
  if (o.chaptersPath) args.push("-i", o.chaptersPath);
  const maxH = o.maxHeight ?? 720;
  const filters = [...(o.videoFilter ? [o.videoFilter] : []), `scale=-2:'min(${maxH},ih)'`];
  args.push("-vf", filters.join(","));
  args.push("-map", "0:v:0", "-map", "0:a?");
  if (o.subtitles) args.push("-map", "1:0");
  if (o.chaptersPath) args.push("-map_metadata", o.subtitles ? "2" : "1");
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", String(o.crf ?? 26), "-pix_fmt", "yuv420p");
  args.push("-c:a", "aac", "-b:a", "96k");
  if (o.subtitles) args.push("-c:s", "mov_text", "-metadata:s:s:0", `language=${o.subtitles.language ?? "eng"}`);
  args.push("-movflags", "+faststart", output);
  return args;
}

export const thumbnailPlan = (input: string, output: string, atSeconds = 1): string[] => [...common, "-ss", String(atSeconds), "-i", input, "-frames:v", "1", "-vf", "scale=-2:360", output];

export const audioExtractPlan = (input: string, output: string): string[] => [...common, "-i", input, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", output];

/** ffmetadata text for chapter markers. Times are seconds. */
export function chaptersMetadata(chapters: { title: string; start: number; end: number }[]): string {
  const esc = (s: string) => s.replace(/[=;#\\\n]/g, (c) => `\\${c}`);
  const lines = [";FFMETADATA1"];
  for (const c of chapters) lines.push("[CHAPTER]", "TIMEBASE=1/1000", `START=${Math.round(c.start * 1000)}`, `END=${Math.round(c.end * 1000)}`, `title=${esc(c.title)}`);
  return lines.join("\n") + "\n";
}

// ---------------------------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------------------------

export class FfmpegError extends Error {
  constructor(
    message: string,
    readonly code: "timeout" | "cancelled" | "exit" | "spawn",
    readonly stderr = "",
  ) {
    super(message);
  }
}

export interface RunOptions {
  binary?: string;
  timeoutMs: number;
  signal?: AbortSignal;
  /** Total clip length in seconds, to turn ffmpeg's out_time into a percentage. */
  durationSeconds?: number;
  onProgress?: (percent: number) => void;
}

/** Runs ffmpeg or ffprobe without a shell. Kills the process on timeout or cancellation. */
export function run(args: string[], o: RunOptions): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (o.signal?.aborted) return reject(new FfmpegError("Cancelled before start", "cancelled"));
    const child = spawn(o.binary ?? "ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      o.signal?.removeEventListener("abort", onAbort);
      fn();
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(() => reject(new FfmpegError(`Timed out after ${o.timeoutMs}ms`, "timeout", stderr.slice(-2000))));
    }, o.timeoutMs);
    const onAbort = () => {
      child.kill("SIGKILL");
      finish(() => reject(new FfmpegError("Cancelled", "cancelled", stderr.slice(-2000))));
    };
    o.signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout.on("data", (b: Buffer) => {
      const text = b.toString();
      stdout += text;
      if (stdout.length > 200_000) stdout = stdout.slice(-100_000);
      if (o.onProgress && o.durationSeconds) {
        const m = [...text.matchAll(/out_time_us=(\d+)/g)].pop();
        if (m) o.onProgress(Math.min(99, Math.round((Number(m[1]) / 1_000_000 / o.durationSeconds) * 100)));
      }
    });
    child.stderr.on("data", (b: Buffer) => {
      stderr += b.toString();
      if (stderr.length > 50_000) stderr = stderr.slice(-25_000);
    });
    child.on("error", (err) => finish(() => reject(new FfmpegError(`Could not start ${o.binary ?? "ffmpeg"}: ${err.message}`, "spawn"))));
    child.on("close", (code) => finish(() => (code === 0 ? resolve({ stdout, stderr }) : reject(new FfmpegError(`ffmpeg exited with code ${code}`, "exit", stderr.slice(-2000))))));
  });
}

export async function ffmpegAvailable(binary = "ffmpeg"): Promise<boolean> {
  try {
    await run(["-version"], { binary, timeoutMs: 10_000 });
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------------
// Output validation
// ---------------------------------------------------------------------------------------------

export interface MediaInfo {
  durationSeconds: number;
  bytes: number;
  video?: { codec: string; width: number; height: number };
  audio?: { codec: string };
  subtitleTracks: number;
  chapters: number;
}

export async function probe(path: string, ffprobe = "ffprobe"): Promise<MediaInfo> {
  const { stdout } = await run(["-v", "error", "-print_format", "json", "-show_format", "-show_streams", "-show_chapters", path], { binary: ffprobe, timeoutMs: 30_000 });
  const j = JSON.parse(stdout) as { format?: { duration?: string; size?: string }; streams?: { codec_type: string; codec_name: string; width?: number; height?: number }[]; chapters?: unknown[] };
  const streams = j.streams ?? [];
  const v = streams.find((s) => s.codec_type === "video");
  const a = streams.find((s) => s.codec_type === "audio");
  const bytes = j.format?.size ? Number(j.format.size) : (await stat(path)).size;
  return {
    durationSeconds: Number(j.format?.duration ?? 0),
    bytes,
    ...(v ? { video: { codec: v.codec_name, width: v.width ?? 0, height: v.height ?? 0 } } : {}),
    ...(a ? { audio: { codec: a.codec_name } } : {}),
    subtitleTracks: streams.filter((s) => s.codec_type === "subtitle").length,
    chapters: j.chapters?.length ?? 0,
  };
}

export interface Expectation {
  video?: boolean;
  minDurationSeconds?: number;
  /** Allowed difference between the expected and actual duration, in seconds. */
  expectedDurationSeconds?: number;
  durationToleranceSeconds?: number;
  maxHeight?: number;
  minBytes?: number;
}

/** Returns a list of problems; an empty list means the file matches what the job promised. */
export function checkOutput(info: MediaInfo, e: Expectation): string[] {
  const problems: string[] = [];
  if (e.video !== false && !info.video) problems.push("no video stream");
  if (info.bytes < (e.minBytes ?? 1)) problems.push("file is empty");
  if (info.durationSeconds < (e.minDurationSeconds ?? 0.1)) problems.push(`duration ${info.durationSeconds}s is too short`);
  if (e.expectedDurationSeconds !== undefined && Math.abs(info.durationSeconds - e.expectedDurationSeconds) > (e.durationToleranceSeconds ?? 0.5)) {
    problems.push(`duration ${info.durationSeconds}s differs from expected ${e.expectedDurationSeconds}s`);
  }
  if (e.maxHeight !== undefined && info.video && info.video.height > e.maxHeight) problems.push(`height ${info.video.height} exceeds ${e.maxHeight}`);
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Job runner
// ---------------------------------------------------------------------------------------------

export interface RunJobOptions {
  job: VideoJob;
  args: string[];
  outputPath: string;
  expect: Expectation;
  timeoutMs: number;
  signal?: AbortSignal;
  durationSeconds?: number;
  onUpdate?: (job: VideoJob) => void;
  /** Called on a failed attempt so the worker can remove partial output. */
  cleanup?: (path: string) => Promise<void>;
  binary?: string;
  ffprobe?: string;
}

/**
 * Runs one attempt. Completed jobs are returned untouched (idempotent). A failure either re-queues the
 * job, when attempts remain and the failure is not a cancellation, or marks it failed.
 */
export async function processJob(o: RunJobOptions): Promise<VideoJob> {
  let job = o.job;
  if (isTerminal(job.state)) return job;
  const emit = (j: VideoJob) => {
    job = j;
    o.onUpdate?.(j);
  };
  if (job.state === "uploaded") emit(transition(job, "queued"));
  if (job.state === "failed") emit(transition(job, "queued", { error: undefined as unknown as string }));
  emit(transition(job, "processing", { attempts: job.attempts + 1, progress: 0 }));
  try {
    await run(o.args, {
      timeoutMs: o.timeoutMs,
      ...(o.signal ? { signal: o.signal } : {}),
      ...(o.binary ? { binary: o.binary } : {}),
      ...(o.durationSeconds ? { durationSeconds: o.durationSeconds } : {}),
      onProgress: (p) => emit({ ...job, progress: p }),
    });
    const info = await probe(o.outputPath, o.ffprobe);
    const problems = checkOutput(info, o.expect);
    if (problems.length) throw new FfmpegError(`Output failed validation: ${problems.join("; ")}`, "exit");
    emit(transition(job, "completed", { output: { path: o.outputPath, durationSeconds: info.durationSeconds, bytes: info.bytes } }));
  } catch (err) {
    await o.cleanup?.(o.outputPath).catch(() => undefined);
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof FfmpegError && err.code === "cancelled") emit(transition(job, "cancelled", { error: message }));
    else if (job.attempts < job.maxAttempts && !(err instanceof FfmpegError && err.code === "spawn")) emit(transition(job, "queued", { error: message }));
    else emit(transition(job, "failed", { error: message }));
  }
  return job;
}
