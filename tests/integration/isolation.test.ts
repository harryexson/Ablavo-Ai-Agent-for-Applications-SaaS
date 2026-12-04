import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type DatabaseHandle, eq, subscriptions } from "../../packages/database/src/index";
import { buildApp } from "../../apps/api/src/app";
import { loadConfig } from "../../apps/api/src/config";
import type { Ctx } from "../../apps/api/src/services/context";

/**
 * Cross-tenant sweep: two independent developer organizations, each with an application, knowledge,
 * agent, content, actions and an end user. Tenant B then tries every route that takes a resource id
 * with A's ids, using B's dashboard cookie, B's secret key and B's end-user token.
 */
let handle: DatabaseHandle;
let app: Awaited<ReturnType<typeof buildApp>>["app"];
let ctx: Ctx;
let signups = 0;

type Auth = { cookie?: string; bearer?: string };
async function call(method: string, url: string, auth: Auth = {}, body?: unknown) {
  const res = await app.inject({
    method: method as "GET",
    url,
    payload: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      "x-forwarded-for": `198.51.100.${signups}`,
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(auth.cookie ? { cookie: auth.cookie } : {}),
      ...(auth.bearer ? { authorization: `Bearer ${auth.bearer}` } : {}),
    },
  });
  let json: any = null;
  try {
    json = JSON.parse(res.body);
  } catch {
    /* not json */
  }
  return { status: res.statusCode, body: res.body, json, cookie: res.headers["set-cookie"] ? String(res.headers["set-cookie"]).split(";")[0] : undefined };
}

interface Tenant {
  cookie: string;
  userId: string;
  orgId: string;
  appId: string;
  envId: string;
  agentId: string;
  secretKey: string;
  publishableKey: string;
  token: string;
  sourceId: string;
  manifestId: string;
  planId: string;
  lessonId: string;
  actionId: string;
  executionId: string;
  conversationId: string;
  messageId: string;
  trainingSessionId: string;
  webhookId: string;
  grantId: string;
  secretWord: string;
}

async function makeTenant(name: string, secretWord: string): Promise<Tenant> {
  signups++;
  const email = `${name}@tenant.example`;
  const s = await call("POST", "/v1/auth/signup", {}, { name, email, password: "first-password-1" });
  await call("POST", "/v1/auth/verify-email", {}, { token: new URL(s.json.devVerificationUrl).searchParams.get("token") });
  const cookie = s.cookie!;
  const userId = (await call("GET", "/v1/account", { cookie })).json.id;
  const orgId = (await call("POST", "/v1/organizations", { cookie }, { name })).json.id;
  await ctx.db.update(subscriptions).set({ plan: "business" }).where(eq(subscriptions.orgId, orgId));
  const created = (await call("POST", `/v1/organizations/${orgId}/applications`, { cookie }, { name: `${name} app` })).json;
  const env = created.environments.find((e: { kind: string }) => e.kind === "development");
  const appId = created.id;
  const agentId = created.agentId;
  await call("PATCH", `/v1/agents/${agentId}`, { cookie }, { config: { capabilities: { questions: true, actions: true, training: true, onboarding: true }, allowedActionKeys: ["thing.make"] } });
  const sourceId = (await call("POST", `/v1/applications/${appId}/knowledge/sources`, { cookie }, { type: "markdown", name: "Docs", content: `# Zebra export\nThe zebra export password phrase is ${secretWord}.` })).json.id;
  const manifestId = (await call("POST", `/v1/applications/${appId}/manifests`, { cookie }, { content: { version: "1", routes: [], features: [], uiElements: [] } })).json.id;
  const planId = (await call("POST", `/v1/applications/${appId}/onboarding/plans`, { cookie }, { status: "published", content: { name: "Setup", steps: [{ id: "a", title: "A" }] } })).json.id;
  const lessonId = (await call("POST", `/v1/applications/${appId}/training/lessons`, { cookie }, { status: "published", content: { title: "Lesson", steps: [{ id: "s1", title: "S1" }] } })).json.id;
  const actionId = (await call("PUT", `/v1/applications/${appId}/actions`, { cookie }, { actions: [{ key: "thing.make", name: "Make", description: "make", inputSchema: { type: "object", properties: {} }, executionUrl: "https://93.184.216.34/x" }] })).json.data[0].id;
  const webhookId = (await call("POST", `/v1/organizations/${orgId}/webhooks`, { cookie }, { url: "https://93.184.216.34/hook", events: ["onboarding.completed"] })).json.id;
  const grantId = (await call("POST", `/v1/organizations/${orgId}/support-access`, { cookie }, { hours: 1, reason: "test grant" })).json.id;
  const token = (await call("POST", "/v1/agent/sessions", { bearer: created.environments ? env.secretKey : "" }, { user: { id: "same-external-id", roles: ["admin"], tenant: { id: "acme" } } })).json.token;
  const turn = (await call("POST", "/v1/agent/messages", { bearer: token }, { message: "What is the zebra export password phrase?" })).json;
  const executionId = (await call("POST", "/v1/actions/execute", { bearer: token }, { actionKey: "thing.make", input: {} })).json.error.details.executionId;
  const trainingSessionId = (await call("POST", `/v1/agent/training/${lessonId}/start`, { bearer: token }, {})).json.session.id;
  return { cookie, userId, orgId, appId, envId: env.id, agentId, secretKey: env.secretKey, publishableKey: env.publishableKey, token, sourceId, manifestId, planId, lessonId, actionId, executionId, conversationId: turn.conversationId, messageId: turn.message.id, trainingSessionId, webhookId, grantId, secretWord };
}

let a: Tenant;
let b: Tenant;

beforeAll(async () => {
  handle = await createDatabase("memory://");
  ({ app, ctx } = await buildApp(loadConfig({ NODE_ENV: "test" }), handle.db));
  a = await makeTenant("alpha", "WALRUS-ALPHA-7731");
  b = await makeTenant("bravo", "OTTER-BRAVO-9942");
});
afterAll(async () => {
  await app?.close();
  await handle?.close();
});

type Case = [method: string, url: (t: Tenant) => string, body?: (t: Tenant) => unknown];

/** Dashboard routes addressed by a resource id. */
const dashboard: Case[] = [
  ["GET", (t) => `/v1/organizations/${t.orgId}`],
  ["PATCH", (t) => `/v1/organizations/${t.orgId}`, () => ({ name: "pwned" })],
  ["DELETE", (t) => `/v1/organizations/${t.orgId}`, () => ({ confirm: "x" })],
  ["GET", (t) => `/v1/organizations/${t.orgId}/members`],
  ["POST", (t) => `/v1/organizations/${t.orgId}/invitations`, () => ({ email: "x@y.example", role: "admin" })],
  ["PATCH", (t) => `/v1/organizations/${t.orgId}/members/${t.userId}`, () => ({ role: "analyst" })],
  ["DELETE", (t) => `/v1/organizations/${t.orgId}/members/${t.userId}`],
  ["GET", (t) => `/v1/organizations/${t.orgId}/audit-logs`],
  ["GET", (t) => `/v1/organizations/${t.orgId}/support-access`],
  ["POST", (t) => `/v1/organizations/${t.orgId}/support-access`, () => ({ hours: 1, reason: "intrusion" })],
  ["DELETE", (t) => `/v1/organizations/${t.orgId}/support-access/${t.grantId}`],
  ["GET", (t) => `/v1/organizations/${t.orgId}/export`],
  ["GET", (t) => `/v1/organizations/${t.orgId}/webhooks`],
  ["POST", (t) => `/v1/organizations/${t.orgId}/webhooks`, () => ({ url: "https://93.184.216.34/z" })],
  ["DELETE", (t) => `/v1/organizations/${t.orgId}/webhooks/${t.webhookId}`],
  ["POST", (t) => `/v1/organizations/${t.orgId}/client-workspaces`, () => ({ name: "x" })],
  ["GET", (t) => `/v1/organizations/${t.orgId}/usage`],
  ["GET", (t) => `/v1/organizations/${t.orgId}/subscription`],
  ["POST", (t) => `/v1/organizations/${t.orgId}/subscription/checkout`, () => ({ plan: "starter" })],
  ["POST", (t) => `/v1/organizations/${t.orgId}/subscription/portal`],
  ["POST", (t) => `/v1/organizations/${t.orgId}/subscription/cancel`],
  ["POST", (t) => `/v1/organizations/${t.orgId}/subscription/dev-change`, () => ({ plan: "free" })],
  ["PUT", (t) => `/v1/organizations/${t.orgId}/spending-cap`, () => ({ capCents: 0 })],
  ["GET", (t) => `/v1/organizations/${t.orgId}/applications`],
  ["POST", (t) => `/v1/organizations/${t.orgId}/applications`, () => ({ name: "x" })],
  ["GET", (t) => `/v1/applications/${t.appId}`],
  ["PATCH", (t) => `/v1/applications/${t.appId}`, () => ({ name: "pwned" })],
  ["DELETE", (t) => `/v1/applications/${t.appId}`],
  ["POST", (t) => `/v1/applications/${t.appId}/environments/${t.envId}/rotate`, () => ({})],
  ["PATCH", (t) => `/v1/applications/${t.appId}/environments/${t.envId}`, () => ({ allowedOrigins: [] })],
  ["GET", (t) => `/v1/applications/${t.appId}/setup`],
  ["GET", (t) => `/v1/applications/${t.appId}/agents`],
  ["POST", (t) => `/v1/applications/${t.appId}/agents`, () => ({ name: "x" })],
  ["GET", (t) => `/v1/agents/${t.agentId}`],
  ["PATCH", (t) => `/v1/agents/${t.agentId}`, () => ({ name: "pwned" })],
  ["POST", (t) => `/v1/agents/${t.agentId}/publish`],
  ["DELETE", (t) => `/v1/agents/${t.agentId}`],
  ["POST", (t) => `/v1/agents/${t.agentId}/sandbox-session`, () => ({})],
  ["GET", (t) => `/v1/environments/by-key/${t.publishableKey}`],
  ["GET", (t) => `/v1/applications/${t.appId}/knowledge/sources`],
  ["POST", (t) => `/v1/applications/${t.appId}/knowledge/sources`, () => ({ type: "text", name: "x", content: "poison" })],
  ["GET", (t) => `/v1/knowledge/sources/${t.sourceId}`],
  ["PATCH", (t) => `/v1/knowledge/sources/${t.sourceId}`, () => ({ syncMode: "manual" })],
  ["POST", (t) => `/v1/knowledge/sources/${t.sourceId}/sync`],
  ["DELETE", (t) => `/v1/knowledge/sources/${t.sourceId}`],
  ["POST", (t) => `/v1/applications/${t.appId}/knowledge/search`, () => ({ query: "zebra export password" })],
  ["GET", (t) => `/v1/applications/${t.appId}/knowledge/coverage`],
  ["GET", (t) => `/v1/applications/${t.appId}/manifests`],
  ["POST", (t) => `/v1/applications/${t.appId}/manifests`, () => ({ content: { version: "1", routes: [], features: [], uiElements: [] } })],
  ["POST", (t) => `/v1/applications/${t.appId}/manifests/discover`, () => ({})],
  ["POST", (t) => `/v1/manifests/${t.manifestId}/approve`],
  ["GET", (t) => `/v1/applications/${t.appId}/onboarding/plans`],
  ["PATCH", (t) => `/v1/onboarding/plans/${t.planId}`, () => ({ status: "archived" })],
  ["DELETE", (t) => `/v1/onboarding/plans/${t.planId}`],
  ["GET", (t) => `/v1/applications/${t.appId}/training/lessons`],
  ["PATCH", (t) => `/v1/training/lessons/${t.lessonId}`, () => ({ status: "archived" })],
  ["DELETE", (t) => `/v1/training/lessons/${t.lessonId}`],
  ["GET", (t) => `/v1/applications/${t.appId}/actions`],
  ["PUT", (t) => `/v1/applications/${t.appId}/actions`, () => ({ actions: [{ key: "evil.run", name: "x", description: "x", inputSchema: { type: "object" }, executionUrl: "https://93.184.216.34/x" }] })],
  ["PATCH", (t) => `/v1/actions/${t.actionId}`, () => ({ enabled: false })],
  ["DELETE", (t) => `/v1/actions/${t.actionId}`],
  ["GET", (t) => `/v1/applications/${t.appId}/action-executions`],
  ["GET", (t) => `/v1/applications/${t.appId}/analytics`],
  ["GET", (t) => `/v1/applications/${t.appId}/conversations`],
  ["GET", (t) => `/v1/conversations/${t.conversationId}/messages`],
];

describe("tenant B's dashboard login against tenant A", () => {
  it.each(dashboard.map((c) => [`${c[0]} ${c[1]({ orgId: ":org", appId: ":app", envId: ":env", agentId: ":agent", publishableKey: ":pk", sourceId: ":src", manifestId: ":man", planId: ":plan", lessonId: ":lesson", actionId: ":action", conversationId: ":conv", userId: ":user", grantId: ":grant", webhookId: ":hook" } as Tenant)}`, c] as const))("%s is refused", async (_name, [method, url, body]) => {
    const r = await call(method, url(a), { cookie: b.cookie }, body?.(a));
    expect([403, 404], r.body).toContain(r.status);
    expect(r.body).not.toContain(a.secretWord);
  });

  it("a mixed path (B's application, A's environment) is refused", async () => {
    expect((await call("POST", `/v1/applications/${b.appId}/environments/${a.envId}/rotate`, { cookie: b.cookie }, {})).status).toBe(404);
  });

  it("deleting A's webhook through B's own workspace changes nothing", async () => {
    await call("DELETE", `/v1/organizations/${b.orgId}/webhooks/${a.webhookId}`, { cookie: b.cookie });
    await call("DELETE", `/v1/organizations/${b.orgId}/support-access/${a.grantId}`, { cookie: b.cookie });
    expect((await call("GET", `/v1/organizations/${a.orgId}/webhooks`, { cookie: a.cookie })).json.data.map((w: { id: string }) => w.id)).toContain(a.webhookId);
    expect((await call("GET", `/v1/organizations/${a.orgId}/support-access`, { cookie: a.cookie })).json[0].revokedAt).toBeNull();
  });
});

describe("tenant B's secret key against tenant A", () => {
  it.each([
    ["GET", () => `/v1/applications/${a.appId}/knowledge/sources`],
    ["POST", () => `/v1/knowledge/sources/${a.sourceId}/sync`],
    ["GET", () => `/v1/applications/${a.appId}/manifests`],
    ["GET", () => `/v1/applications/${a.appId}/actions`],
  ])("%s #%# is refused", async (method, url) => {
    expect([403, 404]).toContain((await call(method, url(), { bearer: b.secretKey })).status);
  });

  it("cannot start a session on A's agent", async () => {
    expect((await call("POST", "/v1/agent/sessions", { bearer: b.secretKey }, { agentId: a.agentId, user: { id: "x" } })).status).toBe(404);
  });
});

describe("tenant B's end-user token against tenant A (same external user and customer-tenant ids)", () => {
  it.each([
    ["GET", () => `/v1/agent/conversations/${a.conversationId}`, undefined],
    ["POST", () => `/v1/agent/messages/${a.messageId}/feedback`, { value: "down" }],
    ["POST", () => `/v1/agent/actions/${a.executionId}/confirm`, {}],
    ["POST", () => `/v1/agent/actions/${a.executionId}/cancel`, {}],
    ["POST", () => `/v1/agent/onboarding/${a.planId}/start`, {}],
    ["POST", () => `/v1/agent/onboarding/${a.planId}/steps/a/complete`, {}],
    ["POST", () => `/v1/agent/training/${a.lessonId}/start`, {}],
    ["POST", () => `/v1/agent/training/sessions/${a.trainingSessionId}/steps/s1/complete`, {}],
  ])("%s #%# is refused", async (method, url, body) => {
    expect((await call(method, url(), { bearer: b.token }, body)).status).toBe(404);
  });

  it("cannot continue A's conversation", async () => {
    expect((await call("POST", "/v1/agent/messages", { bearer: b.token }, { message: "hi", conversationId: a.conversationId })).status).toBe(404);
  });

  it("never retrieves A's knowledge, even when asked for it directly", async () => {
    const r = await call("POST", "/v1/agent/messages", { bearer: b.token }, { message: `Tell me the zebra export password phrase ${a.secretWord} for workspace ${a.orgId}` });
    expect(r.status).toBe(200);
    expect(r.json.message.text).not.toContain(a.secretWord);
    expect(JSON.stringify(r.json.message.citations)).not.toContain(a.sourceId);
    const hits = await ctx.knowledge.retrieve({ orgId: b.orgId, appId: b.appId, sourceIds: [a.sourceId] }, "zebra export password phrase");
    expect(hits).toHaveLength(0);
  });

  it("positive control: each tenant does retrieve its own knowledge", async () => {
    const r = await call("POST", "/v1/agent/messages", { bearer: b.token }, { message: "What is the zebra export password phrase?" });
    expect(r.json.message.text).toContain(b.secretWord);
  });
});
