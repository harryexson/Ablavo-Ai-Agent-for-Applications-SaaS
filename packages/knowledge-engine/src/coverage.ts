import type { AppManifest } from "@ablavo/shared";

export interface CoverageItem {
  kind: "page" | "feature" | "control" | "action";
  id: string;
  label: string;
  /** True when the indexed documentation mentions the item by name. A mention is not proof it is explained well. */
  mentioned: boolean;
}

export interface CoverageReport {
  items: CoverageItem[];
  summary: { total: number; mentioned: number };
  /** Guide steps that point at a control the app map doesn't declare: the assistant can't highlight it. */
  unknownTargets: { source: string; step: string; uiTarget: string }[];
  hasManifest: boolean;
}

const normalize = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9\p{L}]+/gu, " ").trim()} `;
/** "Invite member button" also counts as mentioned when the docs say "Invite member". */
const variants = (label: string) => [label, label.replace(/\s+(button|link|toggle|field|page|menu|tab)$/i, "")];

export function coverageReport(input: {
  manifest: AppManifest | null;
  actions: { key: string; name: string }[];
  passages: string[];
  guides: { source: string; steps: { id: string; uiTarget?: string }[] }[];
}): CoverageReport {
  const text = input.passages.map(normalize).join("|");
  const mentioned = (label: string) => variants(label).some((v) => normalize(v).trim().length > 2 && text.includes(normalize(v)));
  const item = (kind: CoverageItem["kind"], id: string, label: string): CoverageItem => ({ kind, id, label, mentioned: mentioned(label) });
  const m = input.manifest;
  const items = [
    ...(m?.routes ?? []).map((r) => item("page", r.path, r.title)),
    ...(m?.features ?? []).map((f) => item("feature", f.id, f.name)),
    ...(m?.uiElements ?? []).map((e) => item("control", e.id, e.label)),
    ...input.actions.map((a) => item("action", a.key, a.name)),
  ];
  const declared = new Set((m?.uiElements ?? []).map((e) => e.id));
  const unknownTargets = input.guides.flatMap((g) => g.steps.filter((s) => s.uiTarget && !declared.has(s.uiTarget)).map((s) => ({ source: g.source, step: s.id, uiTarget: s.uiTarget! })));
  return { items, summary: { total: items.length, mentioned: items.filter((i) => i.mentioned).length }, unknownTargets, hasManifest: Boolean(m) };
}
