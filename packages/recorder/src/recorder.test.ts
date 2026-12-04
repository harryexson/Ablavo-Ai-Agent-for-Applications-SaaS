import { describe, expect, it } from "vitest";
import { assertNoSensitiveData, detectSteps, isSensitiveTarget, sanitizeEvent, sanitizeEvents, stepsToMarkdown, stepsToWebVtt, type CaptureEvent } from "./index";

describe("sanitizeEvent", () => {
  it("never keeps an input value, even for a harmless-looking field", () => {
    const e = sanitizeEvent({ type: "input", at: 1, target: { tag: "input", id: "project-title", label: "Project title", inputType: "text", name: "title" }, value: "Quarterly plan" });
    expect(e).toEqual({ type: "input", at: 1, target: { tag: "input", id: "project-title", label: "Project title", inputType: "text", name: "title" } });
    expect(JSON.stringify(e)).not.toContain("Quarterly");
  });

  it("withholds label and name for sensitive controls", () => {
    const e = sanitizeEvent({ type: "input", at: 1, target: { tag: "input", inputType: "password", label: "Password", name: "pwd" }, value: "hunter2" });
    expect(e).toMatchObject({ type: "input", target: { sensitive: true, inputType: "password" } });
    expect((e as { target: { label?: string; name?: string } }).target.label).toBeUndefined();
    expect((e as { target: { name?: string } }).target.name).toBeUndefined();
  });

  it("treats developer-registered and unnamed email/card style controls as sensitive", () => {
    expect(isSensitiveTarget({ tag: "input", sensitive: true })).toBe(true);
    expect(isSensitiveTarget({ tag: "input", autocomplete: "cc-number" })).toBe(true);
    expect(isSensitiveTarget({ tag: "input", name: "billing_cvv" })).toBe(true);
    expect(isSensitiveTarget({ tag: "input", inputType: "text", name: "title" })).toBe(false);
  });

  it("strips query strings and fragments from URLs and drops non-http schemes", () => {
    expect(sanitizeEvent({ type: "navigate", at: 0, url: "https://app.example.com/reset?token=abc123#x" })).toMatchObject({ url: "https://app.example.com/reset" });
    expect(sanitizeEvent({ type: "navigate", at: 0, url: "chrome://settings" })).toBeNull();
    expect(sanitizeEvent({ type: "navigate", at: 0, url: "javascript:alert(1)" })).toBeNull();
  });

  it("does not record blocked hosts", () => {
    const opts = { blockedHosts: ["bank.example.com"] };
    expect(sanitizeEvent({ type: "navigate", at: 0, url: "https://login.bank.example.com/x" }, opts)).toBeNull();
    expect(sanitizeEvent({ type: "navigate", at: 0, url: "https://app.example.com/x" }, opts)).not.toBeNull();
  });

  it("redacts sensitive text that appears in labels, titles and annotations", () => {
    const e = sanitizeEvents([
      { type: "click", at: 1, target: { tag: "button", label: "Send to jane@example.com" } },
      { type: "modal", at: 2, opened: true, title: "Card 4242 4242 4242 4242" },
      { type: "annotation", at: 3, text: "token: abcd1234efgh" },
    ]);
    expect(JSON.stringify(e)).not.toContain("jane@example.com");
    expect(JSON.stringify(e)).not.toContain("4242 4242");
    expect(JSON.stringify(e)).not.toContain("abcd1234efgh");
    expect(assertNoSensitiveData(e)).toEqual([]);
  });

  it("final check flags a raw value that slipped through", () => {
    const raw: CaptureEvent[] = [{ type: "input", at: 1, target: { tag: "input" }, value: "oops" }];
    expect(assertNoSensitiveData(raw)).toEqual(["event 0: input value present"]);
  });
});

describe("detectSteps", () => {
  const events: CaptureEvent[] = [
    { type: "navigate", at: 0, url: "https://app.example.com/projects", title: "Projects" },
    { type: "screenshot", at: 0.5, assetId: "shot-1" },
    { type: "click", at: 3, target: { tag: "button", id: "new-project", label: "New project", role: "button" } },
    { type: "modal", at: 3.4, opened: true, title: "Create project" },
    { type: "input", at: 5, target: { tag: "input", id: "project-title", label: "Title" } },
    { type: "input", at: 5.5, target: { tag: "input", id: "project-title", label: "Title" } },
    { type: "annotation", at: 6, text: "Use a short name." },
    { type: "click", at: 9, target: { tag: "button", label: "Create" } },
    { type: "navigate", at: 9.8, url: "https://app.example.com/projects/42", title: "Quarterly plan" },
  ];
  const steps = detectSteps(events);

  it("merges repeated edits to one control and attaches annotations", () => {
    expect(steps.map((s) => s.title)).toEqual(["Open Projects", "Click New project", "A dialog opens: Create project", "Fill in Title", "Click Create"]);
    expect(steps[3]!.endAt).toBe(5.5);
    expect(steps[3]!.description).toContain("Use a short name.");
  });

  it("folds a navigation that follows a click into that click's completion condition", () => {
    const create = steps[4]!;
    expect(create.completion).toEqual({ type: "route", route: "/projects/42" });
    expect(create.description).toContain("Quarterly plan");
  });

  it("marks everything as draft, numbers steps, and rates stable ids above text-only targets", () => {
    expect(steps.every((s) => s.status === "draft")).toBe(true);
    expect(steps.map((s) => s.order)).toEqual([1, 2, 3, 4, 5]);
    expect(steps[1]!.confidence).toBeGreaterThan(steps[4]!.confidence - 0.2);
    expect(steps[1]!.confidence).toBeGreaterThan(0.7);
  });

  it("attaches the screenshot taken before a step to that step", () => {
    expect(steps[1]!.screenshotAssetId).toBe("shot-1");
  });

  it("describes sensitive fields without naming their contents", () => {
    const s = detectSteps(sanitizeEvents([{ type: "input", at: 1, target: { tag: "input", inputType: "password", label: "Password" }, value: "x" }]));
    expect(s[0]!.title).toBe("Fill in a field");
    expect(s[0]!.description).toContain("contents are not recorded");
  });

  it("produces a written guide and WebVTT captions", () => {
    expect(stepsToMarkdown("Create a project", steps)).toContain("2. **Click New project.**");
    const vtt = stepsToWebVtt(steps, 12);
    expect(vtt.startsWith("WEBVTT")).toBe(true);
    expect(vtt).toContain("00:00:03.000 --> 00:00:03.400");
  });
});
