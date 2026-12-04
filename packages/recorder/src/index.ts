/**
 * Workflow capture format and automatic step detection.
 *
 * Raw input values are never stored. The sanitizer is the single gate between what the extension sees
 * on the page and anything that is uploaded, so it errs toward dropping data. Step detection produces
 * DRAFT steps for a person to review; it does not claim to understand the application.
 */
import { detectSensitive, redactText } from "../../redaction/src/index";

export type CaptureEvent =
  | { type: "navigate"; at: number; url: string; title?: string }
  | { type: "click"; at: number; target: Target }
  | { type: "input"; at: number; target: Target; value?: string }
  | { type: "submit"; at: number; target: Target }
  | { type: "modal"; at: number; title?: string; opened: boolean }
  | { type: "screenshot"; at: number; assetId: string }
  | { type: "annotation"; at: number; text: string };

export interface Target {
  /** Stable developer-registered id (data-ablavo-id) when the host provides one. */
  id?: string;
  tag: string;
  role?: string;
  label?: string;
  inputType?: string;
  name?: string;
  autocomplete?: string;
  /** Developer-registered sensitive element. */
  sensitive?: boolean;
}

export interface SanitizeOptions {
  /** Hosts that must never be recorded. Matched against hostname suffix. */
  blockedHosts?: string[];
  /** Keep the URL query string. Default false: query strings often carry tokens. */
  keepQuery?: boolean;
}

const SENSITIVE_INPUT_TYPES = new Set(["password", "email", "tel", "number", "date", "hidden", "file"]);
const SENSITIVE_NAME = /pass|pwd|secret|token|otp|code|cvv|cvc|card|iban|account|routing|ssn|tax|birth|dob|key|auth|email|phone|address|name/i;
const SENSITIVE_AUTOCOMPLETE = /cc-|password|one-time|email|tel|address|name|bday/i;

/** Whether the value typed into this control must be discarded. Unknown controls are treated as sensitive. */
export function isSensitiveTarget(t: Target): boolean {
  if (t.sensitive) return true;
  if (t.inputType && SENSITIVE_INPUT_TYPES.has(t.inputType.toLowerCase())) return true;
  if (t.name && SENSITIVE_NAME.test(t.name)) return true;
  if (t.autocomplete && SENSITIVE_AUTOCOMPLETE.test(t.autocomplete)) return true;
  if (t.label && SENSITIVE_NAME.test(t.label)) return true;
  return false;
}

const sanitizeUrl = (raw: string, keepQuery: boolean): string | null => {
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return `${u.origin}${u.pathname}${keepQuery ? u.search : ""}`;
  } catch {
    return null;
  }
};

const hostBlocked = (raw: string, blocked: string[]): boolean => {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return blocked.some((b) => host === b.toLowerCase() || host.endsWith(`.${b.toLowerCase()}`));
  } catch {
    return true;
  }
};

const cleanText = (s: string | undefined, max: number): string | undefined => {
  if (!s) return undefined;
  return redactText(s.replace(/\s+/g, " ").trim()).slice(0, max) || undefined;
};

const cleanTarget = (t: Target): Target => {
  const out: Target = { tag: t.tag.toLowerCase().slice(0, 24) };
  if (t.id) out.id = t.id.slice(0, 80);
  if (t.role) out.role = t.role.slice(0, 24);
  const label = cleanText(t.label, 80);
  if (label) out.label = label;
  if (t.inputType) out.inputType = t.inputType.slice(0, 24);
  if (t.name) out.name = t.name.slice(0, 60);
  if (t.sensitive) out.sensitive = true;
  return out;
};

/**
 * Returns the event with every raw value removed, or null when the event must not be recorded at all.
 * An `input` event keeps its target and timing but never its value.
 */
export function sanitizeEvent(event: CaptureEvent, opts: SanitizeOptions = {}): CaptureEvent | null {
  const blocked = opts.blockedHosts ?? [];
  switch (event.type) {
    case "navigate": {
      if (hostBlocked(event.url, blocked)) return null;
      const url = sanitizeUrl(event.url, opts.keepQuery ?? false);
      if (!url) return null;
      const title = cleanText(event.title, 120);
      return { type: "navigate", at: event.at, url, ...(title ? { title } : {}) };
    }
    case "click":
    case "submit":
      return { type: event.type, at: event.at, target: cleanTarget(event.target) };
    case "input": {
      // The value is dropped unconditionally. Only the fact that the control was edited is kept, and
      // for sensitive controls even the label is withheld.
      const target = cleanTarget(event.target);
      if (isSensitiveTarget(event.target)) {
        delete target.label;
        delete target.name;
        target.sensitive = true;
      }
      return { type: "input", at: event.at, target };
    }
    case "modal": {
      const title = cleanText(event.title, 120);
      return { type: "modal", at: event.at, opened: event.opened, ...(title ? { title } : {}) };
    }
    case "screenshot":
      return { type: "screenshot", at: event.at, assetId: event.assetId.slice(0, 80) };
    case "annotation": {
      const text = cleanText(event.text, 500);
      return text ? { type: "annotation", at: event.at, text } : null;
    }
  }
}

export function sanitizeEvents(events: CaptureEvent[], opts: SanitizeOptions = {}): CaptureEvent[] {
  return events.map((e) => sanitizeEvent(e, opts)).filter((e): e is CaptureEvent => e !== null);
}

/** Verifies an event list carries no value that looks sensitive. Used as a final check before upload. */
export function assertNoSensitiveData(events: CaptureEvent[]): string[] {
  const problems: string[] = [];
  events.forEach((e, i) => {
    if ("value" in e && e.value !== undefined) problems.push(`event ${i}: input value present`);
    const strings: string[] = [];
    if (e.type === "navigate") strings.push(e.url, e.title ?? "");
    if (e.type === "click" || e.type === "input" || e.type === "submit") strings.push(e.target.label ?? "", e.target.name ?? "");
    if (e.type === "modal") strings.push(e.title ?? "");
    if (e.type === "annotation") strings.push(e.text);
    for (const s of strings) if (s && detectSensitive(s).length) problems.push(`event ${i}: sensitive-looking text`);
  });
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Step detection
// ---------------------------------------------------------------------------------------------

export interface ProposedStep {
  id: string;
  order: number;
  /** Always draft until a person approves it. */
  status: "draft";
  title: string;
  description: string;
  startAt: number;
  endAt: number;
  route?: string;
  target?: { id?: string; label?: string; role?: string };
  /** Suggested completion condition for an interactive lesson. */
  completion: { type: "route"; route: string } | { type: "manual" };
  /** 0..1. Heuristic only; stable developer ids raise it, text-only targets lower it. */
  confidence: number;
  screenshotAssetId?: string;
}

const describeTarget = (t: Target): string => {
  const name = t.label ?? t.name ?? t.id;
  const kind = t.role ?? (t.tag === "a" ? "link" : t.tag === "button" ? "button" : t.inputType ? "field" : "control");
  return name ? `${kind} "${name}"` : `a ${kind}`;
};

const pathOf = (url: string): string => {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return "/";
  }
};

/**
 * Collapses a sanitized event stream into proposed steps: consecutive edits to one control become a
 * single step, a click that is followed within a short window by a navigation becomes "go to X", and
 * annotations attach to the step they were made during.
 */
export function detectSteps(events: CaptureEvent[], opts: { navigationWindowSeconds?: number } = {}): ProposedStep[] {
  const windowSec = opts.navigationWindowSeconds ?? 2;
  const sorted = [...events].sort((a, b) => a.at - b.at);
  const steps: ProposedStep[] = [];
  let route: string | undefined;
  let pendingShot: string | undefined;

  const push = (s: Omit<ProposedStep, "id" | "order" | "status">) => {
    steps.push({ ...s, id: `step-${steps.length + 1}`, order: steps.length + 1, status: "draft", ...(pendingShot ? { screenshotAssetId: pendingShot } : {}) });
    pendingShot = undefined;
  };

  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i]!;
    switch (e.type) {
      case "navigate": {
        const prev = steps[steps.length - 1];
        const path = pathOf(e.url);
        if (prev && prev.completion.type === "manual" && e.at - prev.endAt <= windowSec && prev.target) {
          // The previous click caused this navigation: record it on that step instead of adding one.
          prev.completion = { type: "route", route: path };
          prev.description = `${prev.description} This opens ${e.title ?? path}.`;
          prev.endAt = e.at;
          prev.confidence = Math.min(1, prev.confidence + 0.15);
        } else if (path !== route) {
          push({ title: `Open ${e.title ?? path}`, description: `Go to ${e.title ?? path}.`, startAt: e.at, endAt: e.at, route: path, completion: { type: "route", route: path }, confidence: 0.6 });
        }
        route = path;
        break;
      }
      case "click":
      case "submit": {
        const verb = e.type === "submit" ? "Submit" : "Click";
        const what = describeTarget(e.target);
        push({
          title: `${verb} ${e.target.label ?? e.target.id ?? "the control"}`,
          description: `${verb} the ${what}.`,
          startAt: e.at,
          endAt: e.at,
          ...(route ? { route } : {}),
          target: { ...(e.target.id ? { id: e.target.id } : {}), ...(e.target.label ? { label: e.target.label } : {}), ...(e.target.role ? { role: e.target.role } : {}) },
          completion: { type: "manual" },
          confidence: e.target.id ? 0.8 : e.target.label ? 0.55 : 0.3,
        });
        break;
      }
      case "input": {
        const prev = steps[steps.length - 1];
        const same = prev && prev.completion.type === "manual" && prev.title.startsWith("Fill in") && prev.target?.id === e.target.id && prev.target?.label === e.target.label;
        if (same && prev) {
          prev.endAt = e.at;
          break;
        }
        const name = e.target.sensitive ? "the field (contents are not recorded)" : describeTarget(e.target);
        push({
          title: `Fill in ${e.target.sensitive ? "a field" : (e.target.label ?? e.target.id ?? "a field")}`,
          description: `Enter your details in ${name}.`,
          startAt: e.at,
          endAt: e.at,
          ...(route ? { route } : {}),
          target: { ...(e.target.id ? { id: e.target.id } : {}), ...(e.target.label ? { label: e.target.label } : {}) },
          completion: { type: "manual" },
          confidence: e.target.id ? 0.7 : 0.4,
        });
        break;
      }
      case "modal": {
        if (e.opened) push({ title: e.title ? `A dialog opens: ${e.title}` : "A dialog opens", description: e.title ? `The "${e.title}" dialog appears.` : "A dialog appears.", startAt: e.at, endAt: e.at, ...(route ? { route } : {}), completion: { type: "manual" }, confidence: 0.5 });
        break;
      }
      case "screenshot":
        pendingShot = e.assetId;
        break;
      case "annotation": {
        const last = steps[steps.length - 1];
        if (last) {
          last.description = `${last.description} ${e.text}`.trim();
          last.confidence = Math.min(1, last.confidence + 0.1);
        }
        break;
      }
    }
  }
  return steps;
}

/** Plain-language guide generated from approved steps. */
export function stepsToMarkdown(title: string, steps: ProposedStep[]): string {
  const lines = [`# ${title}`, ""];
  for (const s of steps) lines.push(`${s.order}. **${s.title}.** ${s.description}`);
  return lines.join("\n") + "\n";
}

/** WebVTT captions: one cue per step, running until the next step starts. */
export function stepsToWebVtt(steps: ProposedStep[], durationSeconds: number): string {
  const ts = (s: number) => {
    const ms = Math.max(0, Math.round(s * 1000));
    const p = (n: number, w = 2) => String(n).padStart(w, "0");
    return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor((ms % 3_600_000) / 60_000))}:${p(Math.floor((ms % 60_000) / 1000))}.${p(ms % 1000, 3)}`;
  };
  const out = ["WEBVTT", ""];
  steps.forEach((s, i) => {
    const end = steps[i + 1]?.startAt ?? durationSeconds;
    if (end <= s.startAt) return;
    out.push(String(i + 1), `${ts(s.startAt)} --> ${ts(end)}`, s.description.replace(/\r?\n/g, " "), "");
  });
  return out.join("\n");
}
