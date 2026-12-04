import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type DatabaseHandle } from "../../packages/database/src/index";
import { buildApp } from "../../apps/api/src/app";
import { loadConfig } from "../../apps/api/src/config";

/** ONB-01 server-verified completion, and PRIV-03 end-user export and deletion. */
let handle: DatabaseHandle;
let app: Awaited<ReturnType<typeof buildApp>>["app"];

async function call(method: string, url: string, auth: { cookie?: string; bearer?: string } = {}, body?: unknown) {
  const res = await app.inject({
    method: method as "GET",
    url,
    payload: body === undefined ? undefined : JSON.stringify(body),
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(auth.cookie ? { cookie: auth.cookie } : {}), ...(auth.bearer ? { authorization: `Bearer ${auth.bearer}` } : {}) },
  });
  return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : null, cookie: res.headers["set-cookie"] ? String(res.headers["set-cookie"]).split(";")[0] : undefined };
}

let key: string;
let liveKey: string;
let planId: string;
let lessonId: string;
const session = async (id: string) => (await call("POST", "/v1/agent/sessions", { bearer: key }, { user: { id, email: `${id}@host.example` } })).json.token as string;
const stepState = async (token: string, step: string) => (await call("GET", "/v1/agent/onboarding", { bearer: token })).json.data[0].steps.find((s: { id: string }) => s.id === step).state;

beforeAll(async () => {
  handle = await createDatabase("memory://");
  ({ app } = await buildApp(loadConfig({ NODE_ENV: "test" }), handle.db));
  const s = await call("POST", "/v1/auth/signup", {}, { name: "D", email: "eu@example.com", password: "first-password-1" });
  await call("POST", "/v1/auth/verify-email", {}, { token: new URL(s.json.devVerificationUrl).searchParams.get("token") });
  const cookie = s.cookie!;
  const orgId = (await call("POST", "/v1/organizations", { cookie }, { name: "EU Co" })).json.id;
  const created = (await call("POST", `/v1/organizations/${orgId}/applications`, { cookie }, { name: "App" })).json;
  key = created.environments.find((e: { kind: string }) => e.kind === "development").secretKey;
  liveKey = created.environments.find((e: { kind: string }) => e.kind === "production").secretKey;
  planId = (
    await call("POST", `/v1/applications/${created.id}/onboarding/plans`, { cookie }, {
      status: "published",
      content: { name: "Pay", steps: [{ id: "verified", title: "Pay", completion: { type: "event", event: "invoice.paid", serverOnly: true } }, { id: "loose", title: "Look", completion: { type: "event", event: "page.seen" } }] },
    })
  ).json.id;
  lessonId = (await call("POST", `/v1/applications/${created.id}/training/lessons`, { cookie }, { status: "published", content: { title: "Billing", mode: "learn_by_doing", steps: [{ id: "pay", title: "Pay", expectEvent: "invoice.paid", serverOnly: true }] } })).json.id;
});
afterAll(async () => {
  await app?.close();
  await handle?.close();
});

describe("ONB-01 server-verified completion", () => {
  it("ignores a browser claim for a server-only step but honours it for an ordinary one", async () => {
    const token = await session("alice");
    await call("POST", `/v1/agent/training/${lessonId}/start`, { bearer: token }, {});
    await call("POST", "/v1/agent/events", { bearer: token }, { name: "invoice.paid" });
    await call("POST", "/v1/agent/events", { bearer: token }, { name: "page.seen" });
    expect(await stepState(token, "loose")).toBe("completed");
    expect(await stepState(token, "verified")).toBe("available");
    expect((await call("GET", "/v1/agent/training", { bearer: token })).json.history[0].completedSteps).toEqual([]);
    expect((await call("POST", `/v1/agent/onboarding/${planId}/steps/verified/complete`, { bearer: token }, {})).status).toBe(400);

    await call("POST", "/v1/events", { bearer: key }, { userId: "alice", event: "invoice.paid" });
    expect(await stepState(token, "verified")).toBe("completed");
    expect((await call("GET", "/v1/agent/training", { bearer: token })).json.history[0].completedSteps).toEqual(["pay"]);
  });
});

describe("PRIV-03 end-user data", () => {
  const count = async (table: string, where: string) => ((await handle.db.execute(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}` as never)) as unknown as { rows: { n: number }[] }).rows[0]!.n;

  it("exports and then deletes one user's data without touching another's", async () => {
    const bob = await session("bob");
    const carol = await session("carol");
    await call("POST", "/v1/agent/messages", { bearer: bob }, { message: "BOB-PRIVATE-QUESTION" });
    await call("POST", "/v1/agent/messages", { bearer: carol }, { message: "CAROL-QUESTION" });

    const exported = await call("GET", "/v1/end-users/bob", { bearer: key });
    expect(exported.status).toBe(200);
    expect(JSON.stringify(exported.json)).toContain("BOB-PRIVATE-QUESTION");
    expect(JSON.stringify(exported.json)).not.toContain("CAROL");
    expect(JSON.stringify(exported.json)).not.toContain("tokenHash");

    expect((await call("DELETE", "/v1/end-users/bob", { bearer: liveKey })).status).toBe(404); // wrong environment
    expect((await call("DELETE", "/v1/end-users/bob", { bearer: key })).status).toBe(200);
    expect(await count("messages", "content LIKE '%BOB-PRIVATE%'")).toBe(0);
    expect(await count("analytics_events", "properties::text LIKE '%BOB-PRIVATE%'")).toBe(0);
    expect(await count("end_users", "external_id = 'bob'")).toBe(0);
    expect(await count("messages", "content = 'CAROL-QUESTION'")).toBe(1);
    expect((await call("GET", "/v1/agent/bootstrap", { bearer: bob })).status).toBe(401);
    expect((await call("GET", "/v1/end-users/bob", { bearer: key })).status).toBe(404);
  });

  it("needs a secret key", async () => {
    expect((await call("GET", "/v1/end-users/carol", {})).status).toBe(401);
    expect((await call("DELETE", "/v1/end-users/carol", { bearer: await session("carol") })).status).toBe(401);
  });
});
