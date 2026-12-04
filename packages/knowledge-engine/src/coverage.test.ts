import { describe, expect, it } from "vitest";
import { manifestSchema } from "@ablavo/shared";
import { coverageReport } from "./coverage";

const manifest = manifestSchema.parse({
  version: "1",
  routes: [{ path: "/team", title: "Team" }, { path: "/billing", title: "Billing" }],
  uiElements: [{ id: "invite", label: "Invite member button", route: "/team" }],
});

describe("knowledge coverage", () => {
  const report = coverageReport({
    manifest,
    actions: [{ key: "a.export", name: "Export data" }],
    passages: ["Go to the Team page and click Invite member."],
    guides: [{ source: "Setup", steps: [{ id: "one", uiTarget: "invite" }, { id: "two", uiTarget: "ghost-button" }, { id: "three" }] }],
  });
  const state = Object.fromEntries(report.items.map((i) => [i.id, i.mentioned]));

  it("finds what the documentation mentions and what it doesn't", () => {
    expect(state).toEqual({ "/team": true, "/billing": false, invite: true, "a.export": false });
    expect(report.summary).toEqual({ total: 4, mentioned: 2 });
  });

  it("matches whole words only", () => {
    const r = coverageReport({ manifest, actions: [], passages: ["Our teammates love invoicebilling."], guides: [] });
    expect(r.summary.mentioned).toBe(0);
  });

  it("lists guide steps that target undeclared controls", () => {
    expect(report.unknownTargets).toEqual([{ source: "Setup", step: "two", uiTarget: "ghost-button" }]);
  });

  it("says when there is no app map", () => {
    expect(coverageReport({ manifest: null, actions: [], passages: [], guides: [] }).hasManifest).toBe(false);
  });
});
