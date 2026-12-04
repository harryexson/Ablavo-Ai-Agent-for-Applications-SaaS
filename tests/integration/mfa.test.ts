import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { totpCode, totpStep } from "../../packages/auth/src/totp";
import { createDatabase, type DatabaseHandle, eq, users } from "../../packages/database/src/index";
import { buildApp } from "../../apps/api/src/app";
import { loadConfig } from "../../apps/api/src/config";

/** SEC-09: two-factor sign-in. */
let handle: DatabaseHandle;
let app: Awaited<ReturnType<typeof buildApp>>["app"];
const EMAIL = "mfa@example.com";
const PASSWORD = "first-password-1";
let attempt = 0;

async function call(method: string, url: string, opts: { cookie?: string; body?: unknown } = {}) {
  const res = await app.inject({
    method: method as "GET",
    url,
    payload: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    headers: { "x-forwarded-for": `198.18.7.${++attempt}`, ...(opts.body !== undefined ? { "content-type": "application/json" } : {}), ...(opts.cookie ? { cookie: opts.cookie } : {}) },
  });
  return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : null, cookie: res.headers["set-cookie"] ? String(res.headers["set-cookie"]).split(";")[0] : undefined };
}

let cookie: string;
let secret: string;
let recovery: string[];
/** A fresh code each call: moving the stored "last used" step back stands in for waiting 30 seconds. */
async function freshCode() {
  await handle.db.update(users).set({ totpLastStep: 0 }).where(eq(users.email, EMAIL));
  return totpCode(secret, totpStep());
}
const login = (extra: Record<string, unknown> = {}) => call("POST", "/v1/auth/login", { body: { email: EMAIL, password: PASSWORD, ...extra } });

beforeAll(async () => {
  handle = await createDatabase("memory://");
  ({ app } = await buildApp(loadConfig({ NODE_ENV: "test" }), handle.db));
  const s = await call("POST", "/v1/auth/signup", { body: { name: "M", email: EMAIL, password: PASSWORD } });
  cookie = s.cookie!;
});
afterAll(async () => {
  await app?.close();
  await handle?.close();
});

describe("two-factor sign-in", () => {
  it("needs the password to start, and a correct code to switch on", async () => {
    expect((await call("POST", "/v1/account/mfa/setup", { cookie, body: { password: "wrong-password-1" } })).status).toBe(422);
    const setup = await call("POST", "/v1/account/mfa/setup", { cookie, body: { password: PASSWORD } });
    secret = setup.json.secret;
    expect(setup.json.uri).toContain("otpauth://totp/");
    expect((await login()).status).toBe(200); // not on until confirmed
    expect((await call("POST", "/v1/account/mfa/enable", { cookie, body: { code: "000000" } })).status).toBe(422);
    const enabled = await call("POST", "/v1/account/mfa/enable", { cookie, body: { code: await freshCode() } });
    expect(enabled.status).toBe(200);
    recovery = enabled.json.recoveryCodes;
    expect(recovery).toHaveLength(10);
    expect((await call("GET", "/v1/account", { cookie })).json.mfaEnabled).toBe(true);
  });

  it("stores neither the secret nor the recovery codes in readable form", async () => {
    const [row] = await handle.db.select().from(users).where(eq(users.email, EMAIL));
    expect(JSON.stringify(row)).not.toContain(secret);
    expect(JSON.stringify(row)).not.toContain(recovery[0]!);
  });

  it("refuses a password alone and gives no session", async () => {
    const r = await login();
    expect(r.status).toBe(401);
    expect(r.json.error.code).toBe("mfa_required");
    expect(r.cookie).toBeUndefined();
  });

  it("never reveals that two-factor is on to someone with the wrong password", async () => {
    const r = await call("POST", "/v1/auth/login", { body: { email: EMAIL, password: "wrong-password-1" } });
    expect(r.json.error.code).toBe("unauthenticated");
  });

  it("accepts a code once", async () => {
    const code = await freshCode();
    expect((await login({ code })).status).toBe(200);
    expect((await login({ code })).status).toBe(401);
    expect((await login({ code: "123" })).status).toBe(401);
  });

  it("accepts each recovery code once", async () => {
    expect((await login({ code: recovery[0] })).status).toBe(200);
    expect((await login({ code: recovery[0] })).status).toBe(401);
  });

  it("is still required after a password reset", async () => {
    const reset = await call("POST", "/v1/auth/password-reset/request", { body: { email: EMAIL } });
    await call("POST", "/v1/auth/password-reset/confirm", { body: { token: new URL(reset.json.devResetUrl).searchParams.get("token"), password: PASSWORD } });
    expect((await login()).json.error.code).toBe("mfa_required");
  });

  it("needs password and a code to switch off", async () => {
    cookie = (await login({ code: await freshCode() })).cookie!;
    expect((await call("POST", "/v1/account/mfa/disable", { cookie, body: { password: PASSWORD, code: "000000" } })).status).toBe(422);
    expect((await call("POST", "/v1/account/mfa/disable", { cookie, body: { password: PASSWORD, code: await freshCode() } })).status).toBe(200);
    // Checked on the account itself: another sign-in here would exceed the 10-per-5-minutes sign-in limit this suite has used up.
    expect((await call("GET", "/v1/account", { cookie })).json.mfaEnabled).toBe(false);
  });
});
