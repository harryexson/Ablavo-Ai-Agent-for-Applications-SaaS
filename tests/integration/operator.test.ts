import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type DatabaseHandle } from "../../packages/database/src/index";
import { buildApp } from "../../apps/api/src/app";
import { loadConfig } from "../../apps/api/src/config";

/** BIL-05: AI cost per customer is reported from recorded usage, and is "unknown" rather than zero when unpriced. */
const BOSS = "ops@platform.example";

async function setup(env: Record<string, string>) {
  const handle: DatabaseHandle = await createDatabase("memory://");
  const { app } = await buildApp(loadConfig({ NODE_ENV: "test", SUPERADMIN_EMAILS: BOSS, ...env }), handle.db);
  let n = 0;
  const call = async (method: string, url: string, auth: { cookie?: string; bearer?: string } = {}, body?: unknown) => {
    const res = await app.inject({
      method: method as "GET",
      url,
      payload: body === undefined ? undefined : JSON.stringify(body),
      headers: { "x-forwarded-for": `203.0.113.${++n}`, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(auth.cookie ? { cookie: auth.cookie } : {}), ...(auth.bearer ? { authorization: `Bearer ${auth.bearer}` } : {}) },
    });
    return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : null, cookie: res.headers["set-cookie"] ? String(res.headers["set-cookie"]).split(";")[0] : undefined };
  };
  const account = async (email: string) => {
    const s = await call("POST", "/v1/auth/signup", {}, { name: "U", email, password: "first-password-1" });
    await call("POST", "/v1/auth/verify-email", {}, { token: new URL(s.json.devVerificationUrl).searchParams.get("token") });
    return s.cookie!;
  };
  const boss = await account(BOSS);
  const dev = await account("dev@customer.example");
  const orgId = (await call("POST", "/v1/organizations", { cookie: dev }, { name: "Customer" })).json.id;
  const created = (await call("POST", `/v1/organizations/${orgId}/applications`, { cookie: dev }, { name: "App" })).json;
  const key = created.environments.find((e: { kind: string }) => e.kind === "development").secretKey;
  const token = (await call("POST", "/v1/agent/sessions", { bearer: key }, { user: { id: "u1" } })).json.token;
  await call("POST", "/v1/agent/messages", { bearer: token }, { message: "Hello there" });
  return { handle, app, call, boss, dev, orgId };
}

describe("operator cost report", () => {
  let t: Awaited<ReturnType<typeof setup>>;
  beforeAll(async () => {
    t = await setup({});
  });
  afterAll(async () => {
    await t.app.close();
    await t.handle.close();
  });

  it("is only for platform operators", async () => {
    expect((await t.call("GET", "/v1/admin/costs", { cookie: t.dev })).status).toBe(404);
  });

  it("reports usage per customer; the built-in engine costs nothing", async () => {
    const r = await t.call("GET", "/v1/admin/costs", { cookie: t.boss });
    expect(r.status).toBe(200);
    const row = r.json.data.find((x: { orgId: string }) => x.orgId === t.orgId);
    expect(row.messages).toBe(1);
    expect(row.inputTokens).toBeGreaterThan(0);
    expect(row.aiCostMicros).toBe(0);
    expect(row.listPriceCents).toBe(0);
  });

  it("says unknown, not zero, when a paid model has no price", async () => {
    await t.handle.db.execute("UPDATE messages SET provider = 'openai', model = 'some-model' WHERE role = 'assistant'" as never);
    const r = await t.call("GET", "/v1/admin/costs", { cookie: t.boss });
    expect(r.json.unpricedModels).toEqual(["some-model"]);
    expect(r.json.data.find((x: { orgId: string }) => x.orgId === t.orgId).aiCostMicros).toBeNull();
  });
});
