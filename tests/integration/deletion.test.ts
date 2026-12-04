import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type DatabaseHandle } from "../../packages/database/src/index";
import { buildApp } from "../../apps/api/src/app";
import { loadConfig } from "../../apps/api/src/config";

/** PRIV-02: deleting an application or a workspace removes the customer data under it. */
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

/** Tables that hold a workspace's content or its end users' data (audit, billing and usage records are kept). */
const BY_APP = ["environments", "agents", "customer_tenants", "end_users", "agent_sessions", "conversations", "messages", "knowledge_sources", "knowledge_documents", "knowledge_chunks", "manifests", "onboarding_plans", "training_lessons", "actions", "action_executions", "analytics_events"];

async function remaining(column: "org_id" | "app_id", id: string, tables: string[]) {
  const left: string[] = [];
  for (const table of tables) {
    const r = (await handle.db.execute(`SELECT count(*)::int AS n FROM ${table} WHERE ${column} = '${id}'` as never)) as unknown as { rows: { n: number }[] };
    if (r.rows[0]!.n > 0) left.push(table);
  }
  return left;
}

let cookie: string;
let orgId: string;

async function populatedApp(name: string) {
  const created = (await call("POST", `/v1/organizations/${orgId}/applications`, { cookie }, { name })).json;
  await call("POST", `/v1/applications/${created.id}/knowledge/sources`, { cookie }, { type: "markdown", name: "Docs", content: "# Help\nOpen Settings to change your name." });
  const key = created.environments.find((e: { kind: string }) => e.kind === "development").secretKey;
  const token = (await call("POST", "/v1/agent/sessions", { bearer: key }, { user: { id: "u1", tenant: { id: "t1" } } })).json.token;
  await call("POST", "/v1/agent/messages", { bearer: token }, { message: "How do I change my name?" });
  return created.id as string;
}

beforeAll(async () => {
  handle = await createDatabase("memory://");
  ({ app } = await buildApp(loadConfig({ NODE_ENV: "test" }), handle.db));
  const s = await call("POST", "/v1/auth/signup", {}, { name: "D", email: "del@example.com", password: "first-password-1" });
  await call("POST", "/v1/auth/verify-email", {}, { token: new URL(s.json.devVerificationUrl).searchParams.get("token") });
  cookie = s.cookie!;
  orgId = (await call("POST", "/v1/organizations", { cookie }, { name: "Del Co" })).json.id;
  await handle.db.execute(`UPDATE subscriptions SET plan = 'business' WHERE org_id = '${orgId}'` as never);
});
afterAll(async () => {
  await app?.close();
  await handle?.close();
});

describe("PRIV-02 deletion removes customer data", () => {
  it("deleting an application leaves none of its data, and leaves other applications alone", async () => {
    const doomed = await populatedApp("Doomed");
    const kept = await populatedApp("Kept");
    expect(await remaining("app_id", doomed, BY_APP)).toContain("messages");
    expect((await call("DELETE", `/v1/applications/${doomed}`, { cookie })).status).toBe(200);
    expect(await remaining("app_id", doomed, BY_APP)).toEqual([]);
    expect(await remaining("app_id", kept, ["conversations", "messages", "end_users", "knowledge_chunks"])).toHaveLength(4);
  });

  it("deleting a workspace leaves none of its content or end-user data", async () => {
    const slug = (await call("GET", `/v1/organizations/${orgId}`, { cookie })).json.slug;
    expect((await call("DELETE", `/v1/organizations/${orgId}`, { cookie }, { confirm: slug })).status).toBe(200);
    expect(await remaining("org_id", orgId, [...BY_APP, "applications", "knowledge_sync_runs", "onboarding_progress", "training_sessions", "support_access_grants", "webhook_endpoints"])).toEqual([]);
  });
});
