/**
 * Sensitive-data detection and redaction for recorded training material.
 *
 * Detection is pattern based and deliberately conservative. It will miss things: automated redaction
 * is a first pass, never proof that a recording is safe. Anything published outside the organization
 * must still be reviewed by a person. Callers get findings with a kind and a confidence so the review
 * UI can show what was matched and why.
 */

export type SensitiveKind =
  | "email"
  | "phone"
  | "payment_card"
  | "national_id"
  | "api_key"
  | "private_key"
  | "jwt"
  | "bearer_token"
  | "password_assignment"
  | "ip_address";

export interface Finding {
  kind: SensitiveKind;
  start: number;
  end: number;
  /** 0..1. Pattern-only matches are never 1. */
  confidence: number;
}

const luhn = (digits: string): boolean => {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
};

interface Rule {
  kind: SensitiveKind;
  pattern: RegExp;
  confidence: number;
  /** Return false to drop a match (for example a failed checksum). */
  accept?: (match: string) => boolean;
  /** Narrow the redacted span to a capture group. */
  group?: number;
}

const RULES: Rule[] = [
  { kind: "private_key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, confidence: 0.99 },
  { kind: "jwt", pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, confidence: 0.95 },
  { kind: "bearer_token", pattern: /\bBearer\s+([A-Za-z0-9._~+/=-]{16,})/gi, confidence: 0.9, group: 1 },
  {
    kind: "api_key",
    pattern: /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b|\bsk-[A-Za-z0-9_-]{20,}\b|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}\b|\bAIza[0-9A-Za-z_-]{30,}\b/g,
    confidence: 0.95,
  },
  {
    kind: "password_assignment",
    pattern: /\b(?:password|passwd|pwd|secret|token|api[_-]?key)\s*[:=]\s*["']?([^\s"',;]{4,})/gi,
    confidence: 0.8,
    group: 1,
    // Text that was already redacted must not match again, or a re-check would flag its own markers.
    accept: (m) => !/[:=]\s*["']?\[REDACTED:/.test(m),
  },
  { kind: "email", pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g, confidence: 0.95 },
  {
    kind: "payment_card",
    pattern: /\b(?:\d[ -]?){13,19}\b/g,
    confidence: 0.9,
    accept: (m) => {
      const digits = m.replace(/[ -]/g, "");
      return digits.length >= 13 && digits.length <= 19 && luhn(digits);
    },
  },
  { kind: "national_id", pattern: /\b\d{3}-\d{2}-\d{4}\b/g, confidence: 0.7 },
  { kind: "phone", pattern: /(?<![\w.])(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)|\d{2,4})[ .-]\d{3,4}[ .-]\d{3,4}(?![\w.])/g, confidence: 0.6 },
  { kind: "ip_address", pattern: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, confidence: 0.5 },
];

/** Finds sensitive spans. Overlaps are resolved in favour of the higher-confidence, then longer, match. */
export function detectSensitive(text: string): Finding[] {
  const found: Finding[] = [];
  for (const rule of RULES) {
    rule.pattern.lastIndex = 0;
    for (const m of text.matchAll(rule.pattern)) {
      if (m.index === undefined) continue;
      if (rule.accept && !rule.accept(m[0])) continue;
      let start = m.index;
      let end = m.index + m[0].length;
      if (rule.group !== undefined && m[rule.group]) {
        const offset = m[0].indexOf(m[rule.group]!);
        start = m.index + offset;
        end = start + m[rule.group]!.length;
      }
      found.push({ kind: rule.kind, start, end, confidence: rule.confidence });
    }
  }
  found.sort((a, b) => a.start - b.start || b.confidence - a.confidence || b.end - b.start - (a.end - a.start));
  const kept: Finding[] = [];
  for (const f of found) {
    const last = kept[kept.length - 1];
    if (last && f.start < last.end) {
      const lastBetter = last.confidence > f.confidence || (last.confidence === f.confidence && last.end - last.start >= f.end - f.start);
      if (lastBetter) {
        if (f.end > last.end) last.end = f.end;
        continue;
      }
      kept.pop();
    }
    kept.push(f);
  }
  return kept;
}

export function redactText(text: string, findings: Finding[] = detectSensitive(text)): string {
  let out = "";
  let cursor = 0;
  for (const f of [...findings].sort((a, b) => a.start - b.start)) {
    if (f.start < cursor) continue;
    out += text.slice(cursor, f.start) + `[REDACTED:${f.kind}]`;
    cursor = f.end;
  }
  return out + text.slice(cursor);
}

// ---------------------------------------------------------------------------------------------
// Frame regions
// ---------------------------------------------------------------------------------------------

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Seconds. Omit both for the whole clip. */
  from?: number;
  to?: number;
  reason: SensitiveKind | "manual" | "registered_element";
}

export interface OcrWord {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Seconds into the clip the frame was sampled. */
  at?: number;
}

/**
 * Turns OCR output into regions to cover. Words on one line are joined so a pattern that spans words
 * (a card number printed in groups, a phone number) can match; each matched span maps back to the
 * union of the words it overlaps.
 */
export function regionsFromOcr(words: OcrWord[], padding = 4): Region[] {
  const lines = new Map<string, OcrWord[]>();
  for (const w of words) {
    const key = `${w.at ?? 0}:${Math.round((w.y + w.height / 2) / Math.max(8, w.height))}`;
    const line = lines.get(key);
    if (line) line.push(w);
    else lines.set(key, [w]);
  }
  const regions: Region[] = [];
  for (const line of lines.values()) {
    line.sort((a, b) => a.x - b.x);
    let text = "";
    const spans: { word: OcrWord; start: number; end: number }[] = [];
    for (const w of line) {
      if (text) text += " ";
      spans.push({ word: w, start: text.length, end: text.length + w.text.length });
      text += w.text;
    }
    for (const f of detectSensitive(text)) {
      const hit = spans.filter((s) => s.start < f.end && s.end > f.start).map((s) => s.word);
      if (!hit.length) continue;
      const x1 = Math.min(...hit.map((w) => w.x));
      const y1 = Math.min(...hit.map((w) => w.y));
      const x2 = Math.max(...hit.map((w) => w.x + w.width));
      const y2 = Math.max(...hit.map((w) => w.y + w.height));
      const at = hit[0]!.at;
      regions.push({
        x: Math.max(0, x1 - padding),
        y: Math.max(0, y1 - padding),
        width: x2 - x1 + padding * 2,
        height: y2 - y1 + padding * 2,
        reason: f.kind,
        ...(at !== undefined ? { from: at, to: at + 1 } : {}),
      });
    }
  }
  return regions;
}

export function clampRegion(r: Region, frameWidth: number, frameHeight: number): Region | null {
  const x = Math.max(0, Math.floor(r.x));
  const y = Math.max(0, Math.floor(r.y));
  const width = Math.min(frameWidth - x, Math.ceil(r.width));
  const height = Math.min(frameHeight - y, Math.ceil(r.height));
  if (width <= 0 || height <= 0) return null;
  return { ...r, x, y, width, height };
}

/**
 * ffmpeg filter chain that paints solid boxes over the regions. A solid fill is used rather than a
 * blur because light blurs can be partially reversed. Returns null when there is nothing to cover.
 */
export function ffmpegRedactionFilter(regions: Region[], frameWidth: number, frameHeight: number): string | null {
  const boxes: string[] = [];
  for (const raw of regions) {
    const r = clampRegion(raw, frameWidth, frameHeight);
    if (!r) continue;
    const enable =
      r.from !== undefined && r.to !== undefined ? `:enable='between(t,${Number(r.from.toFixed(3))},${Number(r.to.toFixed(3))})'` : "";
    boxes.push(`drawbox=x=${r.x}:y=${r.y}:w=${r.width}:h=${r.height}:color=black@1:t=fill${enable}`);
  }
  return boxes.length ? boxes.join(",") : null;
}
