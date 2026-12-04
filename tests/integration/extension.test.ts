import { existsSync } from "node:fs";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs build script
import { buildExtension } from "../../scripts/build-extension.mjs";

// These checks cover what can be verified without a browser: the manifest's permission surface, the
// content script's refusal to read typed values, and that the built bundle really runs the sanitizer.
// Loading the extension in Chrome and recording a real tab has NOT been verified here.

const root = process.cwd();
const out = join(root, ".data", `extension-test-${process.pid}`);
let manifest: Record<string, unknown>;

beforeAll(async () => {
  await mkdir(out, { recursive: true });
  await buildExtension(out);
  manifest = JSON.parse(await readFile(join(out, "manifest.json"), "utf8"));
});
afterAll(async () => {
  await rm(out, { recursive: true, force: true });
});

describe("extension manifest", () => {
  it("is Manifest V3 with a module service worker", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.background).toEqual({ service_worker: "background.js", type: "module" });
  });

  it("requests only the permissions the recorder needs, and no site access", () => {
    expect([...(manifest.permissions as string[])].sort()).toEqual(["activeTab", "downloads", "offscreen", "scripting", "storage", "tabCapture"]);
    expect(manifest.host_permissions).toEqual([]);
    expect(manifest.optional_host_permissions).toEqual([]);
    expect(manifest).not.toHaveProperty("content_scripts"); // nothing runs until the user presses Start
    expect(JSON.stringify(manifest)).not.toMatch(/<all_urls>|\*:\/\/|"tabs"|"webRequest"|"cookies"|"history"/);
  });

  it("forbids remote code and eval", () => {
    const csp = (manifest.content_security_policy as { extension_pages: string }).extension_pages;
    expect(csp).toBe("script-src 'self'; object-src 'self'");
    expect(csp).not.toMatch(/unsafe-eval|unsafe-inline|https?:/);
  });
});

describe("built files", () => {
  it("contains every file the manifest and pages reference", () => {
    for (const f of ["background.js", "content.js", "offscreen.html", "offscreen.js", "popup.html", "popup.js", "vendor/recorder.js", "vendor/redaction.js"]) expect(existsSync(join(out, f)), f).toBe(true);
  });

  it("makes no network requests and loads no remote scripts", async () => {
    for (const f of ["background.js", "content.js", "offscreen.js", "popup.js", "popup.html", "offscreen.html"]) {
      const text = await readFile(join(out, f), "utf8");
      expect(text, f).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|eval\s*\(|new Function|src=["']https?:/);
    }
  });

  it("content script never reads what the user typed", async () => {
    const source = await readFile(join(out, "content.js"), "utf8");
    const text = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""); // the header comment names the forbidden properties
    // `.value`, `.checked`, `.files`, `.selectedOptions` and keystroke listeners are all off limits.
    expect(text).not.toMatch(/\.value\b|\.checked\b|\.files\b|\.selectedOptions\b|keydown|keyup|keypress|beforeinput/);
    expect(text).toContain("data-ablavo-sensitive");
    expect(text).toContain("Recording a workflow"); // visible indicator
  });

  it("export is refused when anything sensitive remains", async () => {
    const text = await readFile(join(out, "background.js"), "utf8");
    expect(text).toContain("assertNoSensitiveData");
    expect(text).toContain("Export blocked");
  });
});

describe("bundled sanitizer runs outside TypeScript", () => {
  it("drops values, strips query strings and redacts text using the built files", async () => {
    const mod = await import(pathToFileURL(join(out, "vendor/recorder.js")).href);
    const input = mod.sanitizeEvent({ type: "input", at: 1, target: { tag: "input", inputType: "password", label: "Password" }, value: "hunter2" });
    expect(JSON.stringify(input)).not.toContain("hunter2");
    expect(input.target.sensitive).toBe(true);
    expect(mod.sanitizeEvent({ type: "navigate", at: 0, url: "https://app.example.com/a?token=zzz" }).url).toBe("https://app.example.com/a");
    const click = mod.sanitizeEvent({ type: "click", at: 2, target: { tag: "button", label: "Email jane@example.com" } });
    expect(JSON.stringify(click)).not.toContain("jane@example.com");
    expect(mod.assertNoSensitiveData([click])).toEqual([]);
  });
});
