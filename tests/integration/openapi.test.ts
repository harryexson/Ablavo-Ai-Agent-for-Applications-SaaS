import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type DatabaseHandle } from "../../packages/database/src/index";
import { buildApp } from "../../apps/api/src/app";
import { loadConfig } from "../../apps/api/src/config";
import { openApiDocument, toOpenApiPath } from "../../apps/api/src/openapi";

/** DOC-01: the published API reference and the routes the server registers must be the same set. */
let handle: DatabaseHandle;
let app: Awaited<ReturnType<typeof buildApp>>["app"];
const config = loadConfig({ NODE_ENV: "test" });

beforeAll(async () => {
  handle = await createDatabase("memory://");
  ({ app } = await buildApp(config, handle.db));
  await app.ready();
});
afterAll(async () => {
  await app?.close();
  await handle?.close();
});

const isPublicApi = (url: string) => /^\/(v1\/|health$|ready$)/.test(url);

describe("API reference", () => {
  it("documents every registered route, and nothing that doesn't exist", () => {
    const registered = new Set(app.apiRoutes.filter((r) => isPublicApi(r.url)).map((r) => `${r.method} ${toOpenApiPath(r.url)}`));
    const documented = new Set(Object.entries(openApiDocument(config).paths).flatMap(([path, methods]) => Object.keys(methods).map((m) => `${m.toUpperCase()} ${path}`)));
    expect([...registered].filter((r) => !documented.has(r)), "registered but undocumented").toEqual([]);
    expect([...documented].filter((r) => !registered.has(r)), "documented but not registered").toEqual([]);
  });

  /** Routes that are meant to work without a session; every other dashboard or runtime route must refuse. */
  it("every route documented as needing authentication refuses an anonymous caller", async () => {
    const open: string[] = [];
    for (const [path, methods] of Object.entries(openApiDocument(config).paths)) {
      for (const [method, op] of Object.entries(methods) as [string, { security: unknown[] }][]) {
        if (!op.security.length) continue;
        const url = path.replace("{op}", path.includes("/subscription/") ? "cancel" : "complete").replace(/\{\w+\}/g, "missing");
        const r = await app.inject({ method: method.toUpperCase() as "GET", url, headers: { "x-forwarded-for": `192.0.2.${open.length}`, "content-type": "application/json" }, payload: "{}" });
        if (r.statusCode !== 401) open.push(`${method.toUpperCase()} ${path} → ${r.statusCode}`);
      }
    }
    expect(open).toEqual([]);
  });
});
