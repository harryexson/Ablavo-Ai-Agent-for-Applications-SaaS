import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signPayload } from "../../packages/auth/src/index";
import { createDatabase, type DatabaseHandle, eq, subscriptions, actionExecutions, billingEvents, users } from "../../packages/database/src/index";
import { assertPublicUrl, publicLookup } from "../../packages/knowledge-engine/src/fetch";
import { onboardingPlanSchema } from "../../packages/shared/src/index";
import { buildApp } from "../../apps/api/src/app";
import { loadConfig } from "../../apps/api/src/config";
import type { Ctx } from "../../apps/api/src/services/context";

/** Regression tests for the findings in docs/audit/SECURITY_AUDIT.md. IDs in test names match the report. */
const STRIPE_SECRET = "whsec_test_security_suite";
const BOSS = "boss@platform.example";

let handle: DatabaseHandle;
let app: Awaited<ReturnType<typeof buildApp>>["app"];
let ctx: Ctx;
/** What the stubbed host action endpoint does next. */
let hostMode: "ok" | "timeout" = "ok";
let hostCalls = 0;
let signups = 0;

type Res = { status: number; json: any; cookie?: string };
async function call(method: string, url: string, opts: { body?: unknown; raw?: string; cookie?: string; bearer?: string; headers?: Record<string, string> } = {}): Promise<Res> {
  const payload = opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body));
  const res = await app.inject({
    method: method as "GET",
    url,
    payload,
    headers: {
      ...(payload !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
      ...(opts.bearer ? { authorization: `Bearer ${opts.bearer}` } : {}),
      ...opts.headers,
    },
  });
  let json: unknown = null;
  try {
    json = JSON.parse(res.body);
  } catch {
    /* not json */
  }
  return { status: res.statusCode, json, cookie: res.headers["set-cookie"] ? String(res.headers["set-cookie"]).split(";")[0] : undefined };
}
const tokenOf = (url: string) => new URL(url).searchParams.get("token")!;
const PASSWORD = "first-password-1";

async function signup(email: string, verify = true) {
  // Each signup comes from its own address so the (separately intended) per-IP signup limit does not apply.
  const r = await call("POST", "/v1/auth/signup", { body: { name: "Dev", email, password: PASSWORD }, headers: { "x-forwarded-for": `203.0.113.${++signups}` } });
  const verifyToken = tokenOf(r.json.devVerificationUrl);
  if (verify) await call("POST", "/v1/auth/verify-email", { body: { token: verifyToken } });
  return { cookie: r.cookie!, verifyToken };
}

async function workspace(email: string) {
  const { cookie } = await signup(email);
  const orgId: string = (await call("POST", "/v1/organizations", { cookie, body: { name: email } })).json.id;
  return { cookie, orgId };
}
const setPlan = (orgId: string, plan: string, status = "active") => ctx.db.update(subscriptions).set({ plan, status }).where(eq(subscriptions.orgId, orgId));

async function stripeEvent(event: Record<string, unknown>) {
  const raw = JSON.stringify(event);
  return call("POST", "/v1/billing/stripe/webhook", { raw, headers: { "stripe-signature": signPayload(STRIPE_SECRET, raw) } });
}
const subscriptionEvent = (id: string, created: number, orgId: string, status: string, type = "customer.subscription.updated") => ({
  id,
  type,
  created,
  data: { object: { id: "sub_1", customer: "cus_1", status, metadata: { org_id: orgId, plan: "starter" }, items: { data: [{ price: { lookup_key: "ablavo_starter_monthly" } }] } } },
});

beforeAll(async () => {
  handle = await createDatabase("memory://");
  const hostFetch: typeof fetch = async () => {
    hostCalls++;
    if (hostMode === "timeout") throw Object.assign(new Error("aborted"), { name: "TimeoutError" });
    return new Response(JSON.stringify({ done: true }), { status: 200, headers: { "content-type": "application/json" } });
  };
  ({ app, ctx } = await buildApp(loadConfig({ NODE_ENV: "test", SUPERADMIN_EMAILS: BOSS, STRIPE_WEBHOOK_SECRET: STRIPE_SECRET }), handle.db, { fetch: hostFetch }));
});
afterAll(async () => {
  await app?.close();
  await handle?.close();
});

describe("SEC-01 SSRF guard", () => {
  it.each([
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:169.254.169.254]/latest/meta-data/",
    "http://[::ffff:10.0.0.5]/",
    "http://[::ffff:172.16.0.1]/",
    "http://[0:0:0:0:0:ffff:7f00:1]/",
    "http://[64:ff9b::7f00:1]/",
    "http://[fec0::1]/",
    "http://[fe90::1]/",
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://169.254.169.254/",
    "http://192.0.0.8/",
    "http://198.18.0.1/",
  ])("blocks %s", async (url) => {
    await expect(assertPublicUrl(url)).rejects.toThrow();
  });
  it("refuses at connection time when a name resolves to a private address (DNS rebinding)", async () => {
    const err = await new Promise<Error | null>((resolve) => publicLookup("localhost", { all: true }, (e) => resolve(e)));
    expect(err?.message).toMatch(/private address/);
  });
  it("still allows a public address", async () => {
    await expect(assertPublicUrl("https://93.184.216.34/")).resolves.toBeTruthy();
    await expect(assertPublicUrl("https://[2606:4700:4700::1111]/")).resolves.toBeTruthy();
  });
});

describe("SEC-02/SEC-03 identity", () => {
  it("SEC-02: a verification link issued for one address cannot verify a different one", async () => {
    const { cookie, verifyToken } = await signup("attacker@evil.example", false);
    await call("POST", "/v1/account/email", { cookie, body: { email: "victim@corp.example", password: PASSWORD } });
    await call("POST", "/v1/auth/verify-email", { body: { token: verifyToken } });
    expect((await call("GET", "/v1/account", { cookie })).json.emailVerified).toBe(false);
  });

  it("SEC-03: platform-admin rights don't follow an unverified claim to a different email", async () => {
    const { cookie } = await signup(BOSS, false);
    const change = await call("POST", "/v1/account/email", { cookie, body: { email: "squatter@evil.example", password: PASSWORD } });
    await call("POST", "/v1/auth/verify-email", { body: { token: tokenOf(change.json.devVerificationUrl) } });
    expect((await call("GET", "/v1/account", { cookie })).json.emailVerified).toBe(true);
    expect((await call("GET", "/v1/admin/overview", { cookie })).status).toBe(404);
  });

  it("SEC-03: the verified owner of an admin address is still an admin", async () => {
    await ctx.db.delete(users).where(eq(users.email, BOSS));
    const { cookie } = await signup(BOSS);
    expect((await call("GET", "/v1/admin/overview", { cookie })).status).toBe(200);
  });
});

describe("SEC-04 workspace ownership", () => {
  it("an admin cannot demote or remove an owner", async () => {
    const { cookie: owner, orgId } = await workspace("own-a@example.com");
    await setPlan(orgId, "starter");
    const join = async (email: string, role: string) => {
      const inv = await call("POST", `/v1/organizations/${orgId}/invitations`, { cookie: owner, body: { email, role } });
      const { cookie } = await signup(email);
      await call("POST", "/v1/invitations/accept", { cookie, body: { token: tokenOf(inv.json.devInviteUrl) } });
      return { cookie, id: (await call("GET", "/v1/account", { cookie })).json.id as string };
    };
    const second = await join("own-b@example.com", "developer");
    await call("PATCH", `/v1/organizations/${orgId}/members/${second.id}`, { cookie: owner, body: { role: "owner" } });
    const admin = await join("adm@example.com", "admin");
    expect((await call("PATCH", `/v1/organizations/${orgId}/members/${second.id}`, { cookie: admin.cookie, body: { role: "analyst" } })).status).toBe(403);
    expect((await call("DELETE", `/v1/organizations/${orgId}/members/${second.id}`, { cookie: admin.cookie })).status).toBe(403);
  });
});

async function publishedApp(email: string) {
  const { cookie, orgId } = await workspace(email);
  await setPlan(orgId, "starter");
  const created = (await call("POST", `/v1/organizations/${orgId}/applications`, { cookie, body: { name: "Shop" } })).json;
  await call("PATCH", `/v1/agents/${created.agentId}`, { cookie, body: { config: { capabilities: { questions: true, actions: true }, allowedActionKeys: ["project.delete", "project.ping"] } } });
  const define = (key: string, extra: Record<string, unknown>) => ({ key, name: key, description: key, inputSchema: { type: "object", properties: { id: { type: "string" } } }, executionUrl: "https://93.184.216.34/hook", ...extra });
  await call("PUT", `/v1/applications/${created.id}/actions`, { cookie, body: { actions: [define("project.delete", { confirmation: "always", riskLevel: "high" }), define("project.ping", { confirmation: "never", riskLevel: "low" })] } });
  await call("POST", `/v1/agents/${created.agentId}/publish`, { cookie });
  const secretKey: string = created.environments.find((e: { kind: string }) => e.kind === "production").secretKey;
  const session = () => call("POST", "/v1/agent/sessions", { bearer: secretKey, body: { user: { id: "u1" } } });
  return { cookie, orgId, session };
}

describe("SEC-05 entitlements after downgrade", () => {
  it("stops production sessions once the plan no longer includes production", async () => {
    const { orgId, session } = await publishedApp("down@example.com");
    expect((await session()).status).toBe(201);
    await setPlan(orgId, "free");
    expect((await session()).status).toBe(402);
    await setPlan(orgId, "starter", "canceled");
    expect((await session()).status).toBe(402);
  });
});

describe("SEC-06/SEC-07 action confirmation and outcome", () => {
  let token: string;
  beforeAll(async () => {
    token = (await (await publishedApp("act@example.com")).session()).json.token;
  });

  it("SEC-06: a browser cannot self-confirm a sensitive action in one call", async () => {
    const before = hostCalls;
    const r = await call("POST", "/v1/actions/execute", { bearer: token, body: { actionKey: "project.delete", input: { id: "p1" }, confirmed: true } });
    expect(r.status).toBe(409);
    expect(hostCalls).toBe(before);
    const ok = await call("POST", `/v1/agent/actions/${r.json.error.details.executionId}/confirm`, { bearer: token, body: {} });
    expect(ok.json.status).toBe("succeeded");
    expect(hostCalls).toBe(before + 1);
  });

  it("SEC-06: a confirmation request expires", async () => {
    const r = await call("POST", "/v1/actions/execute", { bearer: token, body: { actionKey: "project.delete", input: { id: "p2" } } });
    const id = r.json.error.details.executionId;
    await ctx.db.update(actionExecutions).set({ createdAt: new Date(Date.now() - 3600_000) }).where(eq(actionExecutions.id, id));
    const before = hostCalls;
    expect((await call("POST", `/v1/agent/actions/${id}/confirm`, { bearer: token, body: {} })).status).toBe(409);
    expect(hostCalls).toBe(before);
  });

  it("SEC-07: a timed-out action is reported as unknown, not as failed", async () => {
    hostMode = "timeout";
    const r = await call("POST", "/v1/actions/execute", { bearer: token, body: { actionKey: "project.ping", input: {} } });
    hostMode = "ok";
    expect(r.json.status).toBe("unknown");
  });
});

describe("BIL billing webhooks", () => {
  it("BIL-01: an event that failed while processing is processed again on retry", async () => {
    const { orgId } = await workspace("hook-a@example.com");
    const bad = subscriptionEvent("evt_retry", 1_000, orgId, "active");
    (bad.data.object as Record<string, unknown>).current_period_end = "not-a-date";
    expect((await stripeEvent(bad)).status).toBe(500);
    expect(await ctx.db.select().from(billingEvents).where(eq(billingEvents.id, "evt_retry"))).toHaveLength(0);
    expect((await stripeEvent(subscriptionEvent("evt_retry", 1_000, orgId, "active"))).json.duplicate).toBeUndefined();
    expect((await ctx.usage.subscription(orgId))!.plan).toBe("starter");
  });

  it("BIL-02: a late, older event does not undo a newer one", async () => {
    const { orgId } = await workspace("hook-b@example.com");
    await stripeEvent(subscriptionEvent("evt_new_del", 5_000, orgId, "canceled", "customer.subscription.deleted"));
    await stripeEvent(subscriptionEvent("evt_old_upd", 4_000, orgId, "active"));
    expect((await ctx.usage.subscription(orgId))!.plan).toBe("free");
  });

  it("BIL-03: a workspace with a live Stripe subscription can't be deleted out from under billing", async () => {
    const { cookie, orgId } = await workspace("hook-c@example.com");
    await ctx.db.update(subscriptions).set({ plan: "starter", status: "past_due", stripeSubscriptionId: "sub_live" }).where(eq(subscriptions.orgId, orgId));
    const slug = (await call("GET", `/v1/organizations/${orgId}`, { cookie })).json.slug;
    expect((await call("DELETE", `/v1/organizations/${orgId}`, { cookie, body: { confirm: slug } })).status).toBe(409);
    expect((await call("DELETE", "/v1/account", { cookie, body: { password: PASSWORD } })).status).toBe(409);
  });
});

describe("OPS and workflow integrity", () => {
  it("OPS-01: readiness checks the database", async () => {
    const r = await call("GET", "/ready");
    expect(r.status).toBe(200);
    expect(r.json.checks.database).toBe("ok");
  });

  const step = (id: string, prerequisites: string[] = []) => ({ id, title: id, prerequisites });
  it.each([
    ["duplicate step ids", [step("a"), step("a")]],
    ["an unknown prerequisite", [step("a", ["zzz"])]],
    ["a circular dependency", [step("a", ["b"]), step("b", ["a"])]],
  ])("WF-01: rejects onboarding plans with %s", (_name, steps) => {
    expect(onboardingPlanSchema.safeParse({ name: "p", steps }).success).toBe(false);
  });
});
